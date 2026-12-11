import { fetchExternalJson, shanghaiDateKey, toEastmoneySecId } from '@/lib/a-share';
import { getRealKLine, getRealQuote, type RealKLinePoint, type RealQuoteData } from '@/lib/real-stock-api';
import { calculateBreakEvenPrice, calculateFees, type FeePreset } from '@/lib/sim-trading-core';

export type SupportStatusKey =
  | 'noNearbyAnchor'
  | 'highTwentyDayGain'
  | 'highPreviousTurnover';

export interface SupportAnchor {
  key: 'ma5' | 'ma10' | 'yesterdayLow' | 'yesterdayOpen' | 'boxLow10';
  label: string;
  price: number;
  distancePercent: number;
}

export interface SupportCostView {
  costPrice: number;
  breakEvenPrice: number;
  netProfitPerHundred: number;
  netProfitPercent: number;
  referenceFloorDistancePercent: number;
  referenceFloorAboveCost: boolean;
}

export interface SupportReport {
  code: string;
  fullCode: string;
  name: string;
  refPrice: number;
  priceSource: 'user' | 'quote';
  quotePrice: number;
  changePercent: number;
  turnoverRate: number;
  vwap: number;
  ma5: number;
  ma10: number;
  ma20: number;
  yesterdayLow: number;
  yesterdayOpen: number;
  boxLow10: number;
  twentyDayChange: number;
  previousTurnoverRate: number | null;
  previousTurnoverError?: string;
  anchors: SupportAnchor[];
  coreAnchor: SupportAnchor | null;
  referenceFloor: number | null;
  referenceFloorDistancePercent: number | null;
  maReferenceRange: {
    lower: number;
    upper: number;
    vwapInRange: boolean;
    ma5InRange: boolean;
  };
  cost: SupportCostView | null;
  statuses: Array<{ key: SupportStatusKey; label: string; detail: string }>;
  warnings: string[];
  updatedAt: string;
}

export interface SupportReportInput {
  code: string;
  userCost?: number;
  refPrice?: number;
  feePreset?: FeePreset;
}

interface EastmoneyKlineResponse {
  data?: {
    klines?: string[];
  };
}

function average(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}

function round(value: number, digits = 3): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function getPreviousTurnoverRate(code: string): Promise<{ value: number | null; error?: string }> {
  try {
    const secid = toEastmoneySecId(code);
    const url = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&fields1=f1,f2,f3,f4,f5,f6&fields2=f51,f61&klt=101&fqt=1&end=20500101&lmt=4`;
    const json = await fetchExternalJson<EastmoneyKlineResponse>(url, { label: '东方财富真实换手率', timeoutMs: 7000, retries: 1 });
    const rows = (json.data?.klines || []).map((row) => row.split(',')).filter((row) => row.length >= 2);
    if (!rows.length) return { value: null, error: '东方财富未返回历史换手率' };
    const today = shanghaiDateKey();
    const historical = rows.filter((row) => row[0] < today);
    const target = historical[historical.length - 1] || rows[rows.length - 1];
    const value = Number(target?.[1]);
    if (!Number.isFinite(value) || value < 0) return { value: null, error: '东方财富历史换手率格式异常' };
    return { value };
  } catch (error) {
    return { value: null, error: `历史换手率获取失败：${errorMessage(error)}` };
  }
}

function historicalRows(rows: RealKLinePoint[]): RealKLinePoint[] {
  const today = shanghaiDateKey();
  const valid = rows.filter((row) => Number.isFinite(row.close) && row.close > 0 && row.date.slice(0, 10) < today);
  return valid.length ? valid : rows.filter((row) => Number.isFinite(row.close) && row.close > 0);
}

function buildAnchor(key: SupportAnchor['key'], label: string, price: number, refPrice: number): SupportAnchor | null {
  if (!Number.isFinite(price) || price <= 0 || price >= refPrice) return null;
  return { key, label, price: round(price), distancePercent: round((price / refPrice - 1) * 100, 2) };
}

function buildCost(costPrice: number, refPrice: number, referenceFloor: number | null, preset: FeePreset): SupportCostView {
  const quantity = 100;
  const breakEvenPrice = calculateBreakEvenPrice(costPrice, preset);
  const sellFees = calculateFees(refPrice * quantity, 'SELL', preset).total;
  const netProfitPerHundred = refPrice * quantity - sellFees - costPrice * quantity;
  return {
    costPrice: round(costPrice),
    breakEvenPrice: round(breakEvenPrice),
    netProfitPerHundred: round(netProfitPerHundred, 2),
    netProfitPercent: round(netProfitPerHundred / (costPrice * quantity) * 100, 2),
    referenceFloorDistancePercent: referenceFloor === null ? 0 : round((referenceFloor / costPrice - 1) * 100, 2),
    referenceFloorAboveCost: referenceFloor !== null && referenceFloor > costPrice,
  };
}

export async function calculateSupportReport(input: SupportReportInput): Promise<SupportReport> {
  const code = input.code.trim().toUpperCase();
  if (!code) throw new Error('请输入股票代码');
  if (input.userCost !== undefined && (!Number.isFinite(input.userCost) || input.userCost <= 0)) throw new Error('持仓成本价必须大于 0');
  if (input.refPrice !== undefined && (!Number.isFinite(input.refPrice) || input.refPrice <= 0)) throw new Error('参考价必须大于 0');

  const [quote, rows, previousTurnover] = await Promise.all([
    getRealQuote(code),
    getRealKLine(code, 'day', 45),
    getPreviousTurnoverRate(code),
  ]);
  if (!quote.price || quote.price <= 0) throw new Error('实时行情未返回有效现价');
  const refPrice = input.refPrice ?? quote.price;
  const history = historicalRows(rows);
  if (history.length < 10) throw new Error(`真实日 K 数据不足，至少需要 10 个交易日，当前 ${history.length} 个`);

  const recent = history.slice(-30);
  const ma5 = average(recent.slice(-5).map((row) => row.close));
  const ma10 = average(recent.slice(-10).map((row) => row.close));
  const ma20 = average(recent.slice(-20).map((row) => row.close));
  const yesterday = recent[recent.length - 1];
  const box = recent.slice(-10);
  const boxLow10 = Math.min(...box.map((row) => row.low));
  const twentyBase = recent.length >= 20 ? recent[recent.length - 20].close : recent[0].close;
  const twentyDayChange = (refPrice / twentyBase - 1) * 100;
  const vwap = quote.volume > 0 ? quote.amount / quote.volume : 0;

  const candidates = [
    buildAnchor('ma5', 'MA5', ma5, refPrice),
    buildAnchor('ma10', 'MA10', ma10, refPrice),
    buildAnchor('yesterdayLow', '昨日最低价', yesterday.low, refPrice),
    buildAnchor('yesterdayOpen', '昨日开盘价', yesterday.open, refPrice),
    buildAnchor('boxLow10', '近 10 日箱体低点', boxLow10, refPrice),
  ].filter((item): item is SupportAnchor => Boolean(item));

  const nearbyFivePercent = candidates.filter((item) => item.distancePercent >= -5);
  const inCoreRange = candidates.filter((item) => item.distancePercent >= -5 && item.distancePercent <= -1.5);
  const coreAnchor = inCoreRange.sort((a, b) => b.price - a.price)[0] || null;
  const referenceFloor = coreAnchor ? coreAnchor.price * 0.997 : null;
  const referenceFloorDistancePercent = referenceFloor === null ? null : (referenceFloor / refPrice - 1) * 100;

  const statuses: SupportReport['statuses'] = [];
  if (nearbyFivePercent.length === 0) {
    statuses.push({ key: 'noNearbyAnchor', label: '下方 5% 内无近距技术锚点', detail: '主要均线、昨日低点与 10 日箱体低点均不在现价下方 5% 内，短线缺少近距技术参照' });
  }
  if (twentyDayChange > 20) {
    statuses.push({ key: 'highTwentyDayGain', label: '近 20 日涨幅偏大', detail: `按真实收盘价计算，近 20 个交易日累计涨幅 ${twentyDayChange.toFixed(2)}%，已超过 20%` });
  }
  if (previousTurnover.value !== null && previousTurnover.value > 15) {
    statuses.push({ key: 'highPreviousTurnover', label: '前一日高换手波动', detail: `前一交易日真实换手率 ${previousTurnover.value.toFixed(2)}%，超过 15%` });
  }

  const warnings: string[] = [];
  if (previousTurnover.error) warnings.push(previousTurnover.error);
  if (!vwap) warnings.push('当前成交量为 0，分时均价暂无法计算');

  return {
    code: quote.code || code.replace(/^(SH|SZ)/, ''),
    fullCode: `${quote.market}${quote.code}`,
    name: quote.name,
    refPrice: round(refPrice),
    priceSource: input.refPrice !== undefined ? 'user' : 'quote',
    quotePrice: round(quote.price),
    changePercent: round(quote.changePercent, 2),
    turnoverRate: round(quote.turnoverRate, 2),
    vwap: round(vwap),
    ma5: round(ma5),
    ma10: round(ma10),
    ma20: round(ma20),
    yesterdayLow: round(yesterday.low),
    yesterdayOpen: round(yesterday.open),
    boxLow10: round(boxLow10),
    twentyDayChange: round(twentyDayChange, 2),
    previousTurnoverRate: previousTurnover.value === null ? null : round(previousTurnover.value, 2),
    previousTurnoverError: previousTurnover.error,
    anchors: candidates,
    coreAnchor,
    referenceFloor: referenceFloor === null ? null : round(referenceFloor),
    referenceFloorDistancePercent: referenceFloorDistancePercent === null ? null : round(referenceFloorDistancePercent, 2),
    maReferenceRange: {
      lower: round(refPrice * 0.985),
      upper: round(refPrice * 0.995),
      vwapInRange: vwap >= refPrice * 0.985 && vwap <= refPrice * 0.995,
      ma5InRange: ma5 >= refPrice * 0.985 && ma5 <= refPrice * 0.995,
    },
    cost: input.userCost !== undefined ? buildCost(input.userCost, refPrice, referenceFloor, input.feePreset || 'low') : null,
    statuses,
    warnings,
    updatedAt: new Date().toISOString(),
  };
}

export function getSupportQuoteForView(quote: RealQuoteData): Pick<RealQuoteData, 'code' | 'name' | 'price'> {
  return { code: quote.code, name: quote.name, price: quote.price };
}
