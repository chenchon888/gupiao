'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlertItem, StockPoolItem, WaveMonitorConfig } from '@/types/stock';
import { DEFAULT_MONITOR_SETTINGS, getMarketStatus, type MonitorSettings } from '@/lib/monitor-api';
import type { MonitorServerState } from '@/lib/monitor-scheduler';

interface StateResponse {
  success: boolean;
  data?: MonitorServerState;
  error?: string;
  dingtalkConfigured?: boolean;
}

interface StockFileRecord { fullCode: string; name: string; addedAt: string; wave?: WaveMonitorConfig }

function withoutQuote(record: StockFileRecord): StockPoolItem {
  return { code: record.fullCode.slice(2), market: record.fullCode.slice(0, 2), fullCode: record.fullCode, name: record.name, price: 0, change: 0, changePercent: 0, preClose: 0, todayHigh: 0, todayLow: 0, todayOpen: 0, todayAmount: 0, turnoverRate: 0, vwap: 0, updateTime: '', themes: [], wave: record.wave };
}

export function useMonitor() {
  const [state, setState] = useState<MonitorServerState | null>(null);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [pool, setPool] = useState<StockPoolItem[]>([]);
  const [settings, setSettings] = useState<MonitorSettings>(DEFAULT_MONITOR_SETTINGS);
  const [isMonitoring, setIsMonitoring] = useState(true);
  const [serverMessage, setServerMessage] = useState('正在连接服务端调度器');
  const [serverStatus, setServerStatus] = useState<MonitorServerState['lastScanStatus']>('idle');
  const [dingtalkConfigured, setDingtalkConfigured] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [browserNotify, setBrowserNotify] = useState(false);
  const [loading, setLoading] = useState(false);
  const notifiedRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const settingsRef = useRef(settings);
  const monitoringRef = useRef(isMonitoring);
  const settingsTimerRef = useRef<number | null>(null);
  settingsRef.current = settings;
  monitoringRef.current = isMonitoring;

  const applyState = useCallback((next: MonitorServerState) => {
    setState(next); setAlerts(next.alerts); setPool(next.lastPool); setSettings(next.settings);
    settingsRef.current = next.settings;
    setIsMonitoring(next.monitoring); monitoringRef.current = next.monitoring;
    setServerMessage(next.lastScanMessage); setServerStatus(next.lastScanStatus);
  }, []);

  const notifyAlerts = useCallback((items: AlertItem[]) => {
    const fresh = items.filter((item) => !notifiedRef.current.has(item.id));
    fresh.forEach((item) => notifiedRef.current.add(item.id));
    if (!initializedRef.current || !fresh.length) { initializedRef.current = true; return; }
    if (soundEnabled) {
      try {
        const context = new AudioContext();
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.connect(gain); gain.connect(context.destination);
        oscillator.frequency.value = 880; gain.gain.value = 0.06;
        oscillator.start(); oscillator.stop(context.currentTime + 0.16);
        oscillator.onended = () => { void context.close(); };
      } catch { /* 浏览器未授权音频时仅保留视觉预警 */ }
    }
    if (browserNotify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      fresh.slice(0, 3).forEach((alert) => new Notification(`${alert.typeLabel} · ${alert.name}`, { body: `${alert.price.toFixed(2)} 元，${alert.targetRange}` }));
    }
  }, [browserNotify, soundEnabled]);

  const refreshState = useCallback(async () => {
    try {
      const [response, poolResponse] = await Promise.all([
        fetch('/api/monitor/state', { cache: 'no-store' }), fetch('/api/monitor/stocks', { cache: 'no-store' }),
      ]);
      const json = await response.json() as StateResponse;
      const poolJson = await poolResponse.json() as { success: boolean; data?: StockFileRecord[]; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '读取服务端监控状态失败');
      if (!poolResponse.ok || !poolJson.success || !poolJson.data) throw new Error(poolJson.error || '读取服务端股票池失败');
      applyState(json.data);
      const liveQuotes = new Map(json.data.lastPool.map((stock) => [stock.fullCode, stock]));
      setPool(poolJson.data.map((stock) => liveQuotes.get(stock.fullCode) || withoutQuote(stock)));
      setDingtalkConfigured(Boolean(json.dingtalkConfigured)); notifyAlerts(json.data.alerts);
    } catch (error) {
      setServerStatus('error'); setServerMessage(error instanceof Error ? error.message : '服务端连接失败');
    }
  }, [applyState, notifyAlerts]);

  useEffect(() => {
    void refreshState();
    const timer = window.setInterval(() => { void refreshState(); }, 10_000);
    return () => {
      window.clearInterval(timer);
      if (settingsTimerRef.current !== null) window.clearTimeout(settingsTimerRef.current);
    };
  }, [refreshState]);

  const saveConfig = useCallback(async (input: { monitoring?: boolean; settings?: Partial<MonitorSettings>; clearAlerts?: boolean }) => {
    const response = await fetch('/api/monitor/state', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input),
    });
    const json = await response.json() as StateResponse;
    if (!response.ok || !json.success || !json.data) throw new Error(json.error || '保存服务端配置失败');
    applyState(json.data);
  }, [applyState]);

  const updateSettings = useCallback((patch: Partial<MonitorSettings>) => {
    const next = { ...settingsRef.current, ...patch };
    settingsRef.current = next; setSettings(next);
    if (settingsTimerRef.current !== null) window.clearTimeout(settingsTimerRef.current);
    settingsTimerRef.current = window.setTimeout(() => {
      void saveConfig({ settings: settingsRef.current }).catch((error: unknown) => setServerMessage(error instanceof Error ? error.message : '配置保存失败'));
    }, 350);
  }, [saveConfig]);

  const toggleMonitoring = useCallback(async () => {
    const next = !monitoringRef.current;
    monitoringRef.current = next; setIsMonitoring(next);
    try { await saveConfig({ monitoring: next }); }
    catch (error) { setServerMessage(error instanceof Error ? error.message : '运行状态保存失败'); }
  }, [saveConfig]);

  const refreshStockPool = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/monitor/state', { method: 'POST' });
      const json = await response.json() as StateResponse;
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '手动扫描失败');
      applyState(json.data); notifyAlerts(json.data.alerts);
    } catch (error) { setServerStatus('error'); setServerMessage(error instanceof Error ? error.message : '手动扫描失败'); }
    finally { setLoading(false); }
  }, [applyState, notifyAlerts]);

  const addStock = useCallback(async (code: string, name: string, market: string) => {
    const response = await fetch('/api/monitor/stocks', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name, market }),
    });
    const json = await response.json() as { success: boolean; error?: string };
    if (!response.ok || !json.success) throw new Error(json.error || '添加监控证券失败');
    await refreshStockPool();
  }, [refreshStockPool]);

  const removeStock = useCallback(async (fullCode: string) => {
    const response = await fetch(`/api/monitor/stocks?fullCode=${encodeURIComponent(fullCode)}`, { method: 'DELETE' });
    const json = await response.json() as { success: boolean; error?: string };
    if (!response.ok || !json.success) throw new Error(json.error || '删除监控证券失败');
    await refreshState();
  }, [refreshState]);

  const updateWave = useCallback(async (fullCode: string, wave: WaveMonitorConfig) => {
    const response = await fetch('/api/monitor/stocks', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullCode, wave }) });
    const json = await response.json() as { success: boolean; error?: string };
    if (!response.ok || !json.success) throw new Error(json.error || '波段配置保存失败');
    await refreshState();
  }, [refreshState]);

  const toggleBrowserNotify = useCallback(async () => {
    if (!browserNotify && typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission();
    setBrowserNotify((value) => !value);
  }, [browserNotify]);

  return {
    alerts, pool, settings, isMonitoring, monitoring: isMonitoring,
    lastUpdate: state?.lastScanAt || '', soundEnabled, browserNotify,
    loading, running: loading || serverStatus === 'running',
    serverMessage, sleepReason: serverMessage, serverStatus,
    marketStatus: getMarketStatus(), errors: state?.lastErrors || [],
    scannedCount: state?.lastScannedCount || 0, totalAlertCount: alerts.length,
    error: serverStatus === 'error' ? serverMessage : '', dingtalkConfigured,
    refreshStockPool, refreshQuotes: refreshStockPool, updateSettings,
    toggleMonitoring, toggleSound: () => setSoundEnabled((value) => !value),
    toggleNotification: toggleBrowserNotify, toggleBrowserNotify,
    addStock, removeStock, updateWave,
    clearAlerts: async () => { await saveConfig({ clearAlerts: true }); },
  };
}
