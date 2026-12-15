import { FIRST_YIN_FILTER } from '@/lib/quant-strategies';

export type QuantScanMode = 'strict' | 'gentle';
export type QuantPriceBand = 'all' | 'under15' | 'small';

export interface QualityDailyRow {
  close: number;
  high: number;
  low: number;
}

export interface QualitySnapshot {
  price: number;
  high: number;
  low: number;
  vwap: number;
  aboveVwap: boolean;
  changePercent: number;
  volumeRatio: number;
  turnoverRate?: number;
}

export interface QualityAssessment {
  score: number;
  labels: string[];
  twentyDayChange: number;
  upperShadowRatio: number;
  ma5: number;
  ma10: number;
  ma20: number;
  passed: boolean;
  failures: string[];
}

const average = (values: number[]) => values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function assessQuantQuality(rows: QualityDailyRow[], stock: QualitySnapshot, maxTwentyDayChange = 20, strategy?: string): QualityAssessment {
  if (rows.length < 21) throw new Error('质量滤网至少需要 21 根真实日 K');
  const closes = rows.map((row) => row.close);
  const ma5 = average(closes.slice(-5));
  const ma10 = average(closes.slice(-10));
  const ma20 = average(closes.slice(-20));
  const previousMa5 = average(closes.slice(-6, -1));
  const baseClose = closes[closes.length - 21];
  const twentyDayChange = baseClose > 0 ? (stock.price / baseClose - 1) * 100 : Infinity;
  const upperShadowRatio = Math.max(0, stock.high - stock.price) / Math.max(stock.high - stock.low, 0.01);
  const aboveMa20 = stock.price > ma20;
  const trendOk = ma5 >= ma10 || ma5 > previousMa5;
  const shapeOk = upperShadowRatio <= 0.35;
  const lowPosition = twentyDayChange >= -5 && twentyDayChange <= 12;
  const failures: string[] = [];
  if (twentyDayChange >= maxTwentyDayChange) failures.push(`20日涨幅 ${twentyDayChange.toFixed(1)}% 达到高位限制`);
  if (!shapeOk) failures.push(`上影线占比 ${(upperShadowRatio * 100).toFixed(0)}% 超过 35%`);
  if (!stock.aboveVwap || stock.vwap <= 0) failures.push('现价未站稳 VWAP');
  if (!aboveMa20) failures.push('现价低于 MA20');
  if (!trendOk) failures.push('MA5 弱于 MA10 且未拐头');

  const labels: string[] = [];
  let score = 25;
  score += clamp((1 - Math.min(upperShadowRatio, 1)) * 15, 0, 15);
  if (shapeOk) labels.push('收盘形态稳');
  if (stock.aboveVwap && stock.vwap > 0) { score += 10; labels.push('站稳VWAP'); }
  if (aboveMa20) { score += 10; labels.push('站稳MA20'); }
  if (trendOk) { score += 5; labels.push('短期均线走强'); }
  if (lowPosition) { score += 10; labels.push('低位启动'); }
  else if (twentyDayChange < maxTwentyDayChange) score += 5;
  if (stock.changePercent > 0 && stock.volumeRatio >= 1 && stock.volumeRatio <= 4 && stock.aboveVwap) {
    score += 15;
    labels.push('量价匹配');
  } else if (stock.volumeRatio > 0 && stock.volumeRatio <= 6) score += 6;
  // 首阴低吸专属加分：只影响 first_yin，其他策略评分公式不变。
  if (strategy === 'first_yin') {
    const turnover = stock.turnoverRate;
    const comfortableShrink = typeof turnover === 'number'
      && Number.isFinite(turnover)
      && turnover >= FIRST_YIN_FILTER.qualityTurnoverMin
      && turnover <= FIRST_YIN_FILTER.qualityTurnoverMax;
    const controlledPullback = stock.changePercent >= FIRST_YIN_FILTER.qualityChangeMin
      && stock.changePercent <= FIRST_YIN_FILTER.qualityChangeMax;
    if (comfortableShrink && controlledPullback) {
      score += 25;
      labels.push('首阴缩量加分');
    }
  }
  return { score: Math.round(clamp(score, 0, 100)), labels, twentyDayChange, upperShadowRatio, ma5, ma10, ma20, passed: failures.length === 0, failures };
}

export function applyResonanceScore<T extends { industry?: string; qualityScore?: number; qualityLabels?: string[] }>(items: T[]): T[] {
  const counts = new Map<string, number>();
  items.forEach((item) => { if (item.industry) counts.set(item.industry, (counts.get(item.industry) || 0) + 1); });
  return items.map((item) => {
    const resonant = Boolean(item.industry && (counts.get(item.industry) || 0) >= 2);
    return {
      ...item,
      qualityScore: Math.round(clamp((item.qualityScore || 0) + (resonant ? 8 : 0), 0, 100)),
      qualityLabels: resonant ? [...(item.qualityLabels || []), '板块共振'] : item.qualityLabels || [],
      sectorResonance: resonant,
    };
  });
}

export function matchesPriceBand(price: number, band: QuantPriceBand): boolean {
  if (band === 'under15') return price <= 15;
  if (band === 'small') return price >= 3 && price <= 8;
  return true;
}
