import { countAShareTradingDays, isAShareTradingDay, shanghaiDateKey } from '@/lib/a-share';

export type FeePreset = 'low' | 'standard' | 'etf';
export type TradeType = 'BUY' | 'SELL';

export interface FeeConfig {
  commissionRate: number;
  minCommission: number;
  stampTaxRate: number;
  transferFeeRate: number;
}

export interface FeeBreakdown {
  commission: number;
  stampTax: number;
  transferFee: number;
  total: number;
}

export interface SimPosition {
  code: string;
  fullCode: string;
  name: string;
  quantity: number;
  availableQuantity: number;
  costPrice: number;
  currentPrice: number;
  marketValue: number;
  profitLoss: number;
  profitLossPercent: number;
  stopLoss: number;
  trailingProfit: number;
  highestPrice: number;
  buyReason: string;
  firstBuyDate: string;
  lastBuyDate: string;
  partialSold: boolean;
  breakEvenProtected: boolean;
  ma5BreakEnabled: boolean;
  halfProfitNotified: boolean;
  lastMa5AlertDate?: string;
  lastStaleAlertDate?: string;
  ma5?: number;
}

export interface SimTrade {
  id: string;
  code: string;
  name: string;
  type: TradeType;
  price: number;
  quantity: number;
  amount: number;
  fees: FeeBreakdown;
  netAmount: number;
  timestamp: number;
  timeStr: string;
  reason?: string;
  realizedProfit?: number;
}

export interface SimAccount {
  initialCapital: number;
  cash: number;
  frozenCash: number;
  totalAssets: number;
  positions: SimPosition[];
  trades: SimTrade[];
  realizedProfit: number;
  feePreset: FeePreset;
  dingtalkEnabled: boolean;
  halfProfitPercent: number;
  staleTradingDays: number;
  staleProfitPercent: number;
  version: 5;
  revision: number;
  updatedAt: string;
}

export const FEE_PRESETS: Record<FeePreset, FeeConfig> = {
  low: { commissionRate: 0.0000854, minCommission: 1, stampTaxRate: 0.0005, transferFeeRate: 0.00001 },
  standard: { commissionRate: 0.00025, minCommission: 5, stampTaxRate: 0.0005, transferFeeRate: 0.00001 },
  etf: { commissionRate: 0.00006, minCommission: 0.2, stampTaxRate: 0, transferFeeRate: 0 },
};

export function createDefaultAccount(): SimAccount {
  return {
    initialCapital: 1_000_000, cash: 1_000_000, frozenCash: 0, totalAssets: 1_000_000,
    positions: [], trades: [], realizedProfit: 0, feePreset: 'low', dingtalkEnabled: false,
    halfProfitPercent: 3, staleTradingDays: 5, staleProfitPercent: 1,
    version: 5, revision: 0, updatedAt: new Date().toISOString(),
  };
}

export function calculateFees(amount: number, type: TradeType, preset: FeePreset): FeeBreakdown {
  const config = FEE_PRESETS[preset] || FEE_PRESETS.low;
  const commission = Math.max(config.minCommission, amount * config.commissionRate);
  const stampTax = type === 'SELL' ? amount * config.stampTaxRate : 0;
  const transferFee = amount * config.transferFeeRate;
  return { commission, stampTax, transferFee, total: commission + stampTax + transferFee };
}

export function calculateBreakEvenPrice(costPrice: number, preset: FeePreset): number {
  let price = costPrice;
  for (let index = 0; index < 8; index += 1) {
    const sellFees = calculateFees(price * 100, 'SELL', preset).total;
    const next = costPrice + sellFees / 100;
    if (Math.abs(next - price) < 0.000001) break;
    price = next;
  }
  return price;
}

export function shanghaiDate(date = new Date()): string {
  return shanghaiDateKey(date);
}

export function nextShanghaiTradingDay(dateString: string): string {
  const date = new Date(`${dateString}T12:00:00+08:00`);
  if (Number.isNaN(date.getTime())) return shanghaiDate();
  do { date.setUTCDate(date.getUTCDate() + 1); } while (!isAShareTradingDay(date));
  return shanghaiDate(date);
}

function finite(value: unknown, fallback = 0): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function normalizeAccount(input: unknown): SimAccount {
  if (!input || typeof input !== 'object') throw new Error('备份内容不是有效的模拟账户');
  const value = input as Partial<SimAccount>;
  if (!Array.isArray(value.positions) || !Array.isArray(value.trades)) throw new Error('备份缺少持仓或成交记录');
  const feePreset: FeePreset = value.feePreset === 'standard' || value.feePreset === 'etf' ? value.feePreset : 'low';
  const serverFormat = Number(value.version) >= 4;
  const positions = value.positions.map((item): SimPosition => {
    const legacy = item as SimPosition & { shares?: number; availableShares?: number; avgCost?: number; stockCode?: string; stockName?: string; buyDate?: string };
    const quantity = Math.max(0, Math.floor(finite(item.quantity, finite(legacy.shares))));
    const currentPrice = finite(item.currentPrice, finite(item.costPrice, finite(legacy.avgCost)));
    const fullCode = String(item.fullCode || legacy.stockCode || item.code || '');
    return {
      code: String(item.code || fullCode.replace(/^(sh|sz)/i, '')), fullCode, name: String(item.name || legacy.stockName || item.code || ''),
      quantity, availableQuantity: Math.max(0, Math.floor(finite(item.availableQuantity, finite(legacy.availableShares, quantity)))),
      costPrice: finite(item.costPrice, finite(legacy.avgCost)), currentPrice, marketValue: quantity * currentPrice,
      profitLoss: (currentPrice - finite(item.costPrice)) * quantity,
      profitLossPercent: finite(item.costPrice) > 0 ? (currentPrice / finite(item.costPrice) - 1) * 100 : 0,
      stopLoss: serverFormat ? finite(item.stopLoss) : currentPrice * (1 + finite(item.stopLoss, -5) / 100),
      trailingProfit: serverFormat ? finite(item.trailingProfit) : currentPrice * (1 + finite(item.trailingProfit, 8) / 100),
      highestPrice: finite(item.highestPrice, currentPrice),
      buyReason: String(item.buyReason || ''),
      firstBuyDate: String(item.firstBuyDate || item.lastBuyDate || legacy.buyDate || shanghaiDate()),
      lastBuyDate: String(item.lastBuyDate || legacy.buyDate || shanghaiDate()),
      partialSold: Boolean(item.partialSold), breakEvenProtected: Boolean(item.breakEvenProtected),
      ma5BreakEnabled: Boolean(item.ma5BreakEnabled), halfProfitNotified: Boolean(item.halfProfitNotified),
      lastMa5AlertDate: item.lastMa5AlertDate ? String(item.lastMa5AlertDate) : undefined,
      lastStaleAlertDate: item.lastStaleAlertDate ? String(item.lastStaleAlertDate) : undefined,
      ma5: finite(item.ma5) > 0 ? finite(item.ma5) : undefined,
    };
  }).filter((item) => item.code && item.quantity > 0);
  const trades = value.trades.map((item, index): SimTrade => {
    const legacy = item as SimTrade & { type: string; stockCode?: string; stockName?: string; shares?: number; fees: FeeBreakdown & { stampDuty?: number } };
    const type: TradeType = String(item.type).toUpperCase() === 'SELL' ? 'SELL' : 'BUY';
    const price = finite(item.price), quantity = Math.max(0, Math.floor(finite(item.quantity, finite(legacy.shares))));
    const amount = finite(item.amount, price * quantity);
    const fees = item.fees ? { ...item.fees, stampTax: finite(item.fees.stampTax, finite(legacy.fees.stampDuty)) } : calculateFees(amount, type, feePreset);
    const timestamp = finite(item.timestamp, Date.now());
    return {
      id: String(item.id || `imported-${index}-${timestamp}`), code: String(item.code || legacy.stockCode || '').replace(/^(sh|sz)/i, ''), name: String(item.name || legacy.stockName || item.code || legacy.stockCode || ''),
      type, price, quantity, amount, fees,
      netAmount: finite(item.netAmount, type === 'BUY' ? -(amount + fees.total) : amount - fees.total),
      timestamp, timeStr: String(item.timeStr || new Date(timestamp).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })),
      reason: item.reason ? String(item.reason) : undefined,
      realizedProfit: Number.isFinite(Number(item.realizedProfit)) ? Number(item.realizedProfit) : undefined,
    };
  });
  const initialCapital = Math.max(1, finite(value.initialCapital, finite((value as SimAccount & { initialCash?: number }).initialCash, 1_000_000)));
  const cash = finite(value.cash, initialCapital);
  return {
    initialCapital, cash, frozenCash: 0, totalAssets: cash + positions.reduce((sum, item) => sum + item.marketValue, 0),
    positions, trades, realizedProfit: finite(value.realizedProfit), feePreset,
    dingtalkEnabled: Boolean(value.dingtalkEnabled),
    halfProfitPercent: Math.min(100, Math.max(0.1, finite(value.halfProfitPercent, 3))),
    staleTradingDays: Math.min(250, Math.max(1, Math.floor(finite(value.staleTradingDays, 5)))),
    staleProfitPercent: Math.min(100, Math.max(0, finite(value.staleProfitPercent, 1))), version: 5,
    revision: Math.max(0, Math.floor(finite(value.revision))), updatedAt: String(value.updatedAt || new Date().toISOString()),
  };
}

export function recalculateAccount(account: SimAccount): SimAccount {
  account.positions = account.positions.map((position) => {
    const today = shanghaiDate();
    const settled = nextShanghaiTradingDay(position.lastBuyDate) <= today;
    return {
      ...position, availableQuantity: settled ? position.quantity : Math.min(position.quantity, position.availableQuantity),
      marketValue: position.quantity * position.currentPrice,
      profitLoss: (position.currentPrice - position.costPrice) * position.quantity,
      profitLossPercent: position.costPrice > 0 ? (position.currentPrice / position.costPrice - 1) * 100 : 0,
    };
  });
  account.totalAssets = account.cash + account.positions.reduce((sum, position) => sum + position.marketValue, 0);
  account.updatedAt = new Date().toISOString();
  return account;
}

export function getTradingReview(account: SimAccount) {
  const closed = account.trades.filter((trade) => trade.type === 'SELL' && Number.isFinite(trade.realizedProfit));
  const wins = closed.filter((trade) => (trade.realizedProfit || 0) > 0);
  const losses = closed.filter((trade) => (trade.realizedProfit || 0) < 0);
  const grossProfit = wins.reduce((sum, trade) => sum + (trade.realizedProfit || 0), 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + (trade.realizedProfit || 0), 0));
  return {
    totalTrades: account.trades.length, closedTrades: closed.length,
    winRate: closed.length ? wins.length / closed.length * 100 : 0,
    profitLossRatio: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    totalFees: account.trades.reduce((sum, trade) => sum + trade.fees.total, 0),
  };
}
