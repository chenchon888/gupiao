'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export type FeePreset = 'low' | 'standard';
export type DisciplineStatus = 'normal' | 'stop_loss' | 'trailing_stop';

export interface FeeConfig { commissionRate: number; minCommission: number; stampDutyRate: number; transferFeeRate: number }
export interface FeeBreakdown { commission: number; stampDuty: number; transferFee: number; total: number }
export interface SimAccount { initialCash: number; cash: number; totalAssets: number; totalProfit: number; totalProfitPercent: number; realizedProfit: number; feePreset: FeePreset; dingtalkEnabled: boolean }
export interface SimHolding {
  stockCode: string; stockName: string; shares: number; availableShares: number;
  avgCost: number; currentPrice: number; marketValue: number; profit: number; profitPercent: number;
  totalBuyFees: number; totalSellFees: number; totalFees: number; breakEvenPrice: number;
  buyReason: string; stopLoss: number; trailingProfit: number; highestProfitPercent: number;
  availableDate: string; disciplineStatus: DisciplineStatus; disciplineNotified: DisciplineStatus | '';
}
export interface SimTrade {
  id: string; stockCode: string; stockName: string; type: 'buy' | 'sell'; price: number; shares: number;
  amount: number; fees: FeeBreakdown; netAmount: number; timestamp: number; reason: string;
  stopLoss?: number; trailingProfit?: number;
}

export const FEE_PRESETS: Record<FeePreset, FeeConfig> = {
  low: { commissionRate: 0.0000854, minCommission: 1, stampDutyRate: 0.0005, transferFeeRate: 0.00001 },
  standard: { commissionRate: 0.00025, minCommission: 5, stampDutyRate: 0.0005, transferFeeRate: 0.00001 },
};

const STORAGE_KEY = 'stockai-sim-trading-v3';
const LEGACY_KEYS = ['stockai-sim-trading-v2', 'stockai-sim-trading'];
const initialAccount = (): SimAccount => ({ initialCash: 1_000_000, cash: 1_000_000, totalAssets: 1_000_000, totalProfit: 0, totalProfitPercent: 0, realizedProfit: 0, feePreset: 'low', dingtalkEnabled: false });

export function calculateFees(amount: number, direction: 'buy' | 'sell', config: FeeConfig): FeeBreakdown {
  const commission = Math.max(config.minCommission, amount * config.commissionRate);
  const stampDuty = direction === 'sell' ? amount * config.stampDutyRate : 0;
  const transferFee = amount * config.transferFeeRate;
  return { commission, stampDuty, transferFee, total: commission + stampDuty + transferFee };
}

export function calculateBreakEvenPrice(avgCost: number, config: FeeConfig): number {
  if (avgCost <= 0) return 0;
  const proportionalCost = avgCost * (config.commissionRate + config.stampDutyRate + config.transferFeeRate);
  const withRate = avgCost / (1 - config.commissionRate - config.stampDutyRate - config.transferFeeRate);
  const price = proportionalCost >= config.minCommission ? withRate : (avgCost + config.minCommission) / (1 - config.stampDutyRate - config.transferFeeRate);
  return Math.ceil(price * 100) / 100;
}

function feeText(fees: FeeBreakdown): string {
  return `佣金 ¥${fees.commission.toFixed(2)}，印花税 ¥${fees.stampDuty.toFixed(2)}，过户费 ¥${fees.transferFee.toFixed(2)}`;
}

function shanghaiDate(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}

function nextTradingDate(): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const date = new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), 12));
  do { date.setUTCDate(date.getUTCDate() + 1); } while (date.getUTCDay() === 0 || date.getUTCDay() === 6);
  return date.toISOString().slice(0, 10);
}

interface LegacyTrade extends Partial<SimTrade> {
  commission?: number;
  stampDuty?: number;
  transferFee?: number;
  totalFees?: number;
  totalFee?: number;
}

function normalizeTrades(trades: LegacyTrade[]): SimTrade[] {
  return trades.filter((trade) => trade.stockCode && trade.shares && trade.type).map((trade) => {
    const amount = Number(trade.amount) || Number(trade.price) * Number(trade.shares);
    const fees = trade.fees || {
      commission: Number(trade.commission) || 0,
      stampDuty: Number(trade.stampDuty) || 0,
      transferFee: Number(trade.transferFee) || 0,
      total: Number(trade.totalFees ?? trade.totalFee) || 0,
    };
    if (!trade.fees && fees.total === 0) fees.total = fees.commission + fees.stampDuty + fees.transferFee;
    return {
      id: trade.id || crypto.randomUUID(), stockCode: trade.stockCode!, stockName: trade.stockName || trade.stockCode!,
      type: trade.type!, price: Number(trade.price) || 0, shares: Number(trade.shares), amount, fees,
      netAmount: Number(trade.netAmount) || (trade.type === 'buy' ? amount + fees.total : amount - fees.total),
      timestamp: Number(trade.timestamp) || Date.now(), reason: trade.reason || '旧版本迁移记录',
      stopLoss: trade.stopLoss, trailingProfit: trade.trailingProfit,
    };
  });
}

async function pushNotification(payload: Record<string, unknown>) {
  try { await fetch('/api/notify/trade', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }
  catch { /* 推送失败不影响本地模拟成交和行情 */ }
}

export function useSimTrading() {
  const [account, setAccount] = useState<SimAccount>(initialAccount);
  const [holdings, setHoldings] = useState<SimHolding[]>([]);
  const [trades, setTrades] = useState<SimTrade[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const accountRef = useRef(account);
  useEffect(() => { accountRef.current = account; }, [account]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const raw = LEGACY_KEYS.reduce((found, key) => found || localStorage.getItem(key), localStorage.getItem(STORAGE_KEY));
        if (raw) {
          const saved = JSON.parse(raw) as { account?: Partial<SimAccount>; holdings?: Array<Partial<SimHolding>>; trades?: LegacyTrade[] };
          const nextAccount = { ...initialAccount(), ...saved.account, feePreset: saved.account?.feePreset || 'standard' };
          const config = FEE_PRESETS[nextAccount.feePreset];
          setAccount(nextAccount);
          setHoldings((saved.holdings || []).filter((item) => item.stockCode && item.shares).map((item) => {
            const avgCost = Number(item.avgCost) || 0;
            return {
              stockCode: item.stockCode!, stockName: item.stockName || item.stockCode!, shares: Number(item.shares) || 0,
              availableShares: Number(item.availableShares) || 0, avgCost, currentPrice: Number(item.currentPrice) || avgCost,
              marketValue: 0, profit: 0, profitPercent: 0, totalBuyFees: Number(item.totalBuyFees) || 0,
              totalSellFees: Number(item.totalSellFees) || 0, totalFees: Number(item.totalFees) || 0,
              breakEvenPrice: calculateBreakEvenPrice(avgCost, config), buyReason: item.buyReason || '旧版本迁移记录',
              stopLoss: Number(item.stopLoss) || -5, trailingProfit: Number(item.trailingProfit) || 8,
              highestProfitPercent: Number(item.highestProfitPercent) || 0, availableDate: item.availableShares === 0 && (!item.availableDate || item.availableDate <= shanghaiDate()) ? nextTradingDate() : item.availableDate || nextTradingDate(), disciplineStatus: 'normal', disciplineNotified: '',
            };
          }));
          setTrades(normalizeTrades(saved.trades || []));
        }
      } catch { /* 损坏的本地数据不阻止重新开户 */ }
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify({ account, holdings, trades }));
  }, [account, holdings, trades, loaded]);

  const getRealQuote = useCallback(async (code: string) => {
    const response = await fetch(`/api/stock/quote?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
    const json = await response.json() as { success: boolean; data?: { price: number; name: string }; error?: string };
    if (!response.ok || !json.success || !json.data) throw new Error(json.error || '真实行情获取失败');
    return json.data;
  }, []);

  const refreshPrices = useCallback(async () => {
    if (!holdings.length) return;
    setLoading(true);
    const config = FEE_PRESETS[accountRef.current.feePreset];
    const notifications: SimHolding[] = [];
    try {
      const next = await Promise.all(holdings.map(async (holding) => {
        const quote = await getRealQuote(holding.stockCode);
        const availableShares = shanghaiDate() >= holding.availableDate ? holding.shares : holding.availableShares;
        const marketValue = quote.price * holding.shares;
        const cost = holding.avgCost * holding.shares;
        const profit = marketValue - cost;
        const profitPercent = cost > 0 ? profit / cost * 100 : 0;
        const highestProfitPercent = Math.max(holding.highestProfitPercent, profitPercent);
        const disciplineStatus: DisciplineStatus = profitPercent <= holding.stopLoss ? 'stop_loss' : highestProfitPercent >= holding.trailingProfit && profitPercent < holding.trailingProfit ? 'trailing_stop' : 'normal';
        const updated: SimHolding = { ...holding, availableShares, currentPrice: quote.price, stockName: quote.name || holding.stockName, marketValue, profit, profitPercent, highestProfitPercent, disciplineStatus, breakEvenPrice: calculateBreakEvenPrice(holding.avgCost, config) };
        if (disciplineStatus !== 'normal' && holding.disciplineNotified !== disciplineStatus) {
          updated.disciplineNotified = disciplineStatus;
          notifications.push(updated);
        }
        if (disciplineStatus === 'normal') updated.disciplineNotified = '';
        return updated;
      }));
      setHoldings(next);
      const marketValue = next.reduce((sum, item) => sum + item.marketValue, 0);
      setAccount((previous) => {
        const totalAssets = previous.cash + marketValue;
        return { ...previous, totalAssets, totalProfit: totalAssets - previous.initialCash, totalProfitPercent: (totalAssets - previous.initialCash) / previous.initialCash * 100 };
      });
      if (accountRef.current.dingtalkEnabled) notifications.forEach((holding) => {
        void pushNotification({ kind: 'discipline', stockCode: holding.stockCode, stockName: holding.stockName, type: holding.disciplineStatus === 'stop_loss' ? '止损线触发' : '移动止盈回撤触发', detail: `现价 ${holding.currentPrice.toFixed(2)}，收益率 ${holding.profitPercent.toFixed(2)}%，止损 ${holding.stopLoss}%，移动止盈 ${holding.trailingProfit}%` });
      });
    } finally { setLoading(false); }
  }, [getRealQuote, holdings]);

  const buyStock = useCallback(async (stockCode: string, stockName: string, shares: number, reason: string, stopLoss = -5, trailingProfit = 8) => {
    if (!reason.trim()) return { success: false, error: '买入理由为必填项' };
    if (!Number.isInteger(shares) || shares <= 0 || shares % 100 !== 0) return { success: false, error: '买入数量必须为 100 股的整数倍' };
    if (stopLoss >= 0 || trailingProfit <= 0) return { success: false, error: '止损线须小于 0，移动止盈线须大于 0' };
    try {
      const quote = await getRealQuote(stockCode);
      const price = quote.price;
      const amount = price * shares;
      const config = FEE_PRESETS[accountRef.current.feePreset];
      const fees = calculateFees(amount, 'buy', config);
      const total = amount + fees.total;
      if (total > accountRef.current.cash) return { success: false, error: `含费需 ¥${total.toFixed(2)}，可用资金不足` };
      const now = Date.now();
      setAccount((previous) => ({ ...previous, cash: previous.cash - total }));
      setHoldings((previous) => {
        const existing = previous.find((item) => item.stockCode === stockCode);
        if (!existing) return [...previous, { stockCode, stockName: quote.name || stockName, shares, availableShares: 0, avgCost: total / shares, currentPrice: price, marketValue: amount, profit: -fees.total, profitPercent: -fees.total / total * 100, totalBuyFees: fees.total, totalSellFees: 0, totalFees: fees.total, breakEvenPrice: calculateBreakEvenPrice(total / shares, config), buyReason: reason.trim(), stopLoss, trailingProfit, highestProfitPercent: 0, availableDate: nextTradingDate(), disciplineStatus: 'normal', disciplineNotified: '' }];
        const sharesAfter = existing.shares + shares;
        const costAfter = existing.avgCost * existing.shares + total;
        return previous.map((item) => item.stockCode === stockCode ? { ...item, shares: sharesAfter, avgCost: costAfter / sharesAfter, currentPrice: price, marketValue: price * sharesAfter, totalBuyFees: item.totalBuyFees + fees.total, totalFees: item.totalFees + fees.total, breakEvenPrice: calculateBreakEvenPrice(costAfter / sharesAfter, config), buyReason: reason.trim(), stopLoss, trailingProfit, availableDate: nextTradingDate(), disciplineStatus: 'normal', disciplineNotified: '' } : item);
      });
      setTrades((previous) => [{ id: crypto.randomUUID(), stockCode, stockName: quote.name || stockName, type: 'buy', price, shares, amount, fees, netAmount: total, timestamp: now, reason: reason.trim(), stopLoss, trailingProfit }, ...previous]);
      if (accountRef.current.dingtalkEnabled) void pushNotification({ kind: 'trade', direction: 'BUY', stockCode, stockName, price, shares, amount, feeDetail: feeText(fees) });
      return { success: true };
    } catch (error) { return { success: false, error: error instanceof Error ? error.message : '买入失败' }; }
  }, [getRealQuote]);

  const sellStock = useCallback(async (stockCode: string, shares: number) => {
    const holding = holdings.find((item) => item.stockCode === stockCode);
    if (!holding) return { success: false, error: '未找到持仓' };
    if (!Number.isInteger(shares) || shares <= 0 || shares % 100 !== 0) return { success: false, error: '卖出数量必须为 100 股的整数倍' };
    if (shares > holding.availableShares) return { success: false, error: `T+1 可卖数量仅 ${holding.availableShares} 股` };
    try {
      const quote = await getRealQuote(stockCode);
      const price = quote.price;
      const amount = price * shares;
      const config = FEE_PRESETS[accountRef.current.feePreset];
      const fees = calculateFees(amount, 'sell', config);
      const netAmount = amount - fees.total;
      const costRemoved = holding.avgCost * shares;
      const realized = netAmount - costRemoved;
      setAccount((previous) => ({ ...previous, cash: previous.cash + netAmount, realizedProfit: previous.realizedProfit + realized }));
      setHoldings((previous): SimHolding[] => previous.map((item): SimHolding => {
        if (item.stockCode !== stockCode) return item;
        return { ...item, shares: item.shares - shares, availableShares: item.availableShares - shares, marketValue: price * (item.shares - shares), totalSellFees: item.totalSellFees + fees.total, totalFees: item.totalFees + fees.total, disciplineStatus: 'normal', disciplineNotified: '' };
      }).filter((item) => item.shares > 0));
      setTrades((previous) => [{ id: crypto.randomUUID(), stockCode, stockName: holding.stockName, type: 'sell', price, shares, amount, fees, netAmount, timestamp: Date.now(), reason: '手动卖出' }, ...previous]);
      if (accountRef.current.dingtalkEnabled) void pushNotification({ kind: 'trade', direction: 'SELL', stockCode, stockName: holding.stockName, price, shares, amount, feeDetail: feeText(fees) });
      return { success: true };
    } catch (error) { return { success: false, error: error instanceof Error ? error.message : '卖出失败' }; }
  }, [getRealQuote, holdings]);

  const setFeePreset = useCallback((feePreset: FeePreset) => {
    setAccount((previous) => ({ ...previous, feePreset }));
    setHoldings((previous) => previous.map((item) => ({ ...item, breakEvenPrice: calculateBreakEvenPrice(item.avgCost, FEE_PRESETS[feePreset]) })));
  }, []);
  const setDingtalkEnabled = useCallback((enabled: boolean) => setAccount((previous) => ({ ...previous, dingtalkEnabled: enabled })), []);
  const resetAccount = useCallback(() => { const fresh = initialAccount(); setAccount(fresh); setHoldings([]); setTrades([]); localStorage.removeItem(STORAGE_KEY); LEGACY_KEYS.forEach((key) => localStorage.removeItem(key)); }, []);

  return { account, holdings, trades, loading, loaded, buyStock, sellStock, refreshPrices, getRealQuote, setFeePreset, setDingtalkEnabled, resetAccount };
}
