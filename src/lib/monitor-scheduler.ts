import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { AlertItem, StockPoolItem } from '@/types/stock';
import { DEFAULT_MONITOR_SETTINGS, evaluateStockSignal, getMarketStatus, isOpeningNoise, isTradingTime, type MonitorSettings } from '@/lib/monitor-api';
import { getRealMinuteData, getRealQuote } from '@/lib/real-stock-api';
import { sendStockAlert } from '@/lib/dingtalk';
import { readMonitorStocks, writeJsonAtomic } from '@/lib/monitor-store';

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
}

interface SchedulerSingleton {
  state: MonitorServerState;
  timer: NodeJS.Timeout | null;
  starting: Promise<void> | null;
  running: boolean;
  lastMinute: string;
  writeQueue: Promise<void>;
}

function defaultState(): MonitorServerState {
  return {
    version: 1, monitoring: true, settings: { ...DEFAULT_MONITOR_SETTINGS }, alerts: [],
    lastScanAt: null, lastScanStatus: 'idle', lastScanMessage: '服务端调度器已就绪，等待交易时段',
    lastPool: [], lastScannedCount: 0, lastErrors: [], cooldowns: {}, startedAt: new Date().toISOString(),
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
      lastScanStatus: 'idle', lastScanMessage: '服务已重启，等待下一次服务端扫描',
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[Monitor] 状态文件读取失败，将使用默认配置', error);
    return initial;
  }
}

function getSingleton(): SchedulerSingleton {
  const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: SchedulerSingleton };
  if (!scope[GLOBAL_KEY]) {
    scope[GLOBAL_KEY] = { state: defaultState(), timer: null, starting: null, running: false, lastMinute: '', writeQueue: Promise.resolve() };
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

export async function runMonitorScan(force = false): Promise<MonitorServerState> {
  const singleton = getSingleton();
  if (singleton.running) return singleton.state;
  if (!force && (!singleton.state.monitoring || !isTradingTime() || isOpeningNoise())) return singleton.state;
  singleton.running = true;
  singleton.state.lastScanStatus = 'running';
  singleton.state.lastScanAt = new Date().toISOString();
  singleton.state.lastErrors = [];
  try {
    const stocks = await readMonitorStocks();
    const alerts: AlertItem[] = [];
    const errors: string[] = [];
    const pool: StockPoolItem[] = [];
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
      } catch (error) {
        errors.push(`${stock.fullCode} ${stock.name}：${error instanceof Error ? error.message : '真实行情获取失败'}`);
      }
    }
    const now = Date.now();
    const fresh = alerts.filter((alert) => (singleton.state.cooldowns[`${alert.fullCode}:${alert.type}`] || 0) <= now);
    for (const alert of fresh) {
      singleton.state.cooldowns[`${alert.fullCode}:${alert.type}`] = now + 15 * 60_000;
      if (singleton.state.settings.dingtalkEnabled) {
        const delivered = await sendStockAlert(alert);
        if (!delivered) errors.push(`${alert.fullCode} ${alert.name}：钉钉推送失败，请检查服务端配置`);
      }
    }
    for (const [key, expiry] of Object.entries(singleton.state.cooldowns)) if (expiry < now - 86_400_000) delete singleton.state.cooldowns[key];
    singleton.state.alerts = [...fresh.reverse(), ...singleton.state.alerts].slice(0, 200);
    singleton.state.lastPool = pool;
    singleton.state.lastScannedCount = stocks.length;
    singleton.state.lastErrors = errors;
    singleton.state.lastScanStatus = errors.length && !stocks.length ? 'error' : 'success';
    singleton.state.lastScanMessage = stocks.length ? `服务端已扫描 ${stocks.length} 只，新增 ${fresh.length} 条预警${errors.length ? `，${errors.length} 项失败` : ''}` : '监控股票池为空，请添加股票或 ETF';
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
    singleton.state.settings = {
      volumeMultiple: next.volumeMultiple, requireAboveVwap: Boolean(next.requireAboveVwap),
      requireTwoMinutes: Boolean(next.requireTwoMinutes), lowDeviation: next.lowDeviation,
      highDeviation: next.highDeviation, dingtalkEnabled: Boolean(next.dingtalkEnabled),
    };
  }
  singleton.state.lastScanMessage = singleton.state.monitoring ? '配置已保存到服务端，下一分钟自动生效' : '服务端监控已暂停，配置已保存';
  await persist(singleton);
  return singleton.state;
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
      if (!singleton.state.monitoring) return;
      if (!isTradingTime(now) || isOpeningNoise(now)) {
        singleton.state.lastScanStatus = 'sleeping';
        singleton.state.lastScanMessage = status === 'mid_break' ? '午间休市，服务端调度器休眠' : '非有效扫描时段，服务端调度器休眠';
        return;
      }
      const minute = shanghaiMinute(now);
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
