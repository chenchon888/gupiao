import type { AlertItem, AlertType, MarketStatus, MinuteDataPoint, StockPoolItem } from '@/types/stock';
import type { RealQuoteData } from '@/lib/real-stock-api';
import { isAShareTradingDay } from '@/lib/a-share';

export interface MonitorSettings {
  volumeMultiple: number;
  requireAboveVwap: boolean;
  requireTwoMinutes: boolean;
  lowDeviation: number;
  highDeviation: number;
  dingtalkEnabled: boolean;
  turnConfirmation: boolean;
  waveMaDeviation: number;
  waveProfitTrigger: number;
  waveDrawback: number;
  waveTurnoverLimit: number;
  waveHighDrawback: number;
  heartbeatEnabled: boolean;
  auctionReportEnabled: boolean;
  tailReportEnabled: boolean;
  closeReportEnabled: boolean;
  tFailurePercent: number;
}

export const DEFAULT_MONITOR_SETTINGS: MonitorSettings = {
  volumeMultiple: 2.5,
  requireAboveVwap: true,
  requireTwoMinutes: false,
  lowDeviation: -1.8,
  highDeviation: 1.8,
  dingtalkEnabled: false,
  turnConfirmation: true,
  waveMaDeviation: 1,
  waveProfitTrigger: 8,
  waveDrawback: 3,
  waveTurnoverLimit: 15,
  waveHighDrawback: 2.5,
  heartbeatEnabled: true,
  auctionReportEnabled: true,
  tailReportEnabled: true,
  closeReportEnabled: true,
  tFailurePercent: 1,
};

function shanghaiParts(date: Date): { weekday: number; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const weekdays: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const hour = Number(values.hour) % 24;
  return { weekday: weekdays[values.weekday] ?? 0, minutes: hour * 60 + Number(values.minute) };
}

export function isTradingTime(date = new Date()): boolean {
  const { weekday, minutes } = shanghaiParts(date);
  if (weekday === 0 || weekday === 6 || !isAShareTradingDay(date)) return false;
  return (minutes >= 570 && minutes < 690) || (minutes >= 780 && minutes < 900);
}

export function isOpeningNoise(date = new Date()): boolean {
  const { minutes } = shanghaiParts(date);
  return minutes >= 570 && minutes < 575;
}

export function getMarketStatus(date = new Date()): MarketStatus {
  const { weekday, minutes } = shanghaiParts(date);
  if (weekday === 0 || weekday === 6 || !isAShareTradingDay(date)) return 'closed';
  if (minutes < 570) return 'pre_open';
  if (minutes < 690) return 'trading';
  if (minutes < 780) return 'mid_break';
  if (minutes < 900) return 'trading';
  return 'closed';
}

export function getMarketStatusLabel(status: MarketStatus): string {
  return { pre_open: '盘前休眠', trading: '交易中', mid_break: '午间休市', closed: '非交易时段休眠' }[status];
}

function minuteVolume(data: MinuteDataPoint[], index: number): number {
  if (index < 0) return 0;
  const previous = index > 0 ? data[index - 1].volume : 0;
  return Math.max(0, data[index].volume - previous);
}

function volumeMultipleAt(data: MinuteDataPoint[], index: number): number {
  if (index < 5) return 0;
  let total = 0;
  for (let cursor = index - 5; cursor < index; cursor += 1) total += minuteVolume(data, cursor);
  const baseline = total / 5;
  return baseline > 0 ? minuteVolume(data, index) / baseline : 0;
}

export function evaluateStockSignal(
  stock: Pick<StockPoolItem, 'fullCode' | 'code' | 'name'>,
  quote: RealQuoteData,
  data: MinuteDataPoint[],
  settings: MonitorSettings,
): AlertItem[] {
  if (data.length < 6 || !isTradingTime() || isOpeningNoise()) return [];
  const index = data.length - 1;
  const latest = data[index];
  const vwap = latest.avgPrice || (quote.amount > 0 && quote.volume > 0 ? quote.amount / quote.volume : 0);
  if (vwap <= 0 || latest.price <= 0) return [];
  const deviation = (latest.price - vwap) / vwap * 100;
  const multiple = volumeMultipleAt(data, index);
  const previousMultiple = volumeMultipleAt(data, index - 1);
  const volumeConfirmed = multiple >= settings.volumeMultiple && (!settings.requireTwoMinutes || previousMultiple >= settings.volumeMultiple);
  const aboveVwap = latest.price > vwap;
  const alerts: AlertItem[] = [];

  const create = (type: AlertType, typeLabel: string, targetRange: string): AlertItem => ({
    id: `${stock.fullCode}-${type}-${latest.time}`,
    fullCode: stock.fullCode, code: stock.code, name: stock.name, type, typeLabel,
    price: latest.price, changePercent: quote.changePercent, timestamp: Date.now(),
    timestampStr: new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date()),
    targetRange, vwap, deviation, volumeMultiple: multiple, aboveVwap,
  });

  if (volumeConfirmed && latest.price > data[index - 1].price && (!settings.requireAboveVwap || aboveVwap)) {
    alerts.push(create('volume_surge', '有效放量拉升', `${multiple.toFixed(2)} 倍量，现价${aboveVwap ? '高于' : '低于'} VWAP`));
  }
  const earlier = data.slice(0, Math.max(0, index - 1));
  const priorLow = earlier.length ? Math.min(...earlier.map((item) => item.price)) : latest.price;
  const priorHigh = earlier.length ? Math.max(...earlier.map((item) => item.price)) : latest.price;
  const lastTwo = data.slice(Math.max(0, index - 1));
  const lowTurnConfirmed = !settings.turnConfirmation || (
    lastTwo.length === 2 && lastTwo.every((item) => item.price > priorLow) && latest.price > data[index - 1].price
  );
  const highTurnConfirmed = !settings.turnConfirmation || (
    lastTwo.length === 2 && lastTwo.every((item) => item.price < priorHigh) && latest.price < data[index - 1].price
  );
  if (deviation <= settings.lowDeviation && lowTurnConfirmed) {
    alerts.push(create('vwap_low', '做T低吸参考', `偏离 VWAP ${deviation.toFixed(2)}%，连续两分钟未创新低且最新分钟回升`));
  }
  if (deviation >= settings.highDeviation && highTurnConfirmed) {
    alerts.push(create('vwap_high', '做T高抛参考', `偏离 VWAP +${deviation.toFixed(2)}%，冲高停滞且最新分钟回落`));
  }
  return alerts;
}

export function formatAmountShort(amount: number): string {
  if (amount >= 1e8) return `${(amount / 1e8).toFixed(2)}亿`;
  if (amount >= 1e4) return `${(amount / 1e4).toFixed(0)}万`;
  return amount.toFixed(0);
}
