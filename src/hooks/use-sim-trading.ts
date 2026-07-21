'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  SimTradingState,
  SimAccount,
  PositionItem,
  Order,
  FillRecord,
} from '@/types/stock';
import { getRealQuote, getRealKLine } from '@/lib/real-stock-api';

const STORAGE_KEY = 'stockai_sim_trading';
const INITIAL_CAPITAL = 1000000; // 100万初始资金

function getInitialState(): SimTradingState {
  return {
    account: {
      totalAsset: INITIAL_CAPITAL,
      availableCash: INITIAL_CAPITAL,
      frozenCash: 0,
      marketValue: 0,
      totalProfit: 0,
      totalProfitPercent: 0,
      todayProfit: 0,
      todayProfitPercent: 0,
      initialCapital: INITIAL_CAPITAL,
    },
    positions: [],
    orders: [],
    fills: [],
    equityCurve: [
      { date: new Date().toISOString().split('T')[0], value: INITIAL_CAPITAL },
    ],
    isRunning: false,
    lastUpdateTime: '',
  };
}

function loadFromStorage(): SimTradingState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SimTradingState;
  } catch {
    return null;
  }
}

function saveToStorage(state: SimTradingState) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function useSimTrading() {
  const [state, setState] = useState<SimTradingState>(() => {
    const saved = loadFromStorage();
    return saved || getInitialState();
  });

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // 持久化
  useEffect(() => {
    saveToStorage(state);
  }, [state]);

  // 计算费用（买入：佣金0.025%，卖出：佣金0.025% + 印花税0.1%）
  const calculateFee = useCallback((amount: number, type: 'buy' | 'sell') => {
    const commission = Math.max(amount * 0.00025, 5); // 最低5元
    const stampTax = type === 'sell' ? amount * 0.001 : 0;
    return Math.round((commission + stampTax) * 100) / 100;
  }, []);

  // 市价买入
  const buyStock = useCallback(
    async (code: string, name: string, shares: number) => {
      if (shares <= 0 || shares % 100 !== 0) {
        return { success: false, error: '买入数量必须为100的整数倍' };
      }

      setIsLoading(true);
      try {
        const quote = await getRealQuote(code);
        if (!quote) {
          return { success: false, error: '获取行情失败' };
        }

        const price = quote.price;
        const amount = price * shares;
        const fee = calculateFee(amount, 'buy');
        const totalCost = amount + fee;

        if (totalCost > state.account.availableCash) {
          return { success: false, error: '可用资金不足' };
        }

        const orderId = generateId();
        const fillId = generateId();
        const now = new Date().toLocaleString('zh-CN', { hour12: false });

        const fill: FillRecord = {
          id: fillId,
          orderId,
          code,
          name,
          type: 'buy',
          price,
          shares,
          amount,
          fee,
          time: now,
        };

        const order: Order = {
          id: orderId,
          code,
          name,
          type: 'buy',
          price,
          shares,
          filledShares: shares,
          status: 'filled',
          orderTime: now,
          filledTime: now,
          amount,
        };

        setState((prev) => {
          // 更新持仓
          let newPositions = [...prev.positions];
          const existing = newPositions.find((p) => p.code === code);
          if (existing) {
            const totalShares = existing.shares + shares;
            const totalCost = existing.avgCost * existing.shares + price * shares + fee;
            existing.shares = totalShares;
            existing.avgCost = totalCost / totalShares;
            existing.marketValue = totalShares * price;
            existing.profit = (price - existing.avgCost) * totalShares;
            existing.profitPercent = ((price - existing.avgCost) / existing.avgCost) * 100;
          } else {
            newPositions.push({
              code,
              name,
              shares,
              avgCost: (price * shares + fee) / shares,
              currentPrice: price,
              marketValue: price * shares,
              profit: -fee,
              profitPercent: (-(price * shares + fee) / (price * shares)) * 100,
              availableShares: shares, // T+1模拟：当天买的第二天可用
            });
          }

          const marketValue = newPositions.reduce(
            (sum, p) => sum + p.currentPrice * p.shares,
            0,
          );
          const availableCash = prev.account.availableCash - totalCost;
          const totalAsset = availableCash + marketValue;
          const totalProfit = totalAsset - prev.account.initialCapital;

          return {
            ...prev,
            account: {
              ...prev.account,
              totalAsset,
              availableCash,
              marketValue,
              totalProfit,
              totalProfitPercent: (totalProfit / prev.account.initialCapital) * 100,
            },
            positions: newPositions,
            orders: [order, ...prev.orders].slice(0, 100),
            fills: [fill, ...prev.fills].slice(0, 200),
            lastUpdateTime: now,
          };
        });

        return { success: true };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : '买入失败' };
      } finally {
        setIsLoading(false);
      }
    },
    [state.account.availableCash, calculateFee],
  );

  // 市价卖出
  const sellStock = useCallback(
    async (code: string, shares: number) => {
      if (shares <= 0 || shares % 100 !== 0) {
        return { success: false, error: '卖出数量必须为100的整数倍' };
      }

      setIsLoading(true);
      try {
        const position = state.positions.find((p) => p.code === code);
        if (!position) {
          return { success: false, error: '没有持仓' };
        }
        if (position.availableShares < shares) {
          return { success: false, error: `可用数量不足（可用${position.availableShares}股）` };
        }

        const quote = await getRealQuote(code);
        if (!quote) {
          return { success: false, error: '获取行情失败' };
        }

        const price = quote.price;
        const amount = price * shares;
        const fee = calculateFee(amount, 'sell');
        const netAmount = amount - fee;

        const orderId = generateId();
        const fillId = generateId();
        const now = new Date().toLocaleString('zh-CN', { hour12: false });

        const fill: FillRecord = {
          id: fillId,
          orderId,
          code,
          name: position.name,
          type: 'sell',
          price,
          shares,
          amount,
          fee,
          time: now,
        };

        const order: Order = {
          id: orderId,
          code,
          name: position.name,
          type: 'sell',
          price,
          shares,
          filledShares: shares,
          status: 'filled',
          orderTime: now,
          filledTime: now,
          amount,
        };

        setState((prev) => {
          let newPositions = prev.positions
            .map((p) => {
              if (p.code !== code) return p;
              const remaining = p.shares - shares;
              if (remaining <= 0) return null;
              return {
                ...p,
                shares: remaining,
                availableShares: p.availableShares - shares,
                marketValue: remaining * p.currentPrice,
                profit: (p.currentPrice - p.avgCost) * remaining,
                profitPercent: ((p.currentPrice - p.avgCost) / p.avgCost) * 100,
              };
            })
            .filter(Boolean) as PositionItem[];

          const marketValue = newPositions.reduce(
            (sum, p) => sum + p.currentPrice * p.shares,
            0,
          );
          const availableCash = prev.account.availableCash + netAmount;
          const totalAsset = availableCash + marketValue;
          const totalProfit = totalAsset - prev.account.initialCapital;

          return {
            ...prev,
            account: {
              ...prev.account,
              totalAsset,
              availableCash,
              marketValue,
              totalProfit,
              totalProfitPercent: (totalProfit / prev.account.initialCapital) * 100,
            },
            positions: newPositions,
            orders: [order, ...prev.orders].slice(0, 100),
            fills: [fill, ...prev.fills].slice(0, 200),
            lastUpdateTime: now,
          };
        });

        return { success: true };
      } catch (e) {
        return { success: false, error: e instanceof Error ? e.message : '卖出失败' };
      } finally {
        setIsLoading(false);
      }
    },
    [state.positions, calculateFee],
  );

  // 刷新行情（更新所有持仓的当前价和市值）
  const refreshQuotes = useCallback(async () => {
    if (state.positions.length === 0) return;

    try {
      const results = await Promise.all(
        state.positions.map(async (p) => {
          const quote = await getRealQuote(p.code);
          return { code: p.code, quote };
        }),
      );

      setState((prev) => {
        const newPositions = prev.positions.map((p) => {
          const result = results.find((r) => r.code === p.code);
          if (!result?.quote) return p;
          const price = result.quote.price;
          return {
            ...p,
            currentPrice: price,
            marketValue: price * p.shares,
            profit: (price - p.avgCost) * p.shares,
            profitPercent: ((price - p.avgCost) / p.avgCost) * 100,
          };
        });

        const marketValue = newPositions.reduce(
          (sum, p) => sum + p.currentPrice * p.shares,
          0,
        );
        const totalAsset = prev.account.availableCash + marketValue;
        const totalProfit = totalAsset - prev.account.initialCapital;

        return {
          ...prev,
          positions: newPositions,
          account: {
            ...prev.account,
            totalAsset,
            marketValue,
            totalProfit,
            totalProfitPercent: (totalProfit / prev.account.initialCapital) * 100,
          },
          lastUpdateTime: new Date().toLocaleString('zh-CN', { hour12: false }),
        };
      });
    } catch {
      /* ignore */
    }
  }, [state.positions]);

  // 启动实时行情刷新
  const startMonitor = useCallback(() => {
    if (timerRef.current) return;
    setState((prev) => ({ ...prev, isRunning: true }));
    timerRef.current = setInterval(() => {
      refreshQuotes();
    }, 10000); // 每10秒刷新一次
    refreshQuotes();
  }, [refreshQuotes]);

  const stopMonitor = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setState((prev) => ({ ...prev, isRunning: false }));
  }, []);

  // 重置账户
  const resetAccount = useCallback(() => {
    const fresh = getInitialState();
    setState(fresh);
  }, []);

  // 组件卸载时清理
  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  return {
    state,
    isLoading,
    buyStock,
    sellStock,
    refreshQuotes,
    startMonitor,
    stopMonitor,
    resetAccount,
    calculateFee,
    getRealQuote,
    getRealKLine,
  };
}
