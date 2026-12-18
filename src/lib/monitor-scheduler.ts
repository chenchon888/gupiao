import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { AlertItem, StockPoolItem } from '@/types/stock';
import { DEFAULT_MONITOR_SETTINGS, evaluateStockSignal, getMarketStatus, isOpeningNoise, isTradingTime, type MonitorSettings } from '@/lib/monitor-api';
import { getRealKLine, getRealMinuteData, getRealQuote, type RealQuoteData } from '@/lib/real-stock-api';
import { sendMarkdownMessage } from '@/lib/dingtalk';
import { archiveAlert, archiveReport } from '@/lib/report-archive';
import { readAuctionWatch, replaceCloseReportWatch } from '@/lib/auction-watch';
import { runWeeklyBackup } from '@/lib/local-backup';
import { getAutomaticRiskSummary } from '@/lib/risk-check';
import { getNotifyConfig } from '@/lib/notify-config';
import { readMonitorStocks, writeJsonAtomic, writeMonitorStocks, type MonitorStockRecord } from '@/lib/monitor-store';
import { isAShareTradingDay, shanghaiDateKey } from '@/lib/a-share';
import { QUANT_STRATEGIES, scanQuantMarket, type QuantScanItem, type QuantStrategyKey } from '@/lib/quant-api';
import { settleStrategyTracker, trackStrategyResults } from '@/lib/strategy-tracker';
import { scanHoldingsDiagnostics, scanHoldingsRisk } from '@/lib/holdings-monitor';
import type { MinuteDataPoint } from '@/types/stock';

const STATE_FILE = path.join(process.cwd(), '.monitor-state.json');
const GLOBAL_KEY = '__stock_ai_monitor_scheduler_v1__';

export interface MonitorServerState {
  version: 1;
  monitoring: boolean;
  settings: MonitorSettings;
  alerts: AlertItem[];
  lastScanAt: string | null;
  lastScanStatus: 'idle' | 'running' | 'success' | 'error' | 'sleeping';
  lastScanMessage: string;
  lastPool: StockPoolItem[];
  lastScannedCount: number;
  lastErrors: string[];
  cooldowns: Record<string, number>;
  startedAt: string | null;
  taskRuns: Record<string, string>;
  lastTaskMessage: string;
  consecutiveFailureRounds: number;
  connectionAlertActive: boolean;
}

interface SchedulerSingleton {
  state: MonitorServerState;
  timer: NodeJS.Timeout | null;
  starting: Promise<void> | null;
  running: boolean;
  taskRunning: boolean;
  lastMinute: string;
  lastHoldingsMinute: string;
  holdingsRunning: boolean;
  writeQueue: Promise<void>;
}

function defaultState(): MonitorServerState {
  return {
    version: 1, monitoring: true, settings: { ...DEFAULT_MONITOR_SETTINGS }, alerts: [],
    lastScanAt: null, lastScanStatus: 'idle', lastScanMessage: '服务端调度器已就绪，等待交易时段',
    lastPool: [], lastScannedCount: 0, lastErrors: [], cooldowns: {}, startedAt: new Date().toISOString(),
    taskRuns: {}, lastTaskMessage: '定时任务等待交易日触发', consecutiveFailureRounds: 0, connectionAlertActive: false,
  };
}

async function loadState(): Promise<MonitorServerState> {
  const initial = defaultState();
  try {
    const saved = JSON.parse(await fs.readFile(STATE_FILE, 'utf8')) as Partial<MonitorServerState>;
    return {
      ...initial, ...saved,
      settings: { ...DEFAULT_MONITOR_SETTINGS, ...saved.settings },
      alerts: Array.isArray(saved.alerts) ? saved.alerts.slice(0, 200) : [],
      lastPool: [], lastErrors: [], cooldowns: saved.cooldowns || {}, startedAt: initial.startedAt,
      taskRuns: saved.taskRuns || {}, lastTaskMessage: saved.lastTaskMessage || initial.lastTaskMessage,
      lastScanStatus: 'idle', lastScanMessage: '服务已重启，等待下一次服务端扫描',
      consecutiveFailureRounds: 0, connectionAlertActive: false,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[Monitor] 状态文件读取失败，将使用默认配置', error);
    return initial;
  }
}

function getSingleton(): SchedulerSingleton {
  const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: SchedulerSingleton };
  if (!scope[GLOBAL_KEY]) {
    scope[GLOBAL_KEY] = { state: defaultState(), timer: null, starting: null, running: false, taskRunning: false, lastMinute: '', lastHoldingsMinute: '', holdingsRunning: false, writeQueue: Promise.resolve() };
  }
  return scope[GLOBAL_KEY];
}

async function persist(singleton: SchedulerSingleton): Promise<void> {
  const snapshot = { ...singleton.state, lastPool: [], lastErrors: [] };
  singleton.writeQueue = singleton.writeQueue.then(() => writeJsonAtomic(STATE_FILE, snapshot)).catch((error: unknown) => {
    console.error('[Monitor] 状态持久化失败', error);
  });
  await singleton.writeQueue;
}

function shanghaiMinute(date: Date): string {
  return new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
}

function shanghaiMinutes(date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(date);
  return Number(parts.find((part) => part.type === 'hour')?.value || 0) % 24 * 60 + Number(parts.find((part) => part.type === 'minute')?.value || 0);
}

function createWaveAlert(stock: MonitorStockRecord, quote: RealQuoteData, minutes: MinuteDataPoint[], type: AlertItem['type'], typeLabel: string, detail: string): AlertItem {
  const latest = minutes[minutes.length - 1];
  const vwap = latest?.avgPrice || (quote.volume > 0 ? quote.amount / quote.volume : 0);
  const price = latest?.price || quote.price;
  return {
    id: `${stock.fullCode}-${type}-${latest?.time || Date.now()}`, fullCode: stock.fullCode, code: stock.code, name: stock.name,
    type, typeLabel, price, changePercent: quote.changePercent, timestamp: Date.now(),
    timestampStr: new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()),
    targetRange: detail, vwap, deviation: vwap > 0 ? (price - vwap) / vwap * 100 : 0, volumeMultiple: 0, aboveVwap: price >= vwap,
  };
}

async function evaluateWaveSignals(stock: MonitorStockRecord, quote: RealQuoteData, minutes: MinuteDataPoint[], settings: MonitorSettings, now: Date): Promise<{ alerts: AlertItem[]; highestChanged: boolean }> {
  if (!stock.wave?.enabled || minutes.length < 3) return { alerts: [], highestChanged: false };
  const price = quote.price;
  const previousHigh = stock.wave.highestPrice || price;
  const highest = Math.max(previousHigh, price);
  const alerts: AlertItem[] = [];
  const kline = await getRealKLine(stock.fullCode, 'day', 20);
  const today = shanghaiDateKey(now);
  const rows = [...kline];
  if (rows[rows.length - 1]?.date.slice(0, 10) === today) rows[rows.length - 1].close = price;
  else rows.push({ date: today, open: quote.open, high: quote.high, low: quote.low, close: price, volume: quote.volume, amount: quote.amount });
  const average = (days: number) => rows.length >= days ? rows.slice(-days).reduce((sum, row) => sum + row.close, 0) / days : 0;
  const ma5 = average(5);
  const ma10 = average(10);
  const latest = minutes[minutes.length - 1];
  const previous = minutes[minutes.length - 2];
  const latestVolume = Math.max(0, latest.volume - previous.volume);
  const priorVolumes = minutes.slice(-7, -2).map((point, index, all) => {
    const before = index > 0 ? all[index - 1].volume : minutes[minutes.length - 8]?.volume || 0;
    return Math.max(0, point.volume - before);
  });
  const stableShrink = priorVolumes.length > 0 && latestVolume <= priorVolumes.reduce((sum, value) => sum + value, 0) / priorVolumes.length && latest.price >= previous.price;
  const lowVolume = (quote.volumeRatio > 0 && quote.volumeRatio < 1) || stableShrink;
  const support = [ma5, ma10].filter((ma) => ma > 0 && Math.abs((price - ma) / ma * 100) <= settings.waveMaDeviation);
  if (support.length && lowVolume) {
    alerts.push(createWaveAlert(stock, quote, minutes, 'wave_support', '波段缩量回踩支撑', `回踩 ${support.map((ma) => ma === ma5 ? 'MA5' : 'MA10').join('/')}，支撑价 ${support.map((ma) => ma.toFixed(2)).join('/')}，量比 ${quote.volumeRatio.toFixed(2)}`));
  }
  const cost = stock.wave.costPrice;
  if (cost && highest > 0 && (highest / cost - 1) * 100 >= settings.waveProfitTrigger && (highest - price) / highest * 100 >= settings.waveDrawback) {
    alerts.push(createWaveAlert(stock, quote, minutes, 'wave_trailing', '波段移动止盈提醒', `成本 ${cost.toFixed(2)}，监控后最高 ${highest.toFixed(2)}，现价自高点回撤 ${((highest - price) / highest * 100).toFixed(2)}%`));
  }
  if (quote.turnoverRate > settings.waveTurnoverLimit && quote.high > 0 && (quote.high - price) / quote.high * 100 > settings.waveHighDrawback) {
    alerts.push(createWaveAlert(stock, quote, minutes, 'wave_churn', '巨量滞涨排雷警告', `换手率 ${quote.turnoverRate.toFixed(2)}%，较日内最高 ${quote.high.toFixed(2)} 回落 ${((quote.high - price) / quote.high * 100).toFixed(2)}%`));
  }
  const clock = shanghaiMinutes(now);
  if (clock >= 885 && clock < 886) {
    const lastThree = minutes.slice(-3).map((point) => point.price);
    const broken = [ma5, ma10].filter((ma) => ma > 0 && price < ma * (1 - settings.waveMaDeviation / 100) && lastThree.every((value) => value < ma));
    if (broken.length) alerts.push(createWaveAlert(stock, quote, minutes, 'wave_breakdown', '尾盘破位减仓/止损提醒', `连续3分钟位于 ${broken.map((ma) => ma === ma5 ? 'MA5' : 'MA10').join('/')} 下方，均线 ${broken.map((ma) => ma.toFixed(2)).join('/')}`));
  }
  return { alerts, highestChanged: highest > previousHigh };
}

async function scanPreset(strategy: QuantStrategyKey) {
  const definition = QUANT_STRATEGIES.find((item) => item.key === strategy);
  if (!definition) throw new Error(`未知策略 ${strategy}`);
  return scanQuantMarket(strategy, { ...definition.params }, {
    mainBoardOnly: true,
    qualityEnabled: true,
    mode: 'strict',
    priceBand: 'all',
    riskScan: false,
  });
}

function reportLines(stocks: QuantScanItem[]): string {
  return stocks.map((stock, index) => `${index + 1}. **${stock.name}（${stock.code}）**｜¥${stock.price.toFixed(2)}｜${stock.changePercent >= 0 ? '+' : ''}${stock.changePercent.toFixed(2)}%｜VWAP ${stock.vwap.toFixed(2)}`).join('\n');
}

async function automaticRisk(code: string, name: string): Promise<string> {
  if (!getNotifyConfig().deepSeekAutoEnabled) return '';
  try { return await getAutomaticRiskSummary(code, name); }
  catch (error) { console.warn('[RiskCheck] 自动摘要跳过', error instanceof Error ? error.message : error); return ''; }
}

async function appendReportRisk(content: string, stocks: Array<{ code: string; name: string }>): Promise<string> {
  let result = content;
  for (const stock of stocks.slice(0, 5)) {
    const summary = await automaticRisk(stock.code, stock.name);
    if (summary) result += `\n\n**${stock.name} 排雷摘要**\n${summary}`;
  }
  return result;
}

async function deliverAlert(alert: AlertItem): Promise<boolean> {
  const summary = await automaticRisk(alert.code, alert.name);
  const content = `### ${alert.name}（${alert.code}）\n\n**${alert.typeLabel}**\n\n- 现价：**${alert.price.toFixed(2)}**（${alert.changePercent >= 0 ? '+' : ''}${alert.changePercent.toFixed(2)}%）\n- VWAP：${alert.vwap.toFixed(2)}（${alert.aboveVwap ? '上方' : '下方'}）\n- 信号：${alert.targetRange}\n- 时间：${alert.timestampStr}${summary ? `\n\n**AI 排雷摘要**\n${summary}` : ''}\n\n> 真实监控信号，不构成投资建议`;
  return sendMarkdownMessage(alert.typeLabel, content);
}

async function deliverReport(type: 'heartbeat' | 'auction' | 'tail-report' | 'close-report', title: string, content: string): Promise<void> {
  await sendMarkdownMessage(title, content);
  await archiveReport(type, title, content);
}

export async function runMonitorScan(force = false): Promise<MonitorServerState> {
  const singleton = getSingleton();
  if (singleton.running) return singleton.state;
  if (!force && (!singleton.state.monitoring || !isTradingTime() || isOpeningNoise() || !isAShareTradingDay())) return singleton.state;
  singleton.running = true;
  singleton.state.lastScanStatus = 'running';
  singleton.state.lastScanAt = new Date().toISOString();
  singleton.state.lastErrors = [];
  try {
    const stocks = await readMonitorStocks();
    const alerts: AlertItem[] = [];
    const errors: string[] = [];
    const pool: StockPoolItem[] = [];
    let anyHighestChanged = false;
    for (const stock of stocks) {
      try {
        const [quote, minutes] = await Promise.all([getRealQuote(stock.fullCode), getRealMinuteData(stock.fullCode)]);
        const latestMinute = minutes[minutes.length - 1];
        pool.push({
          ...stock, price: quote.price, change: quote.change, changePercent: quote.changePercent,
          preClose: quote.preClose, todayHigh: quote.high, todayLow: quote.low, todayOpen: quote.open,
          todayAmount: quote.amount, turnoverRate: quote.turnoverRate,
          vwap: latestMinute?.avgPrice || (quote.volume > 0 ? quote.amount / quote.volume : 0),
          updateTime: quote.updateTime, themes: [],
        });
        alerts.push(...evaluateStockSignal(stock, quote, minutes, singleton.state.settings));
        const wave = await evaluateWaveSignals(stock, quote, minutes, singleton.state.settings, new Date());
        alerts.push(...wave.alerts);
        const tBuyPrice = stock.tTrade?.buyPrice;
        if (stock.tTrade?.executed && stock.tTrade.date === shanghaiDateKey() && typeof tBuyPrice === 'number' && tBuyPrice > 0 && latestMinute) {
          const drop = (tBuyPrice - latestMinute.price) / tBuyPrice * 100;
          if (drop > singleton.state.settings.tFailurePercent && latestMinute.price < latestMinute.avgPrice) {
            alerts.push(createWaveAlert(stock, quote, minutes, 't_failure', '做 T 失效提醒', `正 T 低吸价 ${tBuyPrice.toFixed(2)}，现价继续跌破 ${drop.toFixed(2)}% 且未站回 VWAP；尾盘择机剔除多买仓位，防止被动补仓`));
          }
        }
        if (wave.highestChanged && stock.wave) {
          const previousHighest = stock.wave.highestPrice || 0;
          const nextHighest = Math.max(previousHighest, quote.price);
          if (nextHighest > previousHighest) {
            stock.wave.highestPrice = nextHighest;
            stock.wave.highestAt = new Date().toISOString();
            anyHighestChanged = true;
          }
        }
      } catch (error) {
        errors.push(`${stock.fullCode} ${stock.name}：${error instanceof Error ? error.message : '真实行情获取失败'}`);
      }
    }
    if (anyHighestChanged) await writeMonitorStocks(stocks);
    const now = Date.now();
    const fresh = alerts.filter((alert) => (singleton.state.cooldowns[`${alert.fullCode}:${alert.type}`] || 0) <= now);
    for (const alert of fresh) {
      singleton.state.cooldowns[`${alert.fullCode}:${alert.type}`] = now + 15 * 60_000;
      await archiveAlert(alert);
      if (singleton.state.settings.dingtalkEnabled) {
        const delivered = await deliverAlert(alert);
        if (!delivered) errors.push(`${alert.fullCode} ${alert.name}：钉钉推送失败，请检查服务端配置`);
      }
    }
    for (const [key, expiry] of Object.entries(singleton.state.cooldowns)) if (expiry < now - 86_400_000) delete singleton.state.cooldowns[key];
    singleton.state.alerts = [...fresh.reverse(), ...singleton.state.alerts].slice(0, 200);
    singleton.state.lastPool = pool;
    singleton.state.lastScannedCount = stocks.length;
    singleton.state.lastErrors = errors;
    const allFailed = stocks.length > 0 && pool.length === 0 && errors.length >= stocks.length;
    singleton.state.lastScanStatus = allFailed ? 'error' : 'success';
    singleton.state.lastScanMessage = stocks.length ? `服务端已扫描 ${stocks.length} 只，新增 ${fresh.length} 条预警${errors.length ? `，${errors.length} 项失败` : ''}` : '监控股票池为空，请添加股票或 ETF';
    if (isTradingTime()) {
      if (allFailed) {
        singleton.state.consecutiveFailureRounds += 1;
        if (singleton.state.consecutiveFailureRounds >= 3 && !singleton.state.connectionAlertActive && singleton.state.settings.dingtalkEnabled) {
          await sendMarkdownMessage('行情接口异常', `### 行情接口异常\n\n连续 ${singleton.state.consecutiveFailureRounds} 轮全部抓数失败，已暂停重复告警。\n\n${errors.slice(0, 3).join('\n')}`);
          singleton.state.connectionAlertActive = true;
        }
      } else if (pool.length > 0) {
        if (singleton.state.connectionAlertActive && singleton.state.settings.dingtalkEnabled) await sendMarkdownMessage('接口已恢复', '### 行情接口已恢复\n\n本轮真实行情抓取成功，监控继续运行。');
        singleton.state.consecutiveFailureRounds = 0;
        singleton.state.connectionAlertActive = false;
      }
    }
  } catch (error) {
    singleton.state.lastScanStatus = 'error';
    singleton.state.lastScanMessage = error instanceof Error ? error.message : '服务端扫描失败';
    singleton.state.lastErrors = [singleton.state.lastScanMessage];
  } finally {
    singleton.running = false;
    await persist(singleton);
  }
  return singleton.state;
}

export function getMonitorServerState(): MonitorServerState {
  return getSingleton().state;
}

export async function updateMonitorConfig(input: { monitoring?: boolean; settings?: Partial<MonitorSettings>; clearAlerts?: boolean }): Promise<MonitorServerState> {
  const singleton = getSingleton();
  if (input.clearAlerts) singleton.state.alerts = [];
  if (typeof input.monitoring === 'boolean') singleton.state.monitoring = input.monitoring;
  if (input.settings) {
    const next = { ...singleton.state.settings, ...input.settings };
    if (!Number.isFinite(next.volumeMultiple) || next.volumeMultiple < 1 || next.volumeMultiple > 20) throw new Error('放量倍数必须在 1–20 之间');
    if (!Number.isFinite(next.lowDeviation) || next.lowDeviation >= 0 || next.lowDeviation < -20) throw new Error('低吸偏离阈值必须为 -20%–0%');
    if (!Number.isFinite(next.highDeviation) || next.highDeviation <= 0 || next.highDeviation > 20) throw new Error('高抛偏离阈值必须为 0%–20%');
    if (next.waveMaDeviation <= 0 || next.waveMaDeviation > 10 || next.waveProfitTrigger <= 0 || next.waveDrawback <= 0 || next.waveTurnoverLimit <= 0 || next.waveHighDrawback <= 0) throw new Error('波段阈值必须为合理的正数');
    singleton.state.settings = {
      volumeMultiple: next.volumeMultiple, requireAboveVwap: Boolean(next.requireAboveVwap),
      requireTwoMinutes: Boolean(next.requireTwoMinutes), lowDeviation: next.lowDeviation,
      highDeviation: next.highDeviation, dingtalkEnabled: Boolean(next.dingtalkEnabled),
      turnConfirmation: Boolean(next.turnConfirmation), waveMaDeviation: next.waveMaDeviation,
      waveProfitTrigger: next.waveProfitTrigger, waveDrawback: next.waveDrawback,
      waveTurnoverLimit: next.waveTurnoverLimit, waveHighDrawback: next.waveHighDrawback,
      heartbeatEnabled: Boolean(next.heartbeatEnabled), auctionReportEnabled: Boolean(next.auctionReportEnabled),
      tailReportEnabled: Boolean(next.tailReportEnabled), closeReportEnabled: Boolean(next.closeReportEnabled),
      tFailurePercent: Math.min(20, Math.max(0.1, next.tFailurePercent || 1)),
    };
  }
  singleton.state.lastScanMessage = singleton.state.monitoring ? '配置已保存到服务端，下一分钟自动生效' : '服务端监控已暂停，配置已保存';
  await persist(singleton);
  return singleton.state;
}

function shanghaiSeconds(date = new Date()): number {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', second: '2-digit' }).format(date));
}

async function runScheduledTasks(): Promise<void> {
  const singleton = getSingleton();
  if (singleton.taskRunning || !isAShareTradingDay()) return;
  const now = new Date();
  const minutes = shanghaiMinutes(now);
  const seconds = shanghaiSeconds(now);
  const date = shanghaiDateKey(now);
  const due = (name: string) => !singleton.state.taskRuns[`${date}:${name}`];
  const mark = async (name: string, message: string) => {
    singleton.state.taskRuns[`${date}:${name}`] = new Date().toISOString();
    singleton.state.lastTaskMessage = message;
    const keys = Object.keys(singleton.state.taskRuns).sort();
    for (const key of keys.slice(0, Math.max(0, keys.length - 120))) delete singleton.state.taskRuns[key];
    await persist(singleton);
  };
  const jobs: Array<[string, boolean, () => Promise<string>]> = [
    ['heartbeat', singleton.state.settings.heartbeatEnabled && minutes === 555 && due('heartbeat'), async () => {
      const stocks = await readMonitorStocks();
      const quote = await getRealQuote('SH000001');
      const ok = quote.price > 0;
      const message = `哨兵在线｜监控 ${stocks.length} 只｜行情源${ok ? '正常' : '异常'}`;
      await deliverReport('heartbeat', '盘前哨兵心跳', `### ${message}\n\n${date} 09:15\n\n> 后台调度器运行中`);
      return message;
    }],
    ['auction', singleton.state.settings.auctionReportEnabled && minutes === 565 && seconds >= 30 && due('auction'), async () => {
      const [monitorStocks, watchStocks] = await Promise.all([readMonitorStocks(), readAuctionWatch()]);
      const candidates = new Map<string, { fullCode: string; code: string; name: string; sources: Set<string> }>();
      for (const stock of monitorStocks) candidates.set(stock.fullCode, { fullCode: stock.fullCode, code: stock.code, name: stock.name, sources: new Set(['主力监控池']) });
      for (const stock of watchStocks) {
        const existing = candidates.get(stock.fullCode);
        if (existing) existing.sources.add(stock.source);
        else candidates.set(stock.fullCode, { fullCode: stock.fullCode, code: stock.code, name: stock.name, sources: new Set([stock.source]) });
      }
      const matches: Array<{ code: string; name: string; line: string }> = [];
      for (const stock of candidates.values()) {
        const quote = await getRealQuote(stock.fullCode);
        if (quote.changePercent >= 0.5 && quote.changePercent <= 3 && (quote.amount > 5_000_000 || quote.volumeRatio > 2.5)) {
          matches.push({ code: stock.code, name: stock.name, line: `**${stock.name}（${stock.code}）**｜${Array.from(stock.sources).join('+')}｜高开 ${quote.changePercent.toFixed(2)}%｜竞价成交额 ${(quote.amount / 10000).toFixed(0)} 万｜量比 ${quote.volumeRatio.toFixed(2)}` });
        }
      }
      let content = `### 集合竞价筛选\n\n${matches.length ? matches.map((item) => item.line).join('\n\n') : '主力监控池与次日观察池暂无符合高开与活跃度条件的标的'}\n\n> 仅为真实行情筛选，不构成投资建议`;
      content = await appendReportRisk(content, matches);
      await deliverReport('auction', '竞价战报', content);
      return `竞价战报完成，扫描 ${candidates.size} 只，命中 ${matches.length} 只`;
    }],
    ['tail-report', singleton.state.settings.tailReportEnabled && minutes >= 875 && minutes <= 877 && due('tail-report'), async () => {
      const result = await scanPreset('tail_sniper');
      const stocks = result.stocks.filter((stock) => stock.aboveVwap).slice(0, 5);
      await trackStrategyResults('tail_sniper', stocks);
      await deliverReport('tail-report', '尾盘狙击战报', `### 尾盘 2:30 狙击 TOP5\n\n${stocks.length ? reportLines(stocks) : '暂无同时满足策略并站稳 VWAP 的标的'}${result.errors.length ? `\n\n复核警告 ${result.errors.length} 项` : ''}\n\n> 仅为真实行情筛选，不构成投资建议`);
      return `尾盘战报完成，推送 ${stocks.length} 只`;
    }],
    ['close-report', singleton.state.settings.closeReportEnabled && minutes >= 905 && minutes <= 908 && due('close-report'), async () => {
      const dawn = await scanPreset('dawn');
      const firstNegative = await scanPreset('first_yin');
      const dawnStocks = dawn.stocks.slice(0, 10);
      const negativeStocks = firstNegative.stocks.slice(0, 10);
      await trackStrategyResults('dawn', dawnStocks);
      await trackStrategyResults('first_yin', negativeStocks);
      const combined = [...dawnStocks, ...negativeStocks].filter((stock, index, all) => all.findIndex((candidate) => candidate.fullCode === stock.fullCode) === index).slice(0, 10);
      await replaceCloseReportWatch(combined, date);
      await deliverReport('close-report', '盘后复盘池', `### 主板破晓\n\n${dawnStocks.length ? reportLines(dawnStocks) : '暂无候选'}\n\n### 涨停首阴低吸\n\n${negativeStocks.length ? reportLines(negativeStocks) : '暂无候选'}\n\n> 前 ${combined.length} 只已流转到次日竞价观察池；数据来自真实行情与历史 K 线，不构成投资建议`);
      return `盘后复盘完成，破晓 ${dawnStocks.length} 只，首阴 ${negativeStocks.length} 只，观察池 ${combined.length} 只`;
    }],
    ['strategy-settle', minutes >= 910 && minutes <= 913 && due('strategy-settle'), async () => `策略前向结算完成，更新 ${await settleStrategyTracker(date)} 条记录`],
    ['holdings-risk-noon', minutes === 725 && due('holdings-risk-noon'), async () => {
      const result = await scanHoldingsRisk(now);
      return `持仓午间公告扫描完成，${result.checked} 只，命中 ${result.hits.length} 只${result.errors.length ? `，${result.errors.length} 项失败` : ''}`;
    }],
    ['strategy-settle-retry', minutes >= 930 && minutes <= 934 && due('strategy-settle-retry'), async () => `15:30 到期记录二次补算完成，更新 ${await settleStrategyTracker(date)} 条记录`],
    ['holdings-risk-close', minutes >= 932 && minutes <= 936 && due('holdings-risk-close'), async () => {
      const result = await scanHoldingsRisk(now);
      return `持仓盘后公告扫描完成，${result.checked} 只，命中 ${result.hits.length} 只${result.errors.length ? `，${result.errors.length} 项失败` : ''}`;
    }],
    ['weekly-backup', new Date(`${date}T12:00:00+08:00`).getUTCDay() === 5 && minutes >= 935 && minutes <= 940 && due('weekly-backup'), async () => {
      const result = await runWeeklyBackup(date);
      return `周五自动备份完成：${result.copied.length} 个文件，目录 ${result.directory}`;
    }],
  ];
  const job = jobs.find(([, active]) => active);
  if (!job) return;
  singleton.taskRunning = true;
  try {
    const message = await job[2]();
    await mark(job[0], message);
  } catch (error) {
    const message = `${job[0]} 执行失败：${error instanceof Error ? error.message : '真实数据接口不可用'}`;
    await mark(job[0], message);
    console.error(`[MonitorTask] ${message}`);
  } finally {
    singleton.taskRunning = false;
  }
}

export async function startMonitorScheduler(): Promise<void> {
  const singleton = getSingleton();
  if (singleton.timer) return;
  if (singleton.starting) return singleton.starting;
  singleton.starting = (async () => {
    singleton.state = await loadState();
    await runMonitorScan();
    singleton.timer = setInterval(() => {
      const now = new Date();
      const status = getMarketStatus(now);
      void runScheduledTasks();
      if (!isAShareTradingDay(now)) {
        singleton.state.lastScanStatus = 'sleeping';
        singleton.state.lastScanMessage = '周末或法定节假日休市，全部行情任务静默';
        return;
      }
      if (!isTradingTime(now) || isOpeningNoise(now)) {
        singleton.state.lastScanStatus = 'sleeping';
        singleton.state.lastScanMessage = status === 'mid_break' ? '午间休市，服务端调度器休眠' : '非有效扫描时段，服务端调度器休眠';
        return;
      }
      const minute = shanghaiMinute(now);
      if (minute !== singleton.lastHoldingsMinute && !singleton.holdingsRunning) {
        singleton.lastHoldingsMinute = minute;
        singleton.holdingsRunning = true;
        const holdingsMinutes = shanghaiMinutes(now);
        void scanHoldingsDiagnostics(now, { tailCheck: holdingsMinutes >= 880 && holdingsMinutes <= 900 })
          .catch((error: unknown) => console.error('[Holdings] 持仓台账诊断失败', error))
          .finally(() => { singleton.holdingsRunning = false; });
      }
      if (!singleton.state.monitoring) return;
      if (minute === singleton.lastMinute) return;
      singleton.lastMinute = minute;
      void runMonitorScan();
    }, 15_000);
    singleton.timer.unref();
    console.log('[Monitor] 服务端常驻调度器已启动（单例，每分钟交易时段扫描）');
  })();
  try {
    await singleton.starting;
  } finally {
    singleton.starting = null;
  }
}
