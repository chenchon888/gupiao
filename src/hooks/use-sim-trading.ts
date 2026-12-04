'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { calculateBreakEvenPrice, calculateFees, createDefaultAccount, getTradingReview, FEE_PRESETS, type FeeBreakdown, type FeePreset, type SimAccount, type SimPosition, type SimTrade } from '@/lib/sim-trading-core';
import { countAShareTradingDays } from '@/lib/a-share';

export { FEE_PRESETS } from '@/lib/sim-trading-core';
export type { FeeBreakdown, FeePreset, SimAccount, SimPosition, SimTrade } from '@/lib/sim-trading-core';

export interface HoldingView {
  stockCode: string; stockName: string; shares: number; availableShares: number;
  avgCost: number; currentPrice: number; marketValue: number; profit: number; profitPercent: number;
  breakEvenPrice: number; stopLoss: number; trailingProfit: number; highestProfitPercent: number;
  buyReason: string; totalBuyFees: number; totalSellFees: number; totalFees: number;
  disciplineStatus: 'normal' | 'stop_loss' | 'trailing_profit';
  halfProfitAlert: boolean; staleAlert: boolean; ma5BreakAlert: boolean;
  partialSold: boolean; breakEvenProtected: boolean; ma5BreakEnabled: boolean;
  holdingTradingDays: number; ma5?: number;
}

type LegacyTrade = Omit<SimTrade, 'type' | 'code' | 'name' | 'quantity' | 'fees'> & {
  type: 'buy' | 'sell'; stockCode: string; stockName: string; shares: number;
  fees: FeeBreakdown & { stampDuty: number };
};

type AccountView = SimAccount & { initialCash: number };

function toHolding(position: SimPosition, account: SimAccount): HoldingView {
  const { trades, feePreset: preset } = account;
  const related = trades.filter((trade) => trade.code === position.code);
  const totalBuyFees = related.filter((trade) => trade.type === 'BUY').reduce((sum, trade) => sum + trade.fees.total, 0);
  const totalSellFees = related.filter((trade) => trade.type === 'SELL').reduce((sum, trade) => sum + trade.fees.total, 0);
  const hadProfitTarget = position.highestPrice >= position.trailingProfit;
  const holdingTradingDays = countAShareTradingDays(position.firstBuyDate);
  return {
    stockCode: position.fullCode, stockName: position.name, shares: position.quantity,
    availableShares: position.availableQuantity, avgCost: position.costPrice, currentPrice: position.currentPrice,
    marketValue: position.marketValue, profit: position.profitLoss, profitPercent: position.profitLossPercent,
    breakEvenPrice: calculateBreakEvenPrice(position.costPrice, preset),
    stopLoss: position.costPrice > 0 ? (position.stopLoss / position.costPrice - 1) * 100 : 0,
    trailingProfit: position.costPrice > 0 ? (position.trailingProfit / position.costPrice - 1) * 100 : 0,
    highestProfitPercent: position.costPrice > 0 ? (position.highestPrice / position.costPrice - 1) * 100 : 0,
    buyReason: position.buyReason, totalBuyFees, totalSellFees, totalFees: totalBuyFees + totalSellFees,
    disciplineStatus: position.currentPrice <= position.stopLoss ? 'stop_loss' : hadProfitTarget && position.currentPrice <= position.trailingProfit ? 'trailing_profit' : 'normal',
    halfProfitAlert: position.profitLossPercent >= account.halfProfitPercent,
    staleAlert: holdingTradingDays >= account.staleTradingDays && position.profitLossPercent < account.staleProfitPercent,
    ma5BreakAlert: Boolean(position.ma5BreakEnabled && position.ma5 && position.currentPrice < position.ma5),
    partialSold: position.partialSold, breakEvenProtected: position.breakEvenProtected,
    ma5BreakEnabled: position.ma5BreakEnabled, holdingTradingDays, ma5: position.ma5,
  };
}

export function useSimTrading() {
  const [account, setAccount] = useState<SimAccount>(createDefaultAccount);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const requestSequence = useRef(0);

  const applyResponse = useCallback(async (response: Response): Promise<SimAccount> => {
    const json = await response.json() as { success: boolean; data?: SimAccount; warnings?: string[]; error?: string };
    if (!response.ok || !json.success || !json.data) throw new Error(json.error || '模拟账户服务请求失败');
    setAccount(json.data); setWarnings(json.warnings || []); setError('');
    return json.data;
  }, []);

  const send = useCallback(async (body: Record<string, unknown>) => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    try {
      const response = await fetch('/api/sim-trading', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
      });
      return await applyResponse(response);
    } catch (reason) {
      if (sequence === requestSequence.current) setError(reason instanceof Error ? reason.message : '模拟账户服务请求失败');
      throw reason;
    } finally { if (sequence === requestSequence.current) setLoading(false); }
  }, [applyResponse]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/sim-trading', { cache: 'no-store' });
      const serverAccount = await applyResponse(response);
      const migrated = window.localStorage.getItem('stockai-sim-trading-server-migrated');
      if (!migrated && serverAccount.revision === 0 && !serverAccount.trades.length && !serverAccount.positions.length) {
        const legacy = window.localStorage.getItem('stockai-sim-trading-v3') || window.localStorage.getItem('stockai-sim-trading-v2') || window.localStorage.getItem('stockai-sim-trading-v1');
        if (legacy) {
          try {
            await send({ action: 'import', account: JSON.parse(legacy) as unknown });
          } catch { /* 旧备份迁移失败不覆盖服务端账户，页面保留错误提示 */ }
        }
      }
      window.localStorage.setItem('stockai-sim-trading-server-migrated', '1');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '无法连接服务端模拟账户'); }
    finally { setLoading(false); }
  }, [applyResponse, send]);

  useEffect(() => { void load(); }, [load]);

  const holdings = useMemo(() => account.positions.map((position) => toHolding(position, account)), [account]);
  const trades = useMemo<LegacyTrade[]>(() => account.trades.map((trade) => ({
    ...trade, type: trade.type === 'BUY' ? 'buy' : 'sell', stockCode: trade.code, stockName: trade.name,
    shares: trade.quantity, fees: { ...trade.fees, stampDuty: trade.fees.stampTax },
  })), [account.trades]);
  const accountView = useMemo<AccountView>(() => ({ ...account, initialCash: account.initialCapital }), [account]);
  const review = useMemo(() => getTradingReview(account), [account]);

  const buyStock = useCallback(async (fullCode: string, _name: string, quantity: number, reason: string, stopLoss = -5, trailingProfit = 8) => {
    void _name;
    try {
      await send({ action: 'buy', fullCode, quantity, reason, stopLoss: Math.abs(stopLoss), trailingProfit });
      return { success: true as const };
    } catch (reasonValue) { return { success: false as const, error: reasonValue instanceof Error ? reasonValue.message : '买入失败' }; }
  }, [send]);

  const sellStock = useCallback(async (fullCode: string, quantity: number) => {
    try { await send({ action: 'sell', fullCode, quantity }); return { success: true as const }; }
    catch (reason) { return { success: false as const, error: reason instanceof Error ? reason.message : '卖出失败' }; }
  }, [send]);

  const setFeePreset = useCallback((feePreset: FeePreset) => {
    setAccount((previous) => ({ ...previous, feePreset }));
    void send({ action: 'settings', feePreset }).catch(() => undefined);
  }, [send]);
  const setDingtalkEnabled = useCallback((dingtalkEnabled: boolean) => {
    setAccount((previous) => ({ ...previous, dingtalkEnabled }));
    void send({ action: 'settings', dingtalkEnabled }).catch(() => undefined);
  }, [send]);
  const setDisciplineSettings = useCallback((settings: { halfProfitPercent?: number; staleTradingDays?: number; staleProfitPercent?: number }) => {
    setAccount((previous) => ({ ...previous, ...settings }));
    void send({ action: 'settings', ...settings }).catch(() => undefined);
  }, [send]);
  const protectBreakEven = useCallback(async (fullCode: string) => {
    try { await send({ action: 'protect-breakeven', fullCode }); return { success: true as const }; }
    catch (reason) { return { success: false as const, error: reason instanceof Error ? reason.message : '底仓保本设置失败' }; }
  }, [send]);

  const exportBackup = useCallback(() => {
    const blob = new Blob([JSON.stringify(account, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a'); link.href = url;
    link.download = `stockai-sim-trading-${new Date().toISOString().slice(0, 10)}.json`;
    link.click(); URL.revokeObjectURL(url);
  }, [account]);

  const importBackup = useCallback(async (file: File) => {
    const parsed = JSON.parse(await file.text()) as unknown;
    await send({ action: 'import', account: parsed });
  }, [send]);

  return {
    account: accountView, holdings, trades, loading, error, warnings, review,
    buyStock, sellStock, setFeePreset, setDingtalkEnabled, setDisciplineSettings, protectBreakEven,
    refreshPrices: async () => { await send({ action: 'refresh' }); },
    resetAccount: () => { if (window.confirm('确定清空服务端账户、持仓和全部成交记录？此操作不可撤销。')) void send({ action: 'reset' }).catch(() => undefined); },
    exportBackup, importBackup, reload: load,
    calculateFees: (amount: number, type: 'buy' | 'sell') => calculateFees(amount, type === 'buy' ? 'BUY' : 'SELL', account.feePreset),
  };
}
