'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlertItem, MinuteDataPoint, StockPoolItem, SearchResult, MarketStatus } from '@/types/stock';
import { DEFAULT_MONITOR_SETTINGS, getMarketStatus, getMarketStatusLabel, isOpeningNoise, isTradingTime, type MonitorSettings } from '@/lib/monitor-api';

interface PoolRecord { fullCode: string; code: string; name: string; market: string }
interface SignalResponse {
  success: boolean;
  error?: string;
  data?: { sleeping: boolean; reason?: string; marketStatus: MarketStatus; pool: StockPoolItem[]; alerts: AlertItem[]; errors: string[]; dingtalkConfigured: boolean };
}

function emptyPoolItem(stock: PoolRecord): StockPoolItem {
  return { ...stock, price: 0, change: 0, changePercent: 0, preClose: 0, todayHigh: 0, todayLow: 0, todayOpen: 0, todayAmount: 0, turnoverRate: 0, vwap: 0, updateTime: '', themes: [] };
}

function playAlertSound() {
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.frequency.value = 740; gain.gain.setValueAtTime(0.08, context.currentTime);
    oscillator.start(); oscillator.stop(context.currentTime + 0.16);
    oscillator.onended = () => { void context.close(); };
  } catch { /* 浏览器不支持声音时仅保留页面和系统通知 */ }
}

export function useMonitor() {
  const [stockPool, setStockPool] = useState<StockPoolItem[]>([]);
  const [selectedStock, setSelectedStock] = useState<StockPoolItem | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [totalAlertCount, setTotalAlertCount] = useState(0);
  const [intradayData, setIntradayData] = useState<MinuteDataPoint[]>([]);
  const [intradayPreClose, setIntradayPreClose] = useState(0);
  const [monitoring, setMonitoring] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notificationEnabled, setNotificationEnabled] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [settings, setSettings] = useState<MonitorSettings>(DEFAULT_MONITOR_SETTINGS);
  const [marketStatus, setMarketStatus] = useState<MarketStatus>(getMarketStatus());
  const [sleepReason, setSleepReason] = useState(getMarketStatusLabel(getMarketStatus()));
  const [dingtalkConfigured, setDingtalkConfigured] = useState(false);
  const [error, setError] = useState('');
  const poolRef = useRef<StockPoolItem[]>([]);
  const settingsRef = useRef(settings);
  const seenAlertIds = useRef(new Set<string>());

  useEffect(() => { poolRef.current = stockPool; }, [stockPool]);
  useEffect(() => { settingsRef.current = settings; }, [settings]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem('stockai-monitor-settings');
        if (saved) setSettings({ ...DEFAULT_MONITOR_SETTINGS, ...JSON.parse(saved) as Partial<MonitorSettings> });
      } catch { /* 使用默认设置 */ }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const updateSettings = useCallback((patch: Partial<MonitorSettings>) => {
    setSettings((previous) => {
      const next = { ...previous, ...patch };
      localStorage.setItem('stockai-monitor-settings', JSON.stringify(next));
      return next;
    });
  }, []);

  const loadPool = useCallback(async (): Promise<StockPoolItem[]> => {
    const response = await fetch('/api/monitor/stocks', { cache: 'no-store' });
    const json = await response.json() as { success: boolean; data?: PoolRecord[]; error?: string };
    if (!response.ok || !json.success || !json.data) throw new Error(json.error || '股票池读取失败');
    const pool = json.data.map(emptyPoolItem);
    poolRef.current = pool;
    setStockPool(pool);
    setSelectedStock((previous) => pool.find((item) => item.fullCode === previous?.fullCode) || pool[0] || null);
    return pool;
  }, []);

  const refreshStockPool = useCallback(async () => {
    setRefreshing(true); setError('');
    try {
      const pool = await loadPool();
      if (!pool.length) return;
      const response = await fetch(`/api/stock/quotes?codes=${encodeURIComponent(pool.map((item) => item.fullCode).join(','))}`, { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: StockPoolItem[]; error?: string; errors?: string[] };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '真实行情刷新失败');
      const merged = pool.map((item) => {
        const quote = json.data?.find((entry) => entry.fullCode === item.fullCode);
        return quote ? { ...item, ...quote, themes: [] } : item;
      });
      poolRef.current = merged; setStockPool(merged);
      setSelectedStock((previous) => merged.find((item) => item.fullCode === previous?.fullCode) || merged[0] || null);
      if (json.errors?.length) setError(json.errors.join('；'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '股票池刷新失败');
    } finally { setRefreshing(false); }
  }, [loadPool]);

  const processAlerts = useCallback((incoming: AlertItem[]) => {
    const fresh = incoming.filter((alert) => !seenAlertIds.current.has(alert.id));
    if (!fresh.length) return;
    fresh.forEach((alert) => seenAlertIds.current.add(alert.id));
    setAlerts((previous) => [...fresh, ...previous].slice(0, 100));
    setTotalAlertCount((previous) => previous + fresh.length);
    if (soundEnabled) playAlertSound();
    if (notificationEnabled && 'Notification' in window && Notification.permission === 'granted') {
      fresh.forEach((alert) => new Notification(`${alert.name} · ${alert.typeLabel}`, { body: `现价 ${alert.price.toFixed(2)}，VWAP 偏离 ${alert.deviation.toFixed(2)}%` }));
    }
  }, [notificationEnabled, soundEnabled]);

  const pollSignals = useCallback(async () => {
    const status = getMarketStatus();
    setMarketStatus(status);
    if (!isTradingTime() || isOpeningNoise()) {
      setSleepReason(isOpeningNoise() ? '09:30-09:35 开盘杂波屏蔽中' : getMarketStatusLabel(status));
      return;
    }
    if (!poolRef.current.length) return;
    try {
      const response = await fetch('/api/monitor/signals', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stocks: poolRef.current, settings: settingsRef.current }),
      });
      const json = await response.json() as SignalResponse;
      if (!json.data) throw new Error(json.error || '监控信号请求失败');
      setDingtalkConfigured(json.data.dingtalkConfigured);
      if (json.data.sleeping) { setSleepReason(json.data.reason || '休眠'); return; }
      setSleepReason('每分钟检测');
      if (json.data.pool.length) {
        setStockPool((previous) => previous.map((item) => json.data?.pool.find((quote) => quote.fullCode === item.fullCode) || item));
        setSelectedStock((previous) => previous ? json.data?.pool.find((quote) => quote.fullCode === previous.fullCode) || previous : null);
      }
      processAlerts(json.data.alerts);
      const messages = [...json.data.errors, ...(json.error ? [json.error] : [])];
      setError(messages.join('；'));
    } catch (reason) { setError(reason instanceof Error ? reason.message : '监控信号请求失败'); }
  }, [processAlerts]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadPool().catch((reason: unknown) => setError(reason instanceof Error ? reason.message : '股票池读取失败')); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadPool]);

  useEffect(() => {
    if (!monitoring) return;
    const start = window.setTimeout(() => { void pollSignals(); }, 0);
    const interval = window.setInterval(() => { void pollSignals(); }, 60_000);
    return () => { window.clearTimeout(start); window.clearInterval(interval); };
  }, [monitoring, pollSignals]);

  useEffect(() => {
    if (!selectedStock || !isTradingTime() || isOpeningNoise()) { setIntradayData([]); return; }
    let cancelled = false;
    void fetch(`/api/real/kline?code=${selectedStock.fullCode}&period=minute`).then(async (response) => {
      const json = await response.json() as { success: boolean; data?: { kline: MinuteDataPoint[]; preClose: number }; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '分时行情获取失败');
      if (!cancelled) { setIntradayData(json.data.kline); setIntradayPreClose(json.data.preClose); }
    }).catch((reason: unknown) => { if (!cancelled) setError(reason instanceof Error ? reason.message : '分时行情获取失败'); });
    return () => { cancelled = true; };
  }, [selectedStock?.fullCode, selectedStock?.preClose]);

  const addStock = useCallback(async (code: string, name: string, market: string) => {
    const fullCode = `${market}${code}`;
    const response = await fetch('/api/monitor/stocks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullCode, name }) });
    const json = await response.json() as { success: boolean; error?: string };
    if (!response.ok || !json.success) throw new Error(json.error || '添加失败');
    await loadPool();
  }, [loadPool]);

  const removeStock = useCallback(async (fullCode: string) => {
    const response = await fetch(`/api/monitor/stocks?fullCode=${encodeURIComponent(fullCode)}`, { method: 'DELETE' });
    const json = await response.json() as { success: boolean; error?: string };
    if (!response.ok || !json.success) throw new Error(json.error || '删除失败');
    await loadPool();
  }, [loadPool]);

  const toggleNotification = useCallback(async () => {
    if (!notificationEnabled && 'Notification' in window && Notification.permission !== 'granted') {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') { setError('浏览器通知权限未开启'); return; }
    }
    setNotificationEnabled((previous) => !previous);
  }, [notificationEnabled]);

  const currentPrices = Object.fromEntries(stockPool.map((item) => [item.fullCode, item.price]));
  const currentChanges = Object.fromEntries(stockPool.map((item) => [item.fullCode, item.changePercent]));
  const vwap = selectedStock?.vwap || 0;
  const lowBuyZone: [number, number] = [vwap * (1 + settings.lowDeviation / 100), vwap];
  const highSellZone: [number, number] = [vwap, vwap * (1 + settings.highDeviation / 100)];

  return {
    stockPool, selectedStock, currentPrices, currentChanges, alerts, totalAlertCount,
    intradayData, intradayPreClose, lowBuyZone, highSellZone,
    marketOpen: isTradingTime() && !isOpeningNoise(), marketStatus, sleepReason,
    monitoring, refreshing, notificationEnabled, soundEnabled, settings, dingtalkConfigured, error,
    setSelectedStock, refreshStockPool, toggleMonitoring: () => setMonitoring((value) => !value),
    toggleNotification, toggleSound: () => setSoundEnabled((value) => !value),
    updateSettings, addStock, removeStock,
  };
}

export type { SearchResult };
