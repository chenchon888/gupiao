import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { countAShareTradingDays, shanghaiDateKey } from '@/lib/a-share';
import {
  calculateFees,
  nextShanghaiTradingDay,
  type FeeBreakdown,
  type FeePreset,
} from '@/lib/sim-trading-core';

export type HoldingCostMode = 'account' | 'trade';
export type HoldingStatus = 'green' | 'yellow' | 'red';

export interface HoldingRecord {
  id: string;
  code: string;
  fullCode: string;
  name: string;
  costMode: HoldingCostMode;
  costPrice: number;
  quantity: number;
  buyDate: string;
  feePreset: FeePreset;
  lowerPrice?: number;
  lowerPercent: number;
  highProfitTrigger: number;
  highDrawdownPercent: number;
  turnoverLimit: number;
  volumeMultiple: number;
  churnDrawdownPercent: number;
  staleTradingDays: number;
  staleProfitPercent: number;
  highestPrice?: number;
  highestAt?: string;
  createdAt: string;
  updatedAt: string;
  lastStatus?: HoldingStatus;
  lastReasons?: string[];
  lastPrice?: number;
  lastChangePercent?: number;
  lastVwap?: number;
  lastMa5?: number;
  lastMa10?: number;
  lastBreakEvenPrice?: number;
  lastLowerPrice?: number;
  lastMarketValue?: number;
  lastNetProfit?: number;
  lastNetProfitPercent?: number;
  lastHoldingDays?: number;
  lastT1Available?: boolean;
  lastEvaluatedAt?: string;
  lastError?: string;
  riskCheckedAt?: string;
  riskTags?: string[];
  riskTitles?: string[];
}

export interface HoldingsLedger {
  version: 1;
  records: HoldingRecord[];
  alertCooldowns: Record<string, number>;
}

export interface HoldingInput {
  code?: string;
  fullCode?: string;
  name?: string;
  costMode?: HoldingCostMode;
  costPrice: number;
  quantity: number;
  buyDate?: string;
  feePreset?: FeePreset;
  lowerPrice?: number | null;
  lowerPercent?: number;
  highProfitTrigger?: number;
  highDrawdownPercent?: number;
  turnoverLimit?: number;
  volumeMultiple?: number;
  churnDrawdownPercent?: number;
  staleTradingDays?: number;
  staleProfitPercent?: number;
  currentPrice?: number;
}

export interface HoldingEconomics {
  quantity: number;
  buyGross: number;
  buyFees: FeeBreakdown;
  sellGross: number;
  sellFees: FeeBreakdown;
  totalCost: number;
  netProceeds: number;
  breakEvenPrice: number;
  marketValue: number;
  netProfit: number;
  netProfitPercent: number;
  grossProfit: number;
  grossProfitPercent: number;
  lowerPrice: number;
}

export interface HoldingsSummary {
  count: number;
  totalMarketValue: number;
  totalNetProfit: number;
  totalNetProfitPercent: number;
  green: number;
  yellow: number;
  red: number;
  unpriced: number;
}

const LEDGER_FILE = path.join(process.cwd(), '.holdings-ledger.json');
let writeQueue: Promise<void> = Promise.resolve();

function finite(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
}

function normalizeDate(value: unknown): string {
  const text = String(value || '');
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : shanghaiDateKey();
}

function normalizeFullCode(value: { code?: unknown; fullCode?: unknown }): { code: string; fullCode: string } {
  const rawFull = String(value.fullCode || '').trim().toUpperCase();
  const rawCode = String(value.code || rawFull.replace(/^(SH|SZ)/, '')).trim();
  const code = rawCode.replace(/^(SH|SZ)/, '');
  if (!/^\d{6}$/.test(code)) throw new Error('股票代码必须为 6 位数字，可带 SH/SZ 前缀');
  const prefix = rawFull.startsWith('SZ') || rawFull.startsWith('SH')
    ? rawFull.slice(0, 2)
    : code.startsWith('6') ? 'SH' : 'SZ';
  return { code, fullCode: `${prefix}${code}` };
}

function normalizeRecord(input: Record<string, unknown>): HoldingRecord {
  const codes = normalizeFullCode(input);
  const costMode: HoldingCostMode = input.costMode === 'trade' ? 'trade' : 'account';
  const feePreset: FeePreset = input.feePreset === 'standard' || input.feePreset === 'etf' ? input.feePreset : 'low';
  const lowerPrice = finite(input.lowerPrice);
  const normalized: HoldingRecord = {
    id: String(input.id || randomUUID()),
    code: codes.code,
    fullCode: codes.fullCode,
    name: String(input.name || codes.code),
    costMode,
    costPrice: Math.max(0.001, finite(input.costPrice)),
    quantity: Math.max(1, Math.floor(finite(input.quantity, 100))),
    buyDate: normalizeDate(input.buyDate),
    feePreset,
    lowerPrice: lowerPrice > 0 ? lowerPrice : undefined,
    lowerPercent: clamp(input.lowerPercent, -50, -0.1, -4.5),
    highProfitTrigger: clamp(input.highProfitTrigger, 1, 100, 8),
    highDrawdownPercent: clamp(input.highDrawdownPercent, 0.5, 30, 2.5),
    turnoverLimit: clamp(input.turnoverLimit, 1, 100, 15),
    volumeMultiple: clamp(input.volumeMultiple, 1, 20, 2.5),
    churnDrawdownPercent: clamp(input.churnDrawdownPercent, 0.5, 30, 2.5),
    staleTradingDays: Math.floor(clamp(input.staleTradingDays, 1, 250, 4)),
    staleProfitPercent: clamp(input.staleProfitPercent, -100, 100, 1),
    highestPrice: finite(input.highestPrice) > 0 ? finite(input.highestPrice) : undefined,
    highestAt: input.highestAt ? String(input.highestAt) : undefined,
    createdAt: String(input.createdAt || new Date().toISOString()),
    updatedAt: String(input.updatedAt || new Date().toISOString()),
    lastStatus: input.lastStatus === 'green' || input.lastStatus === 'yellow' || input.lastStatus === 'red' ? input.lastStatus : undefined,
    lastReasons: Array.isArray(input.lastReasons) ? input.lastReasons.filter((reason): reason is string => typeof reason === 'string').slice(0, 12) : [],
    lastPrice: finite(input.lastPrice) > 0 ? finite(input.lastPrice) : undefined,
    lastChangePercent: Number.isFinite(Number(input.lastChangePercent)) ? Number(input.lastChangePercent) : undefined,
    lastVwap: finite(input.lastVwap) > 0 ? finite(input.lastVwap) : undefined,
    lastMa5: finite(input.lastMa5) > 0 ? finite(input.lastMa5) : undefined,
    lastMa10: finite(input.lastMa10) > 0 ? finite(input.lastMa10) : undefined,
    lastBreakEvenPrice: finite(input.lastBreakEvenPrice) > 0 ? finite(input.lastBreakEvenPrice) : undefined,
    lastLowerPrice: finite(input.lastLowerPrice) > 0 ? finite(input.lastLowerPrice) : undefined,
    lastMarketValue: finite(input.lastMarketValue) >= 0 ? finite(input.lastMarketValue) : undefined,
    lastNetProfit: Number.isFinite(Number(input.lastNetProfit)) ? Number(input.lastNetProfit) : undefined,
    lastNetProfitPercent: Number.isFinite(Number(input.lastNetProfitPercent)) ? Number(input.lastNetProfitPercent) : undefined,
    lastHoldingDays: Number.isFinite(Number(input.lastHoldingDays)) ? Number(input.lastHoldingDays) : undefined,
    lastT1Available: typeof input.lastT1Available === 'boolean' ? input.lastT1Available : undefined,
    lastEvaluatedAt: input.lastEvaluatedAt ? String(input.lastEvaluatedAt) : undefined,
    lastError: input.lastError ? String(input.lastError) : undefined,
    riskCheckedAt: input.riskCheckedAt ? String(input.riskCheckedAt) : undefined,
    riskTags: Array.isArray(input.riskTags) ? input.riskTags.filter((tag): tag is string => typeof tag === 'string').slice(0, 20) : [],
    riskTitles: Array.isArray(input.riskTitles) ? input.riskTitles.filter((title): title is string => typeof title === 'string').slice(0, 20) : [],
  };
  return normalized;
}

async function writeAtomic(value: HoldingsLedger): Promise<void> {
  const temporary = `${LEDGER_FILE}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fs.rename(temporary, LEDGER_FILE);
}

export async function readHoldingsLedger(): Promise<HoldingsLedger> {
  try {
    const parsed = JSON.parse(await fs.readFile(LEDGER_FILE, 'utf8')) as Partial<HoldingsLedger>;
    const records = Array.isArray(parsed.records)
      ? parsed.records.map((item) => normalizeRecord(item as unknown as Record<string, unknown>)).filter((item) => item.costPrice > 0)
      : [];
    return {
      version: 1,
      records,
      alertCooldowns: parsed.alertCooldowns && typeof parsed.alertCooldowns === 'object' ? parsed.alertCooldowns : {},
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { version: 1, records: [], alertCooldowns: {} };
    throw new Error(`持仓台账读取失败：${error instanceof Error ? error.message : '文件格式错误'}`);
  }
}

async function mutateLedger<T>(mutator: (ledger: HoldingsLedger) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const ledger = await readHoldingsLedger();
    const result = await mutator(ledger);
    await writeAtomic(ledger);
    return result;
  });
  writeQueue = run.then(() => undefined, () => undefined);
  return run;
}

export function calculateHoldingEconomics(record: HoldingRecord, currentPrice: number): HoldingEconomics {
  const quantity = Math.max(1, Math.floor(record.quantity));
  const price = Math.max(0.001, currentPrice);
  const buyGross = record.costPrice * quantity;
  const buyFees = record.costMode === 'trade' ? calculateFees(buyGross, 'BUY', record.feePreset) : { commission: 0, stampTax: 0, transferFee: 0, total: 0 };
  const totalCost = buyGross + buyFees.total;
  const sellGross = price * quantity;
  const sellFees = calculateFees(sellGross, 'SELL', record.feePreset);
  const netProceeds = sellGross - sellFees.total;
  const netProfit = netProceeds - totalCost;
  const grossProfit = sellGross - buyGross;
  let breakEvenPrice = record.costPrice;
  for (let index = 0; index < 10; index += 1) {
    const amount = breakEvenPrice * quantity;
    const fees = calculateFees(amount, 'SELL', record.feePreset).total;
    const next = (totalCost + fees) / quantity;
    if (Math.abs(next - breakEvenPrice) < 0.000001) break;
    breakEvenPrice = next;
  }
  const lowerPrice = record.lowerPrice && record.lowerPrice > 0
    ? record.lowerPrice
    : breakEvenPrice * (1 + record.lowerPercent / 100);
  return {
    quantity,
    buyGross,
    buyFees,
    sellGross,
    sellFees,
    totalCost,
    netProceeds,
    breakEvenPrice,
    marketValue: sellGross,
    netProfit,
    netProfitPercent: totalCost > 0 ? netProfit / totalCost * 100 : 0,
    grossProfit,
    grossProfitPercent: buyGross > 0 ? grossProfit / buyGross * 100 : 0,
    lowerPrice,
  };
}

export function getHoldingTradingDays(buyDate: string, today = shanghaiDateKey()): number {
  return countAShareTradingDays(buyDate, today);
}

export function isHoldingT1Available(buyDate: string, today = shanghaiDateKey()): boolean {
  return nextShanghaiTradingDay(buyDate) <= today;
}

export async function createHolding(input: HoldingInput): Promise<HoldingRecord> {
  if (!Number.isFinite(input.costPrice) || input.costPrice <= 0) throw new Error('成本价必须大于 0');
  if (!Number.isFinite(input.quantity) || input.quantity <= 0) throw new Error('持仓股数必须大于 0');
  const codes = normalizeFullCode(input);
  const now = new Date().toISOString();
  const record = normalizeRecord({
    ...input,
    ...codes,
    id: randomUUID(),
    name: input.name || codes.code,
    costMode: input.costMode,
    feePreset: input.feePreset,
    buyDate: input.buyDate || shanghaiDateKey(),
    createdAt: now,
    updatedAt: now,
    highestPrice: input.currentPrice && input.currentPrice > 0 ? input.currentPrice : undefined,
    highestAt: input.currentPrice && input.currentPrice > 0 ? now : undefined,
  });
  await mutateLedger((ledger) => {
    const duplicate = ledger.records.find((item) => item.fullCode === record.fullCode);
    if (duplicate) throw new Error(`${record.name}（${record.code}）已在持仓台账中，请直接校准成本与股数`);
    ledger.records.unshift(record);
  });
  return record;
}

export async function updateHolding(id: string, patch: Partial<HoldingInput>): Promise<HoldingRecord> {
  let updated: HoldingRecord | null = null;
  await mutateLedger((ledger) => {
    const index = ledger.records.findIndex((item) => item.id === id);
    if (index < 0) throw new Error('持仓记录不存在');
    const current = ledger.records[index];
    const merged = normalizeRecord({
      ...current,
      ...patch,
      code: patch.code || current.code,
      fullCode: patch.fullCode || current.fullCode,
      id: current.id,
      name: patch.name || current.name,
      createdAt: current.createdAt,
      updatedAt: new Date().toISOString(),
    });
    if (patch.costPrice !== undefined && (!Number.isFinite(patch.costPrice) || patch.costPrice <= 0)) throw new Error('成本价必须大于 0');
    if (patch.quantity !== undefined && (!Number.isFinite(patch.quantity) || patch.quantity <= 0)) throw new Error('持仓股数必须大于 0');
    ledger.records[index] = merged;
    updated = merged;
  });
  if (!updated) throw new Error('持仓记录更新失败');
  return updated;
}

export async function deleteHolding(id: string): Promise<void> {
  await mutateLedger((ledger) => {
    if (id === 'all') {
      ledger.records = [];
      ledger.alertCooldowns = {};
      return;
    }
    const next = ledger.records.filter((item) => item.id !== id);
    if (next.length === ledger.records.length) throw new Error('持仓记录不存在');
    ledger.records = next;
  });
}

export async function replaceHoldingRecords(records: HoldingRecord[], alertCooldowns?: Record<string, number>): Promise<void> {
  await mutateLedger((ledger) => {
    ledger.records = records;
    if (alertCooldowns) ledger.alertCooldowns = alertCooldowns;
  });
}

export async function withHoldingsLedger<T>(mutator: (ledger: HoldingsLedger) => T | Promise<T>): Promise<T> {
  return mutateLedger(mutator);
}

export function buildHoldingsSummary(records: HoldingRecord[]): HoldingsSummary {
  const priced = records.filter((item) => typeof item.lastMarketValue === 'number' && item.lastMarketValue > 0);
  const totalMarketValue = priced.reduce((sum, item) => sum + (item.lastMarketValue || 0), 0);
  const totalNetProfit = priced.reduce((sum, item) => sum + (item.lastNetProfit || 0), 0);
  const totalCost = priced.reduce((sum, item) => {
    if (item.costPrice <= 0 || item.quantity <= 0) return sum;
    const economics = calculateHoldingEconomics(item, item.lastPrice || item.costPrice);
    return sum + economics.totalCost;
  }, 0);
  return {
    count: records.length,
    totalMarketValue,
    totalNetProfit,
    totalNetProfitPercent: totalCost > 0 ? totalNetProfit / totalCost * 100 : 0,
    green: records.filter((item) => item.lastStatus === 'green').length,
    yellow: records.filter((item) => item.lastStatus === 'yellow').length,
    red: records.filter((item) => item.lastStatus === 'red').length,
    unpriced: records.length - priced.length,
  };
}

export { LEDGER_FILE };
