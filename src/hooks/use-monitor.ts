'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { StockPoolItem, AlertItem, MinuteDataPoint, AlertType } from '@/types/stock';

interface UseMonitorReturn {
  stockPool: StockPoolItem[];
  selectedStock: StockPoolItem | null;
  currentPrices: Record<string, number>;
  currentChanges: Record<string, number>;
  alerts: AlertItem[];
  totalAlertCount: number;
  intradayData: MinuteDataPoint[];
  intradayPreClose: number;
  lowBuyZone: [number, number];
  highSellZone: [number, number];
  marketOpen: boolean;
  monitoring: boolean;
  refreshing: boolean;
  notificationEnabled: boolean;
  soundEnabled: boolean;
  setSelectedStock: (stock: StockPoolItem | null) => void;
  refreshStockPool: () => Promise<void>;
  toggleMonitoring: () => void;
  toggleNotification: () => void;
  toggleSound: () => void;
  addStock: (code: string, name: string, market: string) => Promise<boolean>;
  removeStock: (fullCode: string) => Promise<boolean>;
}

const ALERT_COOLDOWN = 60000;

export function useMonitor(): UseMonitorReturn {
  const [stockPool, setStockPool] = useState<StockPoolItem[]>([]);
  const [selectedStock, setSelectedStock] = useState<StockPoolItem | null>(null);
  const [currentPrices, setCurrentPrices] = useState<Record<string, number>>({});
  const [currentChanges, setCurrentChanges] = useState<Record<string, number>>({});
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [totalAlertCount, setTotalAlertCount] = useState(0);
  const [intradayData, setIntradayData] = useState<MinuteDataPoint[]>([]);
  const [intradayPreClose, setIntradayPreClose] = useState(0);
  const [lowBuyZone, setLowBuyZone] = useState<[number, number]>([0, 0]);
  const [highSellZone, setHighSellZone] = useState<[number, number]>([0, 0]);
  const [marketOpen, setMarketOpen] = useState(false);
  const [monitoring, setMonitoring] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notificationEnabled, setNotificationEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const lastAlertTimeRef = useRef<Record<string, number>>({});
  const audioContextRef = useRef<AudioContext | null>(null);
  const intradayCacheRef = useRef<Record<string, MinuteDataPoint[]>>({});

  // 检查A股交易时间
  const checkMarketOpen = useCallback(() => {
    const now = new Date();
    const day = now.getDay();
    if (day === 0 || day === 6) return false;
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const time = hours * 60 + minutes;
    const morningStart = 9 * 60 + 30;
    const morningEnd = 11 * 60 + 30;
    const afternoonStart = 13 * 60;
    const afternoonEnd = 15 * 60;
    return (time >= morningStart && time <= morningEnd) || 
           (time >= afternoonStart && time <= afternoonEnd);
  }, []);

  // 定时检查交易时间
  useEffect(() => {
    const checkAndSet = () => {
      const isOpen = checkMarketOpen();
      setMarketOpen(isOpen);
    };
    checkAndSet();
    const interval = setInterval(checkAndSet, 30000);
    return () => clearInterval(interval);
  }, [checkMarketOpen]);

  // 从API获取股票池
  const fetchStockPoolFromApi = useCallback(async () => {
    try {
      const res = await fetch('/api/monitor/stocks');
      const json = await res.json();
      if (json.success && json.data) {
        // 转换API返回格式为StockPoolItem
        const pool: StockPoolItem[] = json.data.map((item: any, i: number) => ({
          code: item.fullCode.replace(/^(SH|SZ|HK|US)/, ''),
          name: item.name,
          fullCode: item.fullCode,
          market: item.fullCode.startsWith('SH') ? 'SH' : item.fullCode.startsWith('SZ') ? 'SZ' : item.fullCode.startsWith('HK') ? 'HK' : 'US',
          price: 0,
          changePercent: 0,
          preClose: 0,
          high: 0,
          low: 0,
          open: 0,
          volume: 0,
          amount: 0,
          avgAmount5d: 0,
          avgAmplitude5d: 0,
          high52w: 0,
          low52w: 0,
          lowBuyZone: [0, 0] as [number, number],
          highSellZone: [0, 0] as [number, number],
          themes: [],
          turnoverRate: 0,
          pe: 0,
          pb: 0,
          marketCap: 0,
          updateTime: '',
        }));
        return pool;
      }
    } catch {}
    return [];
  }, []);

  // 初始化
  useEffect(() => {
    fetchStockPoolFromApi().then(pool => {
      setStockPool(pool);
      // 批量获取实时行情
      if (pool.length > 0) {
        fetchQuotes(pool);
        setSelectedStock(pool[0]);
      }
    });
  }, [fetchStockPoolFromApi]);

  // 批量获取实时行情
  const fetchQuotes = useCallback(async (pool: StockPoolItem[]) => {
    if (pool.length === 0) return;
    try {
      const codes = pool.map(s => s.fullCode).join(',');
      const res = await fetch(`/api/stock/quotes?codes=${encodeURIComponent(codes)}`);
      const json = await res.json();
      if (json.success && json.data) {
        const prices: Record<string, number> = {};
        const changes: Record<string, number> = {};

        pool.forEach(stock => {
          const q = json.data.find((d: any) => d.fullCode === stock.fullCode);
          if (q) {
            prices[stock.fullCode] = q.price;
            changes[stock.fullCode] = q.changePercent;
          }
        });

        setCurrentPrices(prev => ({ ...prev, ...prices }));
        setCurrentChanges(prev => ({ ...prev, ...changes }));
      }
    } catch {}
  }, []);

  // 获取分时数据
  const fetchIntraday = useCallback(async (fullCode: string) => {
    try {
      const res = await fetch(`/api/real/kline?code=${fullCode}&period=minute`);
      const json = await res.json();
      if (json.success && json.data) {
        const data = json.data.map((d: any) => ({
          time: d.time,
          price: d.price,
          avgPrice: d.avgPrice || d.price,
          volume: d.volume,
          amount: d.amount,
        }));
        intradayCacheRef.current[fullCode] = data;
        return data;
      }
    } catch {}
    return [];
  }, []);

  // 切换选中股票
  const handleSelectStock = useCallback(async (stock: StockPoolItem | null) => {
    setSelectedStock(stock);
    if (stock) {
      // 获取分时数据
      let data = intradayCacheRef.current[stock.fullCode];
      if (!data || data.length === 0) {
        data = await fetchIntraday(stock.fullCode);
      }
      if (data.length > 0) {
        setIntradayData(data);
        setIntradayPreClose(stock.preClose || data[0]?.price || 0);
      }
      // 计算波段区间
      const price = currentPrices[stock.fullCode] || stock.price || 0;
      const amplitude = 0.05; // 5%振幅
      setLowBuyZone([price * (1 - amplitude), price * (1 - amplitude * 0.5)]);
      setHighSellZone([price * (1 + amplitude * 0.5), price * (1 + amplitude)]);
    }
  }, [currentPrices, fetchIntraday]);

  // 播放提示音
  const playAlertSound = useCallback(() => {
    if (!soundEnabled) return;
    try {
      if (!audioContextRef.current) {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
      }
      const ctx = audioContextRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = 880;
      osc.type = 'sine';
      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.3);
    } catch {}
  }, [soundEnabled]);

  // 发送浏览器通知
  const sendNotification = useCallback((alert: AlertItem) => {
    if (!notificationEnabled) return;
    if (!('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    try {
      new Notification(`[${alert.typeLabel}] ${alert.name}`, {
        body: `现价: ${alert.price.toFixed(2)} (${alert.changePercent >= 0 ? '+' : ''}${alert.changePercent.toFixed(2)}%)\n目标区间: ${alert.targetRange}`,
        tag: `${alert.fullCode}-${alert.type}`,
      });
    } catch {}
  }, [notificationEnabled]);

  // 检查预警
  const checkAlerts = useCallback(
    (stock: StockPoolItem, price: number, changePercent: number, timestamp: number): AlertItem | null => {
      const { lowBuyZone, highSellZone } = stock;
      const key = stock.fullCode;
      const now = timestamp;

      const checkType = (type: AlertType): boolean => {
        const lastKey = `${key}-${type}`;
        const lastTime = lastAlertTimeRef.current[lastKey] || 0;
        return now - lastTime >= ALERT_COOLDOWN;
      };

      const markAlert = (type: AlertType) => {
        lastAlertTimeRef.current[`${key}-${type}`] = now;
      };

      const makeAlert = (type: AlertType, typeLabel: string, targetRange: string): AlertItem => ({
        id: `${key}-${type}-${now}`,
        fullCode: stock.fullCode,
        code: stock.code,
        name: stock.name,
        type,
        typeLabel,
        price,
        changePercent,
        targetRange,
        timestamp: now,
        timestampStr: new Date(now).toLocaleTimeString('zh-CN', { hour12: false }),
      });

      const trendStrength = (price - (stock.preClose || price)) / (stock.preClose || price);
      const isStrongDowntrend = trendStrength < -0.05;

      if (price < lowBuyZone[0] && checkType('oversold')) {
        if (!isStrongDowntrend) {
          markAlert('oversold');
          return makeAlert('oversold', '超跌关注', `< ${lowBuyZone[0].toFixed(2)}`);
        }
      }

      if (price >= lowBuyZone[0] && price <= lowBuyZone[1] && checkType('low_buy')) {
        if (!isStrongDowntrend) {
          markAlert('low_buy');
          return makeAlert('low_buy', '低吸关注', `${lowBuyZone[0].toFixed(2)} ~ ${lowBuyZone[1].toFixed(2)}`);
        }
      }

      if (price > highSellZone[1] && checkType('overbought')) {
        markAlert('overbought');
        return makeAlert('overbought', '超涨关注', `> ${highSellZone[1].toFixed(2)}`);
      }

      if (price >= highSellZone[0] && price <= highSellZone[1] && checkType('high_sell')) {
        markAlert('high_sell');
        return makeAlert('high_sell', '高抛关注', `${highSellZone[0].toFixed(2)} ~ ${highSellZone[1].toFixed(2)}`);
      }

      return null;
    },
    []
  );

  // 实时更新价格（每2秒刷新一次）
  useEffect(() => {
    if (!monitoring || stockPool.length === 0) return;

    const interval = setInterval(() => {
      const now = new Date();
      const h = now.getHours();
      const m = now.getMinutes();
      const time = h * 60 + m;
      const day = now.getDay();
      if (day === 0 || day === 6) return;
      if (!((time >= 570 && time <= 690) || (time >= 780 && time <= 900))) return;

      // 批量获取实时行情
      fetchQuotes(stockPool);
    }, 2000);

    return () => clearInterval(interval);
  }, [monitoring, stockPool, fetchQuotes]);

  // 刷新股票池
  const refreshStockPool = useCallback(async () => {
    setRefreshing(true);
    const pool = await fetchStockPoolFromApi();
    setStockPool(pool);
    setAlerts([]);
    setTotalAlertCount(0);
    lastAlertTimeRef.current = {};

    if (pool.length > 0) {
      await fetchQuotes(pool);
      setSelectedStock(pool[0]);
    }

    setRefreshing(false);
  }, [fetchStockPoolFromApi, fetchQuotes]);

  // 切换监控
  const toggleMonitoring = useCallback(() => {
    setMonitoring(prev => !prev);
  }, []);

  // 切换通知
  const toggleNotification = useCallback(async () => {
    if (!notificationEnabled && 'Notification' in window) {
      if (Notification.permission === 'default') {
        const permission = await Notification.requestPermission();
        setNotificationEnabled(permission === 'granted');
        return;
      }
      if (Notification.permission === 'granted') {
        setNotificationEnabled(true);
        return;
      }
    }
    setNotificationEnabled(prev => !prev);
  }, [notificationEnabled]);

  // 切换声音
  const toggleSound = useCallback(() => {
    setSoundEnabled(prev => !prev);
  }, []);

  // 添加股票到监控池
  const addStock = useCallback(async (code: string, name: string, market?: string) => {
    try {
      const mkt = market || (code.startsWith('6') ? 'SH' : 'SZ');
      const fullCode = mkt + code;
      const res = await fetch('/api/monitor/stocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullCode, name }),
      });
      const json = await res.json();
      if (json.success) {
        await refreshStockPool();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [refreshStockPool]);

  // 删除股票
  const removeStock = useCallback(async (fullCode: string) => {
    try {
      const res = await fetch(`/api/monitor/stocks?fullCode=${encodeURIComponent(fullCode)}`, { method: 'DELETE' });
      const json = await res.json();
      if (json.success) {
        setStockPool(prev => prev.filter(s => s.fullCode !== fullCode));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  return {
    stockPool,
    selectedStock,
    currentPrices,
    currentChanges,
    alerts,
    totalAlertCount,
    intradayData,
    intradayPreClose,
    lowBuyZone,
    highSellZone,
    marketOpen,
    monitoring,
    refreshing,
    notificationEnabled,
    soundEnabled,
    setSelectedStock: handleSelectStock,
    refreshStockPool,
    toggleMonitoring,
    toggleNotification,
    toggleSound,
    addStock,
    removeStock,
  };
}