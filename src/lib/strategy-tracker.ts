import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getRealKLine } from '@/lib/real-stock-api';
import { writeJsonAtomic } from '@/lib/monitor-store';
import type { QuantScanItem } from '@/lib/quant-api';

export interface StrategyTrackRecord {
  id: string;
  strategy: string;
  strategyName: string;
  code: string;
  fullCode: string;
  name: string;
  entryDate: string;
  entryPrice: number;
  createdAt: string;
  t1Date?: string;
  t1Close?: number;
  t1Return?: number;
  t3Date?: string;
  t3Close?: number;
  t3Return?: number;
  lastError?: string;
}

export interface StrategyTrackSummary {
  strategy: string;
  strategyName: string;
  samples: number;
  t1Samples: number;
  t1WinRate: number | null;
  t1AverageReturn: number | null;
  t3Samples: number;
  t3WinRate: number | null;
  t3AverageReturn: number | null;
}

const STORE_FILE = path.join(process.cwd(), '.strategy-tracker.json');
const GLOBAL_KEY = '__stock_ai_strategy_tracker_v1__';
const STRATEGY_NAMES: Record<string, string> = { dawn: '主板破晓', tail_sniper: '尾盘 2:30 狙击', first_yin: '涨停首阴低吸', ma_breakout: '均线黏合起爆', early_rise: '早盘半路起爆', midday_pullback: '午盘回踩低吸' };

function queueTail(): Promise<unknown> {
  const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: Promise<unknown> };
  return scope[GLOBAL_KEY] || Promise.resolve();
}

async function readRecords(): Promise<StrategyTrackRecord[]> {
  await queueTail();
  try {
    const parsed = JSON.parse(await fs.readFile(STORE_FILE, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is StrategyTrackRecord => Boolean(item && typeof item === 'object' && typeof (item as StrategyTrackRecord).id === 'string')) : [];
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

function average(values: number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function summarizeStrategyTracker(records: StrategyTrackRecord[]): StrategyTrackSummary[] {
  const strategies = [...new Set(records.map((record) => record.strategy))];
  return strategies.map((strategy) => {
    const group = records.filter((record) => record.strategy === strategy);
    const t1 = group.filter((record) => Number.isFinite(record.t1Return));
    const t3 = group.filter((record) => Number.isFinite(record.t3Return));
    const winRate = (items: StrategyTrackRecord[], key: 't1Return' | 't3Return') => items.length ? items.filter((item) => Number(item[key]) > 0).length / items.length * 100 : null;
    return {
      strategy, strategyName: group[0]?.strategyName || STRATEGY_NAMES[strategy] || strategy, samples: group.length,
      t1Samples: t1.length, t1WinRate: winRate(t1, 't1Return'), t1AverageReturn: average(t1.map((item) => Number(item.t1Return))),
      t3Samples: t3.length, t3WinRate: winRate(t3, 't3Return'), t3AverageReturn: average(t3.map((item) => Number(item.t3Return))),
    };
  }).sort((a, b) => a.strategy.localeCompare(b.strategy));
}

export async function getStrategyTracker() {
  const records = await readRecords();
  return { records: records.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 500), summaries: summarizeStrategyTracker(records), total: records.length };
}

export async function trackStrategyResults(strategy: string, stocks: Array<Pick<QuantScanItem, 'code' | 'fullCode' | 'name' | 'price'>>, entryDate: string): Promise<number> {
  const records = await readRecords();
  let added = 0;
  for (const stock of stocks) {
    if (!Number.isFinite(stock.price) || stock.price <= 0) continue;
    const id = `${strategy}:${stock.fullCode}:${entryDate}`;
    if (records.some((record) => record.id === id)) continue;
    records.push({ id, strategy, strategyName: STRATEGY_NAMES[strategy] || strategy, code: stock.code, fullCode: stock.fullCode, name: stock.name, entryDate, entryPrice: stock.price, createdAt: new Date().toISOString() });
    added += 1;
  }
  if (added) await writeRecords(records.slice(-2000));
  return added;
}

export async function settleStrategyTracker(today: string): Promise<number> {
  const records = await readRecords();
  let changed = 0;
  const klineCache = new Map<string, Awaited<ReturnType<typeof getRealKLine>>>();
  for (const record of records) {
    if ((record.t1Return !== undefined && record.t3Return !== undefined) || record.entryDate >= today) continue;
    try {
      let rows = klineCache.get(record.fullCode);
      if (!rows) {
        rows = await getRealKLine(record.fullCode, 'day', 120);
        klineCache.set(record.fullCode, rows);
      }
      const entryIndex = rows.findIndex((row) => row.date.slice(0, 10) === record.entryDate);
      if (entryIndex < 0) continue;
      const t1 = rows[entryIndex + 1];
      const t3 = rows[entryIndex + 3];
      if (record.t1Return === undefined && t1 && t1.date.slice(0, 10) <= today && t1.close > 0) {
        record.t1Date = t1.date.slice(0, 10); record.t1Close = t1.close; record.t1Return = (t1.close / record.entryPrice - 1) * 100; changed += 1;
      }
      if (record.t3Return === undefined && t3 && t3.date.slice(0, 10) <= today && t3.close > 0) {
        record.t3Date = t3.date.slice(0, 10); record.t3Close = t3.close; record.t3Return = (t3.close / record.entryPrice - 1) * 100; changed += 1;
      }
      delete record.lastError;
    } catch (error) {
      record.lastError = error instanceof Error ? error.message : '真实 K 线结算失败';
    }
  }
  if (changed || records.some((record) => record.lastError)) await writeRecords(records);
  return changed;
}
