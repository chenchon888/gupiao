import { fetchMainBoardSnapshots } from '@/lib/market-snapshot';
import { getRealMinuteData, getRealQuote } from '@/lib/real-stock-api';

export interface MarketSentiment {
  indexCode: string;
  indexName: string;
  indexPrice: number;
  indexChangePercent: number;
  indexVwap: number;
  aboveVwap: boolean;
  advanceCount: number;
  declineCount: number;
  flatCount: number;
  advanceRatio: number;
  level: 'red' | 'yellow' | 'green';
  message: string;
  updateTime: string;
}

let cache: { expires: number; value: MarketSentiment } | null = null;
let pending: Promise<MarketSentiment> | null = null;

export async function getMarketSentiment(): Promise<MarketSentiment> {
  if (cache && cache.expires > Date.now()) return cache.value;
  if (pending) return pending;
  pending = (async () => {
    const [quote, minutes, snapshots] = await Promise.all([getRealQuote('SH000001'), getRealMinuteData('SH000001'), fetchMainBoardSnapshots(false)]);
    // 指数点位不能用全市场成交额/成交量计算，那会得到成分股平均股价。
    // 使用腾讯真实分钟指数点位的累计均值作为分时强弱参考线。
    const indexVwap = minutes.length ? minutes.reduce((sum, item) => sum + item.price, 0) / minutes.length : 0;
    const advanceCount = snapshots.filter((item) => item.changePercent > 0).length;
    const declineCount = snapshots.filter((item) => item.changePercent < 0).length;
    const flatCount = snapshots.length - advanceCount - declineCount;
    const advanceRatio = snapshots.length ? advanceCount / snapshots.length * 100 : 0;
    const aboveVwap = indexVwap > 0 && quote.price >= indexVwap;
    const clearlyBelow = indexVwap > 0 && quote.price < indexVwap * 0.995;
    const level = advanceRatio < 35 || clearlyBelow ? 'red' : advanceRatio < 50 || !aboveVwap ? 'yellow' : 'green';
    const message = level === 'red' ? '市场偏弱、控制仓位' : level === 'yellow' ? '市场分歧、等待确认' : '市场偏强、情绪稳定';
    const value: MarketSentiment = { indexCode: 'SH000001', indexName: '上证指数', indexPrice: quote.price, indexChangePercent: quote.changePercent, indexVwap, aboveVwap, advanceCount, declineCount, flatCount, advanceRatio, level, message, updateTime: quote.updateTime || new Date().toISOString() };
    cache = { value, expires: Date.now() + 30_000 };
    return value;
  })();
  try { return await pending; }
  finally { pending = null; }
}
