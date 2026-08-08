'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import type { StockPoolItem, AlertItem, MinuteDataPoint, AlertType } from '@/types/stock';
import { generateStockPool, generateMinuteData } from '@/lib/monitor-api';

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

const ALERT_COOLDOWN = 60000; // 同一只股票同一类型预警冷却时间1分钟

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

  // 检查A股交易时间
  const checkMarketOpen = useCallback(() => {
    const now = new Date();
    const day = now.getDay();
    // 周末不开盘
    if (day === 0 || day === 6) return false;
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const time = hours * 60 + minutes;
    // 上午 9:30 - 11:30, 下午 13:00 - 15:00
    const morningStart = 9 * 60 + 30;  // 9:30
    const morningEnd = 11 * 60 + 30;   // 11:30
    const afternoonStart = 13 * 60;    // 13:00
    const afternoonEnd = 15 * 60;      // 15:00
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
    const interval = setInterval(checkAndSet, 30000); // 每30秒检查一次
    return () => clearInterval(interval);
  }, [checkMarketOpen]);

  // 分时数据按股票缓存
  const intradayCacheRef = useRef<Record<string, MinuteDataPoint[]>>({});
  const priceIndexRef = useRef<Record<string, number>>({});
  const lastAlertTimeRef = useRef<Record<string, number>>({});
  const audioContextRef = useRef<AudioContext | null>(null);

  // 初始化
  useEffect(() => {
    const pool = generateStockPool();
    setStockPool(pool);

    // 初始化分时数据
    const cache: Record<string, MinuteDataPoint[]> = {};
    const indexMap: Record<string, number> = {};
    const prices: Record<string, number> = {};
    const changes: Record<string, number> = {};

    pool.forEach(stock => {
      const data = generateMinuteData(stock);
      cache[stock.fullCode] = data;
      // 从中间开始，模拟已经开盘一段时间
      const startIdx = Math.floor(data.length * 0.3);
      indexMap[stock.fullCode] = startIdx;
      const current = data[startIdx];
      prices[stock.fullCode] = current.price;
      changes[stock.fullCode] = ((current.price - stock.preClose) / stock.preClose) * 100;
    });

    intradayCacheRef.current = cache;
    priceIndexRef.current = indexMap;
    setCurrentPrices(prices);
    setCurrentChanges(changes);

    // 选中第一只
    if (pool.length > 0) {
      const first = pool[0];
      setSelectedStock(first);
      updateIntradayView(first);
    }
  }, []);

  const updateIntradayView = useCallback((stock: StockPoolItem) => {
    const data = intradayCacheRef.current[stock.fullCode] || [];
    const idx = priceIndexRef.current[stock.fullCode] || 0;
    const viewData = data.slice(0, idx + 1);
    setIntradayData(viewData);
    setIntradayPreClose(stock.preClose);
    setLowBuyZone(stock.lowBuyZone);
    setHighSellZone(stock.highSellZone);
  }, []);

  // 切换选中股票
  const handleSelectStock = useCallback((stock: StockPoolItem | null) => {
    setSelectedStock(stock);
    if (stock) {
      updateIntradayView(stock);
    }
  }, [updateIntradayView]);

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
    } catch (e) {
      // ignore
    }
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
    } catch (e) {
      // ignore
    }
  }, [notificationEnabled]);

  // 检查预警
  const checkAlerts = useCallback(
    (stock: StockPoolItem, price: number, changePercent: number, timestamp: number): AlertItem | null => {
      // 当日振幅 < 4% 不触发
      const dayAmplitude = ((stock.high52w - stock.low52w) / stock.preClose) * 100;
      if (dayAmplitude < 4 && Math.abs(changePercent) < 2) {
        return null;
      }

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

      // 改进版预警逻辑：加入趋势过滤，避免"接飞刀"
      
      // 计算趋势强度（当前价 vs 昨收价）
      const trendStrength = (price - stock.preClose) / stock.preClose;
      const isStrongDowntrend = trendStrength < -0.05; // 下跌超过5%视为强下跌趋势
      
      // 超跌：跌破低吸区间下沿
      // 改进：如果在强下跌趋势中，不触发低吸预警（避免接飞刀）
      if (price < lowBuyZone[0] && checkType('oversold')) {
        if (!isStrongDowntrend) {
          markAlert('oversold');
          return makeAlert('oversold', '超跌关注', `< ${lowBuyZone[0].toFixed(2)}`);
        }
      }

      // 低吸：进入低吸区间
      // 改进：如果在下跌趋势中，降低预警优先级或不触发
      if (price >= lowBuyZone[0] && price <= lowBuyZone[1] && checkType('low_buy')) {
        if (!isStrongDowntrend) {
          markAlert('low_buy');
          return makeAlert('low_buy', '低吸关注', `${lowBuyZone[0].toFixed(2)} ~ ${lowBuyZone[1].toFixed(2)}`);
        }
      }

      // 超涨：突破高抛区间上沿
      if (price > highSellZone[1] && checkType('overbought')) {
        markAlert('overbought');
        return makeAlert('overbought', '超涨关注', `> ${highSellZone[1].toFixed(2)}`);
      }

      // 高抛：进入高抛区间
      if (price >= highSellZone[0] && price <= highSellZone[1] && checkType('high_sell')) {
        markAlert('high_sell');
        return makeAlert('high_sell', '高抛关注', `${highSellZone[0].toFixed(2)} ~ ${highSellZone[1].toFixed(2)}`);
      }

      return null;
    },
    []
  );

  // 实时更新价格
  useEffect(() => {
    if (!monitoring || stockPool.length === 0) return;

    const interval = setInterval(() => {
      // 检查是否在交易时间内
      const now = new Date();
      const h = now.getHours();
      const m = now.getMinutes();
      const time = h * 60 + m;
      const day = now.getDay();
      // 周末不交易
      if (day === 0 || day === 6) return;
      // 非交易时间不交易 (9:30-11:30, 13:00-15:00)
      if (!((time >= 570 && time <= 690) || (time >= 780 && time <= 900))) return;

      const newPrices: Record<string, number> = { ...currentPrices };
      const newChanges: Record<string, number> = { ...currentChanges };
      const newAlerts: AlertItem[] = [];
      const nowTs = Date.now();

      stockPool.forEach(stock => {
        const cache = intradayCacheRef.current[stock.fullCode];
        if (!cache) return;

        let idx = priceIndexRef.current[stock.fullCode] || 0;
        // 推进到下一个价格点
        idx = Math.min(idx + 1, cache.length - 1);
        priceIndexRef.current[stock.fullCode] = idx;

        const point = cache[idx];
        newPrices[stock.fullCode] = point.price;
        newChanges[stock.fullCode] = ((point.price - stock.preClose) / stock.preClose) * 100;

        // 检查预警
        const alert = checkAlerts(stock, point.price, newChanges[stock.fullCode], nowTs);
        if (alert) {
          newAlerts.push(alert);
        }
      });

      setCurrentPrices(newPrices);
      setCurrentChanges(newChanges);

      if (newAlerts.length > 0) {
        setAlerts(prev => {
          // 最新的在最前面，最多保留100条
          const merged = [...newAlerts.reverse(), ...prev];
          return merged.slice(0, 100);
        });
        setTotalAlertCount(prev => prev + newAlerts.length);
        playAlertSound();
        newAlerts.forEach(a => sendNotification(a));
      }

      // 更新选中股票的分时图
      if (selectedStock) {
        const cache = intradayCacheRef.current[selectedStock.fullCode];
        const idx = priceIndexRef.current[selectedStock.fullCode] || 0;
        if (cache) {
          setIntradayData(cache.slice(0, idx + 1));
        }
      }
    }, 2000); // 每2秒更新一次

    return () => clearInterval(interval);
  }, [monitoring, stockPool, selectedStock, currentPrices, currentChanges, checkAlerts, playAlertSound, sendNotification]);

  // 刷新股票池
  const refreshStockPool = useCallback(async () => {
    setRefreshing(true);
    await new Promise(r => setTimeout(r, 800));

    const pool = generateStockPool();
    setStockPool(pool);

    const cache: Record<string, MinuteDataPoint[]> = {};
    const indexMap: Record<string, number> = {};
    const prices: Record<string, number> = {};
    const changes: Record<string, number> = {};

    pool.forEach(stock => {
      const data = generateMinuteData(stock);
      cache[stock.fullCode] = data;
      const startIdx = Math.floor(data.length * 0.3);
      indexMap[stock.fullCode] = startIdx;
      const current = data[startIdx];
      prices[stock.fullCode] = current.price;
      changes[stock.fullCode] = ((current.price - stock.preClose) / stock.preClose) * 100;
    });

    intradayCacheRef.current = cache;
    priceIndexRef.current = indexMap;
    setCurrentPrices(prices);
    setCurrentChanges(changes);
    setAlerts([]);
    setTotalAlertCount(0);
    lastAlertTimeRef.current = {};

    if (pool.length > 0) {
      const first = pool[0];
      setSelectedStock(first);
      updateIntradayView(first);
    }

    setRefreshing(false);
  }, [updateIntradayView]);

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
        setStockPool(prev => {
          if (prev.some(s => s.fullCode === fullCode)) return prev;
          const newStock: StockPoolItem = {
            code,
            name,
            market: mkt,
            fullCode,
            price: 0,
            change: 0,
            changePercent: 0,
            preClose: 0,
            avgAmount5d: 0,
            avgAmplitude5d: 0,
            high5d: 0,
            low5d: 0,
            high52w: 0,
            low52w: 0,
            themes: [],
            todayHigh: 0,
            todayLow: 0,
            todayOpen: 0,
            todayAmount: 0,
            turnoverRate: 0,
            updateTime: new Date().toISOString(),
            lowBuyLower: 0,
            lowBuyUpper: 0,
            highSellLower: 0,
            highSellUpper: 0,
            lowBuyZone: [0, 0],
            highSellZone: [0, 0],
          };
          return [...prev, newStock];
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  // 从监控池移除股票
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
