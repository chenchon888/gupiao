import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getRealKLine, getRealQuote } from '@/lib/real-stock-api';
import { writeJsonAtomic } from '@/lib/monitor-store';
import { getMarketSentiment, type MarketSentiment } from '@/lib/market-sentiment';
import { fetchExternalJson, isAShareTradingDay, shanghaiDateKey, toEastmoneySecId } from '@/lib/a-share';
import type { QuantScanItem } from '@/lib/quant-api';

export type DisciplineOutcome = '达标止盈' | '触发止损' | '震荡持有';
export interface StrategyTrackRecord {
  id: string; strategy: string; strategyName: string; code: string; fullCode: string; name: string;
  entryDate: string; entryPrice: number; createdAt: string;
  industry?: string; entryChangePercent?: number; entryTurnoverRate?: number; qualityScore?: number; entrySentiment?: MarketSentiment['level'];
  t1Date?: string; t1Close?: number; t1Return?: number; t1High?: number; t1HighReturn?: number;
  t3Date?: string; t3Close?: number; t3Return?: number;
  t5Date?: string; t5Close?: number; t5Return?: number;
  maxProfit3?: number; maxDrawdown3?: number; disciplineOutcome?: DisciplineOutcome; disciplineDetail?: string;
  entrySnapshotWarning?: string; dateValidatedAt?: string; updatedAt?: string;
  lastError?: string;
}
export interface TrackStrategyResult {
  added: number;
  updated: number;
  skipped: number;
  message?: string;
}
export interface StrategyTrackSummary {
  strategy: string; strategyName: string; samples: number;
  t1Samples: number; t1WinRate: number | null; t1AverageReturn: number | null;
  t1HighSamples: number; t1HighWinRate: number | null;
  t3Samples: number; t3WinRate: number | null; t3AverageReturn: number | null;
  t5Samples: number; t5WinRate: number | null; t5AverageReturn: number | null;
  averageMaxProfit3: number | null; averageMaxDrawdown3: number | null;
}
type TrackStock = Pick<QuantScanItem, 'code' | 'fullCode' | 'name' | 'price'> & Partial<Pick<QuantScanItem, 'industry' | 'changePercent' | 'turnoverRate' | 'qualityScore'>>;

const STORE_FILE = path.join(process.cwd(), '.strategy-tracker.json');
const GLOBAL_KEY = '__stock_ai_strategy_tracker_v1__';
const STRATEGY_NAMES: Record<string, string> = { dawn: '主板破晓', tail_sniper: '尾盘 2:30 狙击', first_yin: '涨停首阴低吸', ma_breakout: '均线黏合起爆', early_rise: '早盘半路起爆', midday_pullback: '午盘回踩低吸', dividend: '红利避风港' };
function queueTail(): Promise<unknown> { const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Promise<unknown> }; return scope[GLOBAL_KEY] || Promise.resolve(); }
async function readRecords(): Promise<StrategyTrackRecord[]> {
  await queueTail();
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_FILE, 'utf8')) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((value) => {
      if (!value || typeof value !== 'object') return [];
      const item = value as Partial<StrategyTrackRecord>;
      if (typeof item.id !== 'string' || typeof item.fullCode !== 'string' || typeof item.entryDate !== 'string' || !Number.isFinite(item.entryPrice)) return [];
      return [{ ...item, createdAt: typeof item.createdAt === 'string' ? item.createdAt : `${item.entryDate}T15:00:00+08:00` } as StrategyTrackRecord];
    });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error(`策略追踪账本读取失败：${error instanceof Error ? error.message : '格式错误'}`);
  }
}
async function writeRecords(records: StrategyTrackRecord[]): Promise<void> {
  const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Promise<unknown> };
  const operation = queueTail().catch(() => undefined).then(() => writeJsonAtomic(STORE_FILE, records));
  scope[GLOBAL_KEY] = operation;
  await operation;
}
function average(values: number[]): number | null { return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null; }
function winRate(values: number[]): number | null { return values.length ? values.filter((value) => value > 0).length / values.length * 100 : null; }

export function summarizeStrategyTracker(records: StrategyTrackRecord[]): StrategyTrackSummary[] {
  return [...new Set(records.map((record) => record.strategy))].map((strategy) => {
    const group = records.filter((record) => record.strategy === strategy);
    const t1 = group.map((item) => item.t1Return).filter((value): value is number => Number.isFinite(value));
    const t1High = group.map((item) => item.t1HighReturn).filter((value): value is number => Number.isFinite(value));
    const t3 = group.map((item) => item.t3Return).filter((value): value is number => Number.isFinite(value));
    const t5 = group.map((item) => item.t5Return).filter((value): value is number => Number.isFinite(value));
    const maxProfit = group.map((item) => item.maxProfit3).filter((value): value is number => Number.isFinite(value));
    const maxDrawdown = group.map((item) => item.maxDrawdown3).filter((value): value is number => Number.isFinite(value));
    return { strategy, strategyName: group[0]?.strategyName || STRATEGY_NAMES[strategy] || strategy, samples: group.length,
      t1Samples: t1.length, t1WinRate: winRate(t1), t1AverageReturn: average(t1), t1HighSamples: t1High.length, t1HighWinRate: winRate(t1High),
      t3Samples: t3.length, t3WinRate: winRate(t3), t3AverageReturn: average(t3), t5Samples: t5.length, t5WinRate: winRate(t5), t5AverageReturn: average(t5),
      averageMaxProfit3: average(maxProfit), averageMaxDrawdown3: average(maxDrawdown) };
  }).sort((a, b) => a.strategy.localeCompare(b.strategy));
}
export async function getStrategyTracker() {
  let records = await readRecords();
  try {
    const today = shanghaiDateKey();
    const klineCache = new Map<string, Awaited<ReturnType<typeof getRealKLine>>>();
    const repair = await repairMisdatedEntries(records, today, klineCache);
    if (repair.changed) {
      await writeRecords(records);
      if (repair.moved) {
        await settleStrategyTracker(today);
        records = await readRecords();
      }
    }
  } catch {
    // 历史日期修复失败不阻断账本读取，后续结算会继续尝试。
  }
  return { records: records.sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.createdAt.localeCompare(a.createdAt)).slice(0, 500), summaries: summarizeStrategyTracker(records), total: records.length };
}
function shanghaiMinutes(now: Date): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return Number(values.hour) * 60 + Number(values.minute);
}
function parseQuoteDate(updateTime: string): string | null {
  const match = updateTime.trim().match(/^(\d{4})[/-](\d{2})[/-](\d{2})(?:[ T]|$)/);
  if (!match) return null;
  const key = `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(`${key}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === key ? key : null;
}
async function resolveSnapshotDate(stock: TrackStock, now: Date): Promise<{ date: string; isFinal: boolean; blockedReason?: string }> {
  const [quote, rows] = await Promise.all([
    getRealQuote(stock.fullCode).catch(() => null),
    getRealKLine(stock.fullCode, 'day', 8).catch(() => []),
  ]);
  const today = shanghaiDateKey(now);
  const minutes = shanghaiMinutes(now);
  const quoteDate = quote ? parseQuoteDate(quote.updateTime) : null;
  const klineDate = rows.length ? rows[rows.length - 1].date.slice(0, 10) : null;
  const quoteTrusted = quoteDate !== null && isAShareTradingDay(now) && minutes >= 9 * 60 + 30;
  let date = klineDate || (quoteTrusted ? quoteDate : null);
  if (quoteTrusted && quoteDate && (!date || quoteDate > date)) date = quoteDate;
  if (!date) throw new Error('无法确认该标的真实行情交易日');
  if (date > today) return { date, isFinal: false, blockedReason: `行情日期 ${date} 晚于服务器交易日 ${today}，已拒绝写入` };
  if (minutes < 9 * 60 + 30 && date === today) {
    return { date, isFinal: false, blockedReason: `北京时间 09:30 前行情尚未进入真实交易时段，不生成 ${today} 的追踪记录` };
  }
  return { date, isFinal: date < today || (date === today && minutes >= 15 * 60) };
}
function applyFinalSnapshot(record: StrategyTrackRecord, stock: TrackStock, sentiment: MarketSentiment['level'] | undefined, nowIso: string): boolean {
  let changed = false;
  const next: Partial<StrategyTrackRecord> = {
    entryPrice: stock.price,
    entryChangePercent: stock.changePercent,
    entryTurnoverRate: stock.turnoverRate,
    qualityScore: stock.qualityScore,
    industry: stock.industry,
    entrySentiment: sentiment,
    updatedAt: nowIso,
    dateValidatedAt: nowIso,
  };
  for (const [key, value] of Object.entries(next)) {
    if (value === undefined) continue;
    if (record[key as keyof StrategyTrackRecord] !== value) {
      Object.assign(record, { [key]: value });
      changed = true;
    }
  }
  if (typeof stock.turnoverRate === 'number' && Number.isFinite(stock.turnoverRate) && record.entrySnapshotWarning) {
    delete record.entrySnapshotWarning;
    changed = true;
  }
  return changed;
}

export async function trackStrategyResults(strategy: string, stocks: TrackStock[], entrySentiment?: MarketSentiment['level']): Promise<TrackStrategyResult> {
  const records = await readRecords();
  let sentiment = entrySentiment;
  if (!sentiment && stocks.length) { try { sentiment = (await getMarketSentiment()).level; } catch { /* 大盘接口失败不影响真实入选记录，情绪字段留空 */ } }
  const now = new Date();
  const nowIso = now.toISOString();
  const result: TrackStrategyResult = { added: 0, updated: 0, skipped: 0 };
  const skipMessages: string[] = [];
  const preOpenDates = new Set<string>();
  for (const stock of stocks) {
    if (!Number.isFinite(stock.price) || stock.price <= 0) continue;
    let resolved: Awaited<ReturnType<typeof resolveSnapshotDate>>;
    try {
      resolved = await resolveSnapshotDate(stock, now);
    } catch (error) {
      result.skipped += 1;
      skipMessages.push(error instanceof Error ? error.message : '无法确认真实交易日，未写入追踪');
      continue;
    }
    if (resolved.blockedReason) {
      result.skipped += 1;
      skipMessages.push(resolved.blockedReason);
      continue;
    }
    if (shanghaiMinutes(now) < 9 * 60 + 30 && resolved.date < shanghaiDateKey(now)) preOpenDates.add(resolved.date);
    const id = `${strategy}:${stock.fullCode}:${resolved.date}`;
    const existing = records.find((record) => record.id === id);
    if (existing) {
      if (resolved.isFinal) {
        if (applyFinalSnapshot(existing, stock, sentiment, nowIso)) result.updated += 1;
      } else {
        result.skipped += 1;
        skipMessages.push(`${stock.name} ${resolved.date} 已有盘中记录，15:00 后再次触发将用最终收盘价更新`);
      }
      continue;
    }
    records.push({ id, strategy, strategyName: STRATEGY_NAMES[strategy] || strategy, code: stock.code, fullCode: stock.fullCode, name: stock.name,
      entryDate: resolved.date, entryPrice: stock.price, createdAt: nowIso, industry: stock.industry,
      entryChangePercent: stock.changePercent, entryTurnoverRate: stock.turnoverRate, qualityScore: stock.qualityScore,
      entrySentiment: sentiment, dateValidatedAt: nowIso });
    result.added += 1;
  }
  if (result.added || result.updated) await writeRecords(records.slice(-2000));
  if (result.added && preOpenDates.size) {
    result.message = `当前仍为上一交易日行情，已按真实交易日 ${Array.from(preOpenDates).sort().join('、')} 写入，不会记为今日`;
  } else if (result.added && result.updated) {
    result.message = `新增 ${result.added} 条追踪，并用盘后最终价更新 ${result.updated} 条当日记录`;
  } else if (result.added) {
    result.message = `已纳入 ${result.added} 条前向追踪`;
  } else if (result.updated) {
    result.message = `已用 15:00 后最终收盘快照更新 ${result.updated} 条当日记录`;
  } else if (skipMessages.length) {
    result.message = skipMessages[0];
  }
  return result;
}
const pct = (price: number, entryPrice: number) => (price / entryPrice - 1) * 100;

async function fetchHistoricalTurnover(fullCode: string): Promise<Map<string, number> | null> {
  try {
    const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${toEastmoneySecId(fullCode)}&fields1=f1&fields2=f51,f61&klt=101&fqt=1&end=20500101&lmt=220`;
    const payload = await fetchExternalJson<{ data?: { klines?: string[] } }>(url, {
      label: `${fullCode}历史换手率`, timeoutMs: 8000, retries: 0,
    });
    const rows = payload.data?.klines;
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const map = new Map<string, number>();
    for (const row of rows) {
      const [date, turnoverText] = String(row).split(',');
      const turnover = Number(turnoverText);
      if (date && Number.isFinite(turnover) && turnover >= 0) map.set(date.slice(0, 10), turnover);
    }
    return map.size ? map : null;
  } catch {
    return null;
  }
}

function addDaysKey(dateKey: string, days: number): string {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function priceMatchesKline(entryPrice: number, close: number): boolean {
  return Number.isFinite(entryPrice) && Number.isFinite(close) && Math.abs(entryPrice - close) <= Math.max(0.01, close * 0.003);
}
function clearSettlementFields(record: StrategyTrackRecord): void {
  const keys: Array<keyof StrategyTrackRecord> = [
    't1Date', 't1Close', 't1Return', 't1High', 't1HighReturn',
    't3Date', 't3Close', 't3Return', 't5Date', 't5Close', 't5Return',
    'maxProfit3', 'maxDrawdown3', 'disciplineOutcome', 'disciplineDetail',
  ];
  for (const key of keys) delete record[key];
}
const repairAttempts = new Set<string>();
async function repairMisdatedEntries(
  records: StrategyTrackRecord[],
  today: string,
  klineCache: Map<string, Awaited<ReturnType<typeof getRealKLine>>>,
): Promise<{ changed: boolean; moved: boolean }> {
  const earliest = addDaysKey(today, -7);
  const latest = addDaysKey(today, 1);
  const minutes = shanghaiMinutes(new Date());
  const canValidate = (dateKey: string) => dateKey < today || minutes >= 15 * 60;
  let changed = false;
  let moved = false;
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    if (record.dateValidatedAt || record.entryDate < earliest || record.entryDate > latest) continue;
    const attemptKey = `${record.id}:${record.entryDate}`;
    if (repairAttempts.has(attemptKey)) continue;
    let rows = klineCache.get(record.fullCode);
    if (!rows) {
      try {
        rows = await getRealKLine(record.fullCode, 'day', 160);
        klineCache.set(record.fullCode, rows);
      } catch {
        continue;
      }
    }
    repairAttempts.add(attemptKey);
    const exactIndex = rows.findIndex((row) => row.date.slice(0, 10) === record.entryDate);
    const exactRow = exactIndex >= 0 ? rows[exactIndex] : null;
    if (exactRow && priceMatchesKline(record.entryPrice, exactRow.close)) {
      if (canValidate(record.entryDate)) {
        record.dateValidatedAt = new Date().toISOString();
        changed = true;
      }
      continue;
    }
    let previousIndex = exactIndex > 0 ? exactIndex - 1 : -1;
    if (exactIndex < 0) {
      for (let rowIndex = rows.length - 1; rowIndex >= 0; rowIndex -= 1) {
        if (rows[rowIndex].date.slice(0, 10) < record.entryDate) { previousIndex = rowIndex; break; }
      }
    }
    const previousRow = previousIndex >= 0 ? rows[previousIndex] : null;
    const previousChange = previousRow && previousIndex > 0 && rows[previousIndex - 1].close > 0
      ? pct(previousRow.close, rows[previousIndex - 1].close)
      : NaN;
    const changeMatchesPrevious = Number.isFinite(record.entryChangePercent)
      && Number.isFinite(previousChange)
      && Math.abs(Number(record.entryChangePercent) - previousChange) <= 0.35;
    const shouldMove = Boolean(previousRow)
      && priceMatchesKline(record.entryPrice, previousRow!.close)
      && (exactIndex < 0 || changeMatchesPrevious);
    if (shouldMove && previousRow) {
      const previousDate = previousRow.date.slice(0, 10);
      const targetId = `${record.strategy}:${record.fullCode}:${previousDate}`;
      const duplicate = records.find((candidate) => candidate !== record && candidate.id === targetId);
      if (duplicate) {
        records.splice(index, 1);
        index -= 1;
        changed = true;
        continue;
      }
      record.entryDate = previousDate;
      record.id = targetId;
      record.createdAt = `${record.entryDate}T15:05:00+08:00`;
      record.entryPrice = previousRow.close;
      if (Number.isFinite(previousChange)) record.entryChangePercent = previousChange;
      clearSettlementFields(record);
      record.updatedAt = new Date().toISOString();
      if (canValidate(record.entryDate)) record.dateValidatedAt = record.updatedAt;
      else delete record.dateValidatedAt;
      moved = true;
      changed = true;
      continue;
    }
    if (exactIndex >= 0 && canValidate(record.entryDate)) {
      record.dateValidatedAt = new Date().toISOString();
      changed = true;
    }
  }
  return { changed, moved };
}

export async function settleStrategyTracker(today: string): Promise<number> {
  const records = await readRecords();
  const klineCache = new Map<string, Awaited<ReturnType<typeof getRealKLine>>>();
  const repair = await repairMisdatedEntries(records, today, klineCache);
  let dirty = repair.changed;
  let changed = 0;
  const turnoverCache = new Map<string, Promise<Map<string, number> | null>>();
  const loadTurnover = (fullCode: string) => {
    let pending = turnoverCache.get(fullCode);
    if (!pending) {
      pending = fetchHistoricalTurnover(fullCode);
      turnoverCache.set(fullCode, pending);
    }
    return pending;
  };
  for (const record of records) {
    if (record.entryDate >= today) continue;
    let recordChanged = false;
    try {
      let rows = klineCache.get(record.fullCode);
      if (!rows) { rows = await getRealKLine(record.fullCode, 'day', 160); klineCache.set(record.fullCode, rows); }
      const entryIndex = rows.findIndex((row) => row.date.slice(0, 10) === record.entryDate);
      if (entryIndex < 0) { record.lastError = '真实日 K 中未找到入选日，请核对入选日期或复权口径'; dirty = true; continue; }
      if (typeof record.entryChangePercent !== 'number' || !Number.isFinite(record.entryChangePercent)) {
        const entryRow = rows[entryIndex];
        const previousRow = entryIndex > 0 ? rows[entryIndex - 1] : null;
        const entryChange = previousRow && previousRow.close > 0 ? pct(entryRow.close, previousRow.close) : NaN;
        if (Number.isFinite(entryChange)) {
          record.entryChangePercent = entryChange;
          recordChanged = true;
        }
      }
      if (typeof record.entryTurnoverRate !== 'number' || !Number.isFinite(record.entryTurnoverRate)) {
        const turnoverMap = await loadTurnover(record.fullCode);
        const entryTurnover = turnoverMap?.get(record.entryDate);
        if (typeof entryTurnover === 'number' && Number.isFinite(entryTurnover)) {
          record.entryTurnoverRate = entryTurnover;
          delete record.entrySnapshotWarning;
          recordChanged = true;
        } else if (!record.entrySnapshotWarning) {
          record.entrySnapshotWarning = '入选日换手率回补失败：真实历史换手率接口不可用，未使用估算值替代';
          recordChanged = true;
        }
      }
      const available = rows.slice(entryIndex + 1).filter((row) => row.date.slice(0, 10) <= today && row.close > 0);
      const t1 = available[0], t3 = available[2], t5 = available[4];
      if (t1) {
        const values = { t1Date: t1.date.slice(0, 10), t1Close: t1.close, t1Return: pct(t1.close, record.entryPrice), t1High: t1.high, t1HighReturn: pct(t1.high, record.entryPrice) };
        for (const [key, value] of Object.entries(values)) if (record[key as keyof StrategyTrackRecord] !== value) { Object.assign(record, { [key]: value }); recordChanged = true; }
        if (record.strategy === 'tail_sniper' && Number(record.t1HighReturn) >= 2.5 && (record.disciplineOutcome !== '达标止盈' || !record.disciplineDetail)) {
          record.disciplineOutcome = '达标止盈'; record.disciplineDetail = '尾盘策略 T+1 盘中最高达到 +2.5%'; recordChanged = true;
        }
      }
      if (t3) {
        const values = { t3Date: t3.date.slice(0, 10), t3Close: t3.close, t3Return: pct(t3.close, record.entryPrice) };
        for (const [key, value] of Object.entries(values)) if (record[key as keyof StrategyTrackRecord] !== value) { Object.assign(record, { [key]: value }); recordChanged = true; }
        const period = available.slice(0, 3);
        const maxProfit3 = pct(Math.max(...period.map((row) => row.high)), record.entryPrice);
        const maxDrawdown3 = pct(Math.min(...period.map((row) => row.low)), record.entryPrice);
        if (record.maxProfit3 !== maxProfit3) { record.maxProfit3 = maxProfit3; recordChanged = true; }
        if (record.maxDrawdown3 !== maxDrawdown3) { record.maxDrawdown3 = maxDrawdown3; recordChanged = true; }
        let outcome: DisciplineOutcome = '震荡持有';
        let detail = 'T+1 至 T+3 未触发默认 -5% 止损或 +8% 止盈';
        if (record.strategy === 'tail_sniper' && Number(record.t1HighReturn) >= 2.5) { outcome = '达标止盈'; detail = '尾盘策略 T+1 盘中最高达到 +2.5%'; }
        else {
          for (const row of period) {
            // 同一日同时触及止盈止损时无法从日 K 判断先后，采用止损优先的保守口径。
            if (pct(row.low, record.entryPrice) <= -5) { outcome = '触发止损'; detail = `${row.date.slice(0, 10)} 最低价触及 -5%；同日双触发按止损优先`; break; }
            if (pct(row.high, record.entryPrice) >= 8) { outcome = '达标止盈'; detail = `${row.date.slice(0, 10)} 最高价触及 +8%`; break; }
          }
        }
        if (record.disciplineOutcome !== outcome || record.disciplineDetail !== detail) { record.disciplineOutcome = outcome; record.disciplineDetail = detail; recordChanged = true; }
      }
      if (t5) {
        const values = { t5Date: t5.date.slice(0, 10), t5Close: t5.close, t5Return: pct(t5.close, record.entryPrice) };
        for (const [key, value] of Object.entries(values)) if (record[key as keyof StrategyTrackRecord] !== value) { Object.assign(record, { [key]: value }); recordChanged = true; }
      }
      if (record.lastError) { delete record.lastError; dirty = true; }
      if (recordChanged) { changed += 1; dirty = true; }
    } catch (error) { record.lastError = error instanceof Error ? error.message : '真实 K 线结算失败'; dirty = true; }
  }
  if (dirty) await writeRecords(records);
  return changed;
}
