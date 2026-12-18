'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode, SetStateAction } from 'react';
import Link from 'next/link';
import {
  Activity, AlertTriangle, ArrowUpRight, BarChart3, Bell, CalendarDays, CheckCircle2,
  ChevronRight, CircleHelp, Clock3, FileText, Globe2, LineChart, Loader2, Radio,
  RefreshCw, ShieldAlert, Target, WalletCards, Zap,
} from 'lucide-react';
import AppLayout from '@/components/app-layout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { isAShareTradingDay, shanghaiDateKey } from '@/lib/a-share';
import type { HoldingRecord, HoldingsSummary } from '@/lib/holdings-store';
import type { FeePreset } from '@/lib/sim-trading-core';
import { calculateFees } from '@/lib/sim-trading-core';
import type { AlertItem, MarketEvent } from '@/types/stock';
import type { MarketSentiment } from '@/lib/market-sentiment';
import type { AuctionWatchItem } from '@/lib/auction-watch';
import type { ReportArchiveItem } from '@/lib/report-archive';
import type { StrategyTrackRecord, StrategyTrackSummary } from '@/lib/strategy-tracker';

interface Loadable<T> {
  data: T | null;
  error: string;
  loading: boolean;
}

interface HoldingsResponse {
  records: HoldingRecord[];
  summary: HoldingsSummary;
}

interface HoldingsRiskResponse extends HoldingsResponse {
  checked?: number;
  hits?: unknown[];
  errors?: string[];
}

interface MonitorState {
  monitoring: boolean;
  startedAt: string | null;
  lastScanAt: string | null;
  lastScanStatus: 'idle' | 'running' | 'success' | 'error' | 'sleeping';
  lastScanMessage: string;
  lastTaskMessage: string;
  taskRuns: Record<string, string>;
  alerts: AlertItem[];
}

interface TrackerResponse {
  records: StrategyTrackRecord[];
  summaries: StrategyTrackSummary[];
  total: number;
}

interface UsIndex {
  name: string;
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  trend: 'up' | 'down' | 'flat';
}

interface UsMarketResponse {
  indices: UsIndex[];
  hotStocks: UsIndex[];
  summary: string;
  date: string;
  updateTime: string;
}

const EMPTY_SUMMARY: HoldingsSummary = {
  count: 0, totalMarketValue: 0, totalNetProfit: 0, totalNetProfitPercent: 0,
  green: 0, yellow: 0, red: 0, unpriced: 0,
};

const SENTIMENT_META = {
  red: { label: '偏弱', dot: 'bg-red-500', text: 'text-red-500', border: 'border-red-500/30' },
  yellow: { label: '分歧', dot: 'bg-amber-500', text: 'text-amber-500', border: 'border-amber-500/30' },
  green: { label: '偏强', dot: 'bg-emerald-500', text: 'text-emerald-500', border: 'border-emerald-500/30' },
};

const SCAN_STATUS_LABEL: Record<MonitorState['lastScanStatus'], string> = {
  idle: '等待扫描',
  running: '扫描中',
  success: '正常',
  error: '扫描异常',
  sleeping: '非交易时段',
};

const TIMELINE = [
  { key: 'heartbeat', label: '哨兵心跳', time: '09:15', minutes: 555, taskKey: 'heartbeat' },
  { key: 'auction', label: '集合竞价', time: '09:25', minutes: 565, taskKey: 'auction' },
  { key: 'holdings-risk-noon', label: '午间公告', time: '12:05', minutes: 725, taskKey: 'holdings-risk-noon' },
  { key: 'tail-report', label: '尾盘战报', time: '14:35', minutes: 875, taskKey: 'tail-report' },
  { key: 'ma-confirm', label: '均线确认', time: '14:40', minutes: 880, taskKey: '' },
  { key: 'close-report', label: '盘后复盘', time: '15:05', minutes: 905, taskKey: 'close-report' },
  { key: 'strategy-settle', label: '胜率结算', time: '15:10', minutes: 910, taskKey: 'strategy-settle' },
];

type Phase = 'pre' | 'intraday' | 'post';
type FocusKey = 'yellow' | 'auction' | 'report' | 'green';

interface Economics {
  totalCost: number;
  breakEven: number;
  netProfit: number;
  netPercent: number;
}

function pendingState<T>(): Loadable<T> {
  return { data: null, error: '', loading: true };
}

async function fetchJson<T>(url: string, signal: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15_000);
  const abort = () => controller.abort();
  signal.addEventListener('abort', abort);
  try {
    const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
    const json = await response.json() as { success?: boolean; data?: T; error?: string };
    if (!response.ok || !json.success || json.data === undefined) throw new Error(json.error || `请求失败（HTTP ${response.status}）`);
    return json.data;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', abort);
  }
}

function money(value: number, digits = 2): string {
  if (Math.abs(value) >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿`;
  if (Math.abs(value) >= 10_000) return `${(value / 10_000).toFixed(2)} 万`;
  return value.toFixed(digits);
}

function percent(value: number | undefined | null): string {
  if (value === undefined || value === null || !Number.isFinite(value)) return '--';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function beijingClock(date: Date): { minutes: number; label: string; monthDay: string } {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value || '00';
  const hour = get('hour');
  const minute = get('minute');
  const month = get('month');
  const day = get('day');
  return {
    minutes: Number(hour) * 60 + Number(minute),
    label: `${hour}:${minute}`,
    monthDay: `${Number(month)}月${Number(day)}日`,
  };
}

function formatClock(value: string | null | undefined): string {
  if (!value) return '--';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '--';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}

function formatDateTime(value: string | null | undefined): string {
  if (!value) return '--';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '--';
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}

function holdingTotalCost(record: HoldingRecord): number {
  const gross = record.costPrice * record.quantity;
  const buyFees = record.costMode === 'trade' ? calculateFees(gross, 'BUY', record.feePreset as FeePreset).total : 0;
  return gross + buyFees;
}

function holdingBreakEven(record: HoldingRecord): number | null {
  const quantity = Math.floor(record.quantity);
  if (!(record.costPrice > 0) || !(quantity > 0)) return null;
  const totalCost = holdingTotalCost(record);
  let breakEven = record.costPrice;
  for (let index = 0; index < 10; index += 1) {
    breakEven = (totalCost + calculateFees(breakEven * quantity, 'SELL', record.feePreset as FeePreset).total) / quantity;
  }
  return breakEven;
}

function holdingLowerPrice(record: HoldingRecord): number | null {
  const configured = record.lastLowerPrice && record.lastLowerPrice > 0 ? record.lastLowerPrice : record.lowerPrice;
  if (configured && configured > 0) return configured;
  const breakEven = holdingBreakEven(record);
  if (!breakEven) return null;
  const lowerPercent = Math.min(-0.1, Math.max(-50, record.lowerPercent));
  return breakEven * (1 + lowerPercent / 100);
}

function holdingEconomicsAt(record: HoldingRecord, price: number): Economics | null {
  const quantity = Math.floor(record.quantity);
  if (!(price > 0) || !(quantity > 0)) return null;
  const totalCost = holdingTotalCost(record);
  const fees = calculateFees(price * quantity, 'SELL', record.feePreset as FeePreset).total;
  const netProfit = price * quantity - fees - totalCost;
  return {
    totalCost,
    breakEven: holdingBreakEven(record) || record.costPrice,
    netProfit,
    netPercent: totalCost > 0 ? (netProfit / totalCost) * 100 : 0,
  };
}

function holdingMarketValue(record: HoldingRecord): number {
  if (Number.isFinite(record.lastMarketValue)) return record.lastMarketValue || 0;
  if (record.lastPrice && record.lastPrice > 0) return record.lastPrice * record.quantity;
  return record.costPrice * record.quantity;
}

function distanceToLower(record: HoldingRecord): number | null {
  const lower = holdingLowerPrice(record);
  const current = record.lastPrice;
  if (!lower || !current || lower <= 0 || current <= 0) return null;
  return ((current - lower) / lower) * 100;
}

function netClass(value: number): string {
  return value >= 0 ? 'text-red-500' : 'text-green-500';
}

function InlineError({ message }: { message: string }) {
  return <div className="flex items-start gap-1.5 text-[11px] text-amber-500"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{message}</div>;
}

function EmptyLine({ children }: { children: ReactNode }) {
  return <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">{children}</div>;
}

function Panel({ tone, title, subtitle, badge, children }: {
  tone: 'red' | 'yellow' | 'green' | 'neutral';
  title: string;
  subtitle?: string;
  badge?: string;
  children: ReactNode;
}) {
  const style = {
    red: 'border-red-500/35',
    yellow: 'border-amber-500/30',
    green: 'border-emerald-500/30',
    neutral: 'border-border',
  }[tone];
  const titleStyle = {
    red: 'text-red-500',
    yellow: 'text-amber-500',
    green: 'text-emerald-500',
    neutral: 'text-foreground',
  }[tone];
  return (
    <Card className={cn('overflow-hidden', style)}>
      <CardHeader className="border-b border-border/60 px-3 py-2">
        <CardTitle className={cn('flex flex-wrap items-center justify-between gap-2 text-sm', titleStyle)}>
          <span className="flex items-center gap-2">{title}{subtitle && <span className="text-[10px] font-normal text-muted-foreground">{subtitle}</span>}</span>
          {badge && <Badge variant="outline" className="text-[10px] tabular-nums">{badge}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 p-3">{children}</CardContent>
    </Card>
  );
}

export default function ActionCenterPage() {
  const [now, setNow] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [holdings, setHoldings] = useState<Loadable<HoldingsResponse>>(() => pendingState());
  const [sentiment, setSentiment] = useState<Loadable<MarketSentiment>>(() => pendingState());
  const [monitor, setMonitor] = useState<Loadable<MonitorState>>(() => pendingState());
  const [auction, setAuction] = useState<Loadable<AuctionWatchItem[]>>(() => pendingState());
  const [tracker, setTracker] = useState<Loadable<TrackerResponse>>(() => pendingState());
  const [usMarket, setUsMarket] = useState<Loadable<UsMarketResponse>>(() => pendingState());
  const [events, setEvents] = useState<Loadable<MarketEvent[]>>(() => pendingState());
  const [archive, setArchive] = useState<Loadable<ReportArchiveItem[]>>(() => pendingState());
  const [actionBusy, setActionBusy] = useState('');
  const [actionNotice, setActionNotice] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const sequenceRef = useRef(0);

  useEffect(() => {
    setNow(new Date());
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const loadOne = useCallback(async <T,>(url: string, setter: (value: SetStateAction<Loadable<T>>) => void, signal: AbortSignal) => {
    setter((previous) => ({ ...previous, loading: true, error: '' }));
    try {
      const data = await fetchJson<T>(url, signal);
      if (!signal.aborted) setter({ data, error: '', loading: false });
    } catch (reason) {
      if (signal.aborted) return;
      const message = reason instanceof Error
        ? (reason.name === 'AbortError' ? '请求超时，请稍后刷新' : reason.message)
        : '数据读取失败';
      setter((previous) => ({ ...previous, error: message, loading: false }));
    }
  }, []);

  const loadAll = useCallback(async () => {
    const sequence = sequenceRef.current + 1;
    sequenceRef.current = sequence;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRefreshing(true);
    await Promise.allSettled([
      loadOne<HoldingsResponse>('/api/holdings', setHoldings, controller.signal),
      loadOne<MarketSentiment>('/api/market/sentiment', setSentiment, controller.signal),
      loadOne<MonitorState>('/api/monitor/state', setMonitor, controller.signal),
      loadOne<AuctionWatchItem[]>('/api/auction-watch', setAuction, controller.signal),
      loadOne<TrackerResponse>('/api/strategy-tracker', setTracker, controller.signal),
      loadOne<UsMarketResponse>('/api/us-market/summary', setUsMarket, controller.signal),
      loadOne<MarketEvent[]>('/api/events', setEvents, controller.signal),
      loadOne<ReportArchiveItem[]>('/api/report-archive', setArchive, controller.signal),
    ]);
    if (sequenceRef.current === sequence) setRefreshing(false);
  }, [loadOne]);

  useEffect(() => {
    void loadAll();
    return () => controllerRef.current?.abort();
  }, [loadAll]);

  const records = holdings.data?.records ?? [];
  const summary = holdings.data?.summary ?? EMPTY_SUMMARY;
  const clock = now ? beijingClock(now) : null;
  const todayKey = now ? shanghaiDateKey(now) : '';
  const phase: Phase = clock ? (clock.minutes < 570 ? 'pre' : clock.minutes <= 900 ? 'intraday' : 'post') : 'pre';
  const tradingDay = now ? isAShareTradingDay(now) : true;

  const totalCost = useMemo(() => records.reduce((sum, record) => sum + holdingTotalCost(record), 0), [records]);
  const maxTotalLoss = useMemo(() => records.reduce((sum, record) => {
    const lower = holdingLowerPrice(record);
    if (!lower) return sum;
    const economics = holdingEconomicsAt(record, lower);
    return sum + (economics?.netProfit || 0);
  }, 0), [records]);
  const maxLossPercent = totalCost > 0 ? (maxTotalLoss / totalCost) * 100 : 0;
  const lockedValue = records.filter((record) => record.lastT1Available === false).reduce((sum, record) => sum + holdingMarketValue(record), 0);
  const sellableValue = records.filter((record) => record.lastT1Available === true).reduce((sum, record) => sum + holdingMarketValue(record), 0);
  const pendingT1 = records.filter((record) => record.lastT1Available === undefined).length;

  const redHoldings = records.filter((record) => record.lastStatus === 'red');
  const nearLowerHoldings = records.filter((record) => {
    if (record.lastStatus === 'red') return false;
    const distance = distanceToLower(record);
    return distance !== null && distance < 1;
  });
  const redItems = useMemo(() => {
    const seen = new Set<string>();
    return [...redHoldings, ...nearLowerHoldings].filter((record) => {
      if (seen.has(record.id)) return false;
      seen.add(record.id);
      return true;
    });
  }, [redHoldings, nearLowerHoldings]);
  const yellowHoldings = records.filter((record) => record.lastStatus === 'yellow');
  const greenHoldings = records.filter((record) => record.lastStatus === 'green');
  const greenProfit = greenHoldings.reduce((sum, record) => sum + (record.lastNetProfit || 0), 0);

  const auctionItems = auction.data ?? [];
  const monitorAlerts = [...(monitor.data?.alerts ?? [])].sort((a, b) => b.timestamp - a.timestamp).slice(0, 5);
  const trackerRecords = tracker.data?.records ?? [];
  const trackerSummaries = tracker.data?.summaries ?? [];
  const latestTracker = trackerRecords[0];
  const todayEvents = useMemo(() => {
    if (!clock) return [];
    return (events.data ?? []).filter((event) => event.date === clock.monthDay);
  }, [events.data, clock]);
  const importantEventCount = todayEvents.filter((event) => event.tags?.includes('重要')).length;

  const maConfirmAt = useMemo(() => {
    if (!now) return '';
    return records.map((record) => record.lastEvaluatedAt).filter((value): value is string => {
      if (!value) return false;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime()) || shanghaiDateKey(date) !== todayKey) return false;
      const minutes = beijingClock(date).minutes;
      return minutes >= 880 && minutes <= 900;
    }).sort().at(-1) || '';
  }, [records, now, todayKey]);

  const timeline = TIMELINE.map((node) => {
    const runAt = node.key === 'ma-confirm'
      ? maConfirmAt
      : (monitor.data?.taskRuns[`${todayKey}:${node.taskKey}`] || '');
    const failed = Boolean(runAt && node.taskKey && monitor.data?.lastTaskMessage.startsWith(`${node.taskKey} 执行失败`));
    const near = Boolean(clock && Math.abs(clock.minutes - node.minutes) <= 10);
    const passed = Boolean(clock && clock.minutes > node.minutes + 6);
    return { ...node, runAt, failed, near, passed };
  });

  const latestReport = useMemo(() => {
    const items = archive.data ?? [];
    return items.find((item) => item.type === 'close-report' || item.type === 'tail-report')
      || items[0]
      || null;
  }, [archive.data]);

  const runHoldingRisk = async () => {
    setActionBusy('risk');
    setActionNotice(null);
    try {
      const response = await fetch('/api/holdings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'risk' }),
      });
      const json = await response.json() as { success: boolean; data?: HoldingsRiskResponse; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '公告检测失败');
      setHoldings({ data: { records: json.data.records, summary: json.data.summary }, error: '', loading: false });
      setActionNotice({
        kind: 'ok',
        text: `公告关键词检测完成：检查 ${json.data.checked || 0} 只，命中 ${json.data.hits?.length || 0} 只${json.data.errors?.length ? `，${json.data.errors.length} 项失败` : ''}`,
      });
    } catch (reason) {
      setActionNotice({ kind: 'error', text: reason instanceof Error ? reason.message : '公告检测失败' });
    } finally {
      setActionBusy('');
    }
  };

  const runTrackerSettle = async () => {
    setActionBusy('settle');
    setActionNotice(null);
    try {
      const response = await fetch('/api/strategy-tracker', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'settle' }),
      });
      const json = await response.json() as { success: boolean; data?: TrackerResponse; changed?: number; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '策略结算失败');
      setTracker({ data: json.data, error: '', loading: false });
      setActionNotice({ kind: 'ok', text: `策略前向结算完成，更新 ${json.changed || 0} 条记录` });
    } catch (reason) {
      setActionNotice({ kind: 'error', text: reason instanceof Error ? reason.message : '策略结算失败' });
    } finally {
      setActionBusy('');
    }
  };

  const focusOrder: FocusKey[] = phase === 'pre'
    ? ['auction', 'yellow', 'report', 'green']
    : phase === 'intraday'
      ? ['yellow', 'auction', 'report', 'green']
      : ['report', 'green', 'yellow', 'auction'];

  const blocks: Record<FocusKey, ReactNode> = {
    yellow: (
      <Panel
        key="yellow"
        tone="yellow"
        title="需要观察"
        subtitle="黄灯持仓 · 盘中异动"
        badge={`${yellowHoldings.length + monitorAlerts.length} 项`}
      >
        {holdings.error && <InlineError message={`持仓读取失败：${holdings.error}`} />}
        {monitor.error && <InlineError message={`监控状态读取失败：${monitor.error}`} />}
        {holdings.loading && !records.length && <EmptyLine><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />正在读取持仓诊断</EmptyLine>}
        {yellowHoldings.map((record) => (
          <Link key={record.id} href="/holdings" className="block rounded-md border border-amber-500/20 bg-amber-500/[0.03] px-2.5 py-2 transition-colors hover:border-amber-500/50">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium">{record.name}<span className="ml-1 font-mono text-[10px] text-muted-foreground">{record.code}</span></span>
              <span className="font-mono tabular-nums">{record.lastPrice ? `¥${record.lastPrice.toFixed(3)}` : '--'}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
              {(record.lastReasons || []).slice(0, 2).map((reason) => <span key={reason} className="rounded border border-amber-500/30 px-1.5 py-0.5 text-amber-500">{reason}</span>)}
              <span className={cn('ml-auto tabular-nums', netClass(record.lastNetProfit || 0))}>净盈亏 {record.lastNetProfit === undefined ? '--' : `¥${money(record.lastNetProfit)}`}</span>
            </div>
          </Link>
        ))}
        {monitorAlerts.length > 0 && <div className="pt-1 text-[10px] font-medium text-muted-foreground">最近 5 条盘中异动</div>}
        {monitorAlerts.map((alert) => (
          <Link key={alert.id} href="/monitor" className="flex items-center justify-between gap-2 rounded-md border border-border/70 px-2.5 py-1.5 text-[11px] transition-colors hover:border-amber-500/50">
            <span className="min-w-0"><span className="font-medium">{alert.name}</span><span className="ml-1 text-amber-500">{alert.typeLabel}</span><span className="ml-1 text-muted-foreground">{alert.targetRange}</span></span>
            <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">{alert.timestampStr || formatDateTime(new Date(alert.timestamp).toISOString())}</span>
          </Link>
        ))}
        {!holdings.loading && yellowHoldings.length === 0 && monitorAlerts.length === 0 && !holdings.error && !monitor.error && <EmptyLine>暂无黄灯持仓或盘中异动信号。</EmptyLine>}
      </Panel>
    ),
    auction: (
      <Panel key="auction" tone="yellow" title="次日观察池" subtitle="竞价确认前不追高" badge={`${auctionItems.length} 只`}>
        {auction.error && <InlineError message={`观察池读取失败：${auction.error}`} />}
        {auction.loading && !auctionItems.length && <EmptyLine><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />正在读取观察池</EmptyLine>}
        {auctionItems.slice(0, 6).map((item) => (
          <Link key={item.fullCode} href="/monitor" className="flex items-center justify-between gap-2 rounded-md border border-border/70 px-2.5 py-1.5 text-[11px] transition-colors hover:border-primary/50">
            <span className="min-w-0"><span className="font-medium">{item.name}</span><span className="ml-1 font-mono text-[10px] text-muted-foreground">{item.code}</span></span>
            <span className="shrink-0 text-[10px] text-muted-foreground">{item.strategies.slice(0, 2).join(' · ') || item.source}</span>
          </Link>
        ))}
        {!auction.loading && auctionItems.length === 0 && !auction.error && <EmptyLine>观察池为空，盘后复盘命中标的会自动流转到这里。</EmptyLine>}
      </Panel>
    ),
    report: (
      <Panel key="report" tone="neutral" title="复盘与快捷动作" subtitle="真实归档 · 不构成投资建议" badge={latestReport ? formatDateTime(latestReport.createdAt) : '暂无归档'}>
        {archive.error && <InlineError message={`战报归档读取失败：${archive.error}`} />}
        {latestReport ? (
          <details className="group rounded-md border border-border/70 bg-muted/20">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-2.5 py-2 text-xs">
              <span className="min-w-0 truncate"><FileText className="mr-1 inline h-3.5 w-3.5 text-primary" />{latestReport.title}</span>
              <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">{formatDateTime(latestReport.createdAt)}<ChevronRight className="h-3 w-3 transition-transform group-open:rotate-90" /></span>
            </summary>
            <pre className="max-h-72 overflow-auto whitespace-pre-wrap border-t border-border/70 px-3 py-2 font-mono text-[11px] leading-5 text-muted-foreground">{latestReport.content}</pre>
          </details>
        ) : !archive.loading && <EmptyLine>暂无已归档战报，盘前心跳或盘后复盘执行后会显示在这里。</EmptyLine>}
        <div className="grid gap-2 sm:grid-cols-3">
          <Button size="sm" variant="outline" className="justify-start" onClick={() => void runHoldingRisk()} disabled={Boolean(actionBusy) || !records.length}>
            {actionBusy === 'risk' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}全台账公告检测
          </Button>
          <Button size="sm" variant="outline" className="justify-start" onClick={() => void runTrackerSettle()} disabled={Boolean(actionBusy)}>
            {actionBusy === 'settle' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Target className="h-3.5 w-3.5" />}手动结算策略追踪
          </Button>
          <Button size="sm" variant="outline" className="justify-start" asChild>
            <Link href="/holdings"><LineChart className="h-3.5 w-3.5" />个股支撑测算</Link>
          </Button>
        </div>
        {actionNotice && <div className={cn('rounded-md border px-2.5 py-1.5 text-[11px]', actionNotice.kind === 'ok' ? 'border-emerald-500/30 text-emerald-500' : 'border-red-500/30 text-red-500')}>{actionNotice.text}</div>}
      </Panel>
    ),
    green: (
      <Panel key="green" tone="green" title="正常记录" subtitle="绿灯持仓 · 策略前向样本" badge={`${greenHoldings.length} 只 / ${trackerRecords.length} 样本`}>
        {tracker.error && <InlineError message={`策略账本读取失败：${tracker.error}`} />}
        {holdings.loading && !records.length && <EmptyLine><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />正在读取持仓诊断</EmptyLine>}
        {greenHoldings.length > 0 ? (
          <details className="rounded-md border border-emerald-500/20 bg-emerald-500/[0.03]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-2.5 py-2 text-xs"><span>绿灯 {greenHoldings.length} 只，扣费后净盈亏合计 <span className={cn('font-medium tabular-nums', netClass(greenProfit))}>¥{money(greenProfit)}</span></span><ChevronRight className="h-3.5 w-3.5 text-muted-foreground" /></summary>
            <div className="space-y-1 border-t border-emerald-500/20 p-2">
              {greenHoldings.map((record) => (
                <Link key={record.id} href="/holdings" className="flex items-center justify-between gap-2 rounded px-1.5 py-1 text-[11px] hover:bg-muted/60">
                  <span>{record.name}<span className="ml-1 font-mono text-[10px] text-muted-foreground">{record.code}</span></span>
                  <span className={cn('font-mono tabular-nums', netClass(record.lastNetProfit || 0))}>{record.lastNetProfit === undefined ? '--' : `¥${money(record.lastNetProfit)} / ${percent(record.lastNetProfitPercent)}`}</span>
                </Link>
              ))}
            </div>
          </details>
        ) : !holdings.loading && <EmptyLine>暂无绿灯持仓。</EmptyLine>}
        <div className="rounded-md border border-border/70 p-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium">策略追踪账本</span>
            <span className="text-muted-foreground">{tracker.data?.total ?? trackerRecords.length} 条样本 · {trackerSummaries.filter((item) => item.samples > 0).length} 套策略</span>
          </div>
          {latestTracker ? <div className="mt-2 text-[11px] text-muted-foreground">{latestTracker.entryDate} · {latestTracker.strategyName} · {latestTracker.name}（{latestTracker.code}）· 入选价 ¥{latestTracker.entryPrice.toFixed(3)}</div> : !tracker.loading && <div className="mt-2 text-[11px] text-muted-foreground">暂无策略样本，点击上方“手动结算”只会按真实日 K 补算已有记录。</div>}
          {trackerSummaries.filter((item) => item.samples > 0).slice(0, 3).map((item) => (
            <div key={item.strategy} className="mt-1 flex items-center justify-between gap-2 text-[10px] text-muted-foreground"><span>{item.strategyName} · {item.samples} 样本</span><span className="tabular-nums">T+1 胜率 {item.t1WinRate === null ? '--' : `${item.t1WinRate.toFixed(1)}%`} · 均值 {percent(item.t1AverageReturn)}</span></div>
          ))}
        </div>
      </Panel>
    ),
  };

  return (
    <AppLayout>
      <div className="min-h-screen bg-background p-4 pt-16 md:p-6 lg:pt-6">
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground"><Radio className="h-3.5 w-3.5 text-primary" />Action Center · 北京时间 {clock?.label || '--:--'}</div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">今日行动中心</h1>
            <p className="mt-1 max-w-3xl text-xs text-muted-foreground">只读聚合持仓、调度、观察池与策略账本；每个数据源独立请求，单项失败不会阻塞其他卡片。</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void loadAll()} disabled={refreshing}><RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />刷新全部</Button>
        </header>

        <div className="space-y-3">
          <Card>
            <CardContent className="grid gap-3 p-3 lg:grid-cols-[1.45fr_1fr_1.25fr]">
              <div className={cn('rounded-md border p-3', sentiment.data ? SENTIMENT_META[sentiment.data.level].border : 'border-border')}>
                {sentiment.loading && !sentiment.data ? <div className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />读取大盘情绪</div> : sentiment.error ? <InlineError message={sentiment.error} /> : sentiment.data ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2"><span className="flex items-center gap-2 text-xs font-medium"><span className={cn('h-2.5 w-2.5 rounded-full', SENTIMENT_META[sentiment.data.level].dot)} />大盘情绪 · {SENTIMENT_META[sentiment.data.level].label}</span><span className={cn('text-[10px]', SENTIMENT_META[sentiment.data.level].text)}>{sentiment.data.message}</span></div>
                    <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
                      <div><span className="text-[10px] text-muted-foreground">{sentiment.data.indexName}</span><div className={cn('text-xl font-semibold tabular-nums', netClass(sentiment.data.indexChangePercent))}>{sentiment.data.indexPrice.toFixed(2)} <span className="text-xs">{percent(sentiment.data.indexChangePercent)}</span></div></div>
                      <div className="text-[11px] text-muted-foreground">均线/VWAP <span className={sentiment.data.aboveVwap ? 'text-red-500' : 'text-green-500'}>{sentiment.data.aboveVwap ? '指数位于分时均价上方' : '指数低于分时均价'}</span></div>
                      <div className="text-[11px] text-muted-foreground">涨跌家数 <span className="text-red-500">{sentiment.data.advanceCount}</span> / <span className="text-green-500">{sentiment.data.declineCount}</span> <span className="tabular-nums">（上涨 {sentiment.data.advanceRatio.toFixed(1)}%）</span></div>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="rounded-md border border-border p-3">
                <div className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-2 font-medium"><span className={cn('h-2.5 w-2.5 rounded-full', monitor.data?.monitoring ? 'bg-emerald-500' : monitor.error ? 'bg-red-500' : 'bg-amber-500')} />后台调度器</span><Badge variant="outline" className="text-[10px]">{monitor.error ? '未连接' : monitor.loading && !monitor.data ? '读取中' : monitor.data?.monitoring ? '监控中' : '已暂停'}</Badge></div>
                {monitor.error ? <div className="mt-2"><InlineError message={monitor.error} /></div> : <div className="mt-2 space-y-1 text-[11px] text-muted-foreground"><div>最近扫描：<span className="font-mono tabular-nums text-foreground">{monitor.data?.lastScanAt ? formatDateTime(monitor.data.lastScanAt) : '--'}</span></div><div>扫描状态：<span className={monitor.data?.lastScanStatus === 'error' ? 'text-amber-500' : 'text-foreground'}>{monitor.data ? SCAN_STATUS_LABEL[monitor.data.lastScanStatus] : '读取中'}</span></div><div className="truncate" title={monitor.data?.lastTaskMessage}>最近任务：{monitor.data?.lastTaskMessage || '--'}</div></div>}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { href: '/holdings', label: '持仓台账', icon: <WalletCards className="h-4 w-4" /> },
                  { href: '/quant', label: '量化选股', icon: <BarChart3 className="h-4 w-4" /> },
                  { href: '/monitor', label: '波段监控', icon: <Activity className="h-4 w-4" /> },
                  { href: '/notify', label: '通知设置', icon: <Bell className="h-4 w-4" /> },
                ].map((item) => <Link key={item.href} href={item.href} className="flex items-center gap-2 rounded-md border border-border/70 px-2.5 py-2 text-xs transition-colors hover:border-primary/50 hover:bg-muted/40">{item.icon}<span>{item.label}</span><ArrowUpRight className="ml-auto h-3 w-3 text-muted-foreground" /></Link>)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="grid gap-3 p-3 md:grid-cols-[2fr_1fr]">
              <Link href="/us-market" className="rounded-md border border-border/70 p-3 transition-colors hover:border-primary/50">
                <div className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-2 font-medium"><Globe2 className="h-3.5 w-3.5 text-primary" />隔夜外盘</span><span className="flex items-center gap-1 text-[10px] text-muted-foreground">{usMarket.data ? formatDateTime(usMarket.data.updateTime) : '--'}<ArrowUpRight className="h-3 w-3" /></span></div>
                {usMarket.error ? <div className="mt-2"><InlineError message={usMarket.error} /></div> : <div className="mt-2 space-y-1">{usMarket.loading && !usMarket.data ? <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />读取外盘快照</div> : <><div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{(usMarket.data?.indices ?? []).map((index) => <div key={index.symbol}><div className="text-[10px] text-muted-foreground">{index.name}</div><div className={cn('text-sm font-semibold tabular-nums', netClass(index.changePercent))}>{index.price.toFixed(2)} <span className="text-[10px]">{percent(index.changePercent)}</span></div></div>)}</div>{usMarket.data?.summary && <div className="truncate text-[10px] text-muted-foreground" title={usMarket.data.summary}>{usMarket.data.summary}</div>}</>}</div>}
              </Link>
              <Link href="/events" className="rounded-md border border-border/70 p-3 transition-colors hover:border-primary/50">
                <div className="flex items-center justify-between gap-2 text-xs"><span className="flex items-center gap-2 font-medium"><CalendarDays className="h-3.5 w-3.5 text-primary" />今日事件</span><ArrowUpRight className="h-3 w-3 text-muted-foreground" /></div>
                {events.error ? <div className="mt-2"><InlineError message={events.error} /></div> : events.loading && !events.data ? <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" />读取事件日历</div> : <div className="mt-2"><div className="text-lg font-semibold tabular-nums">{todayEvents.length} <span className="text-xs font-normal text-muted-foreground">项</span></div><div className="text-[11px] text-muted-foreground">{importantEventCount > 0 ? `${importantEventCount} 项标记重要` : '今日无标记重要的事件'} · {clock?.monthDay || '--'}</div></div>}
              </Link>
            </CardContent>
          </Card>

          <div className="grid gap-3 xl:grid-cols-[1.15fr_1fr]">
            <Card>
              <CardHeader className="border-b border-border/60 px-3 py-2"><CardTitle className="flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2"><WalletCards className="h-4 w-4 text-primary" />全仓风险敞口</span><Link href="/holdings" className="text-[10px] font-normal text-muted-foreground hover:text-primary">查看台账</Link></CardTitle></CardHeader>
              <CardContent className="space-y-3 p-3">
                {holdings.error && <InlineError message={`持仓读取失败：${holdings.error}`} />}
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <div><div className="text-[10px] text-muted-foreground">总持仓市值</div><div className="mt-1 text-lg font-semibold tabular-nums">¥{money(summary.totalMarketValue)}</div></div>
                  <div><div className="text-[10px] text-muted-foreground">扣费后净盈亏</div><div className={cn('mt-1 text-lg font-semibold tabular-nums', netClass(summary.totalNetProfit))}>¥{money(summary.totalNetProfit)}</div><div className={cn('text-[10px] tabular-nums', netClass(summary.totalNetProfit))}>{percent(summary.totalNetProfitPercent)}</div></div>
                  <div><div className="text-[10px] text-muted-foreground">全部触及下限预计最大净亏</div><div className="mt-1 text-lg font-semibold tabular-nums text-amber-500">¥{money(maxTotalLoss)}</div><div className="text-[10px] tabular-nums text-muted-foreground">占总成本 {maxLossPercent.toFixed(2)}%</div></div>
                  <div><div className="text-[10px] text-muted-foreground">今日可卖 / T+1 未可用</div><div className="mt-1 text-sm font-semibold tabular-nums">¥{money(sellableValue)} <span className="text-muted-foreground">/</span> <span className="text-amber-500">¥{money(lockedValue)}</span></div><div className="text-[10px] text-muted-foreground">{pendingT1 > 0 ? `${pendingT1} 只待诊断` : '按真实持仓日判定'}</div></div>
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2 text-[10px] text-muted-foreground"><span>最大净亏按各自下限价卖出、扣除卖出佣金/印花税/过户费估算，成本口径与台账一致。</span><span className="shrink-0 tabular-nums">成本 ¥{money(totalCost)}</span></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="border-b border-border/60 px-3 py-2"><CardTitle className="flex items-center justify-between gap-2 text-sm"><span className="flex items-center gap-2"><Clock3 className="h-4 w-4 text-primary" />今日交易节点</span><span className="text-[10px] font-normal text-muted-foreground">{tradingDay ? '北京时间' : '今日休市'}</span></CardTitle></CardHeader>
              <CardContent className="space-y-2 p-3">
                {!tradingDay && <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-[11px] text-amber-500">今日为休市日，后台定时任务不执行；节点状态按今日调度记录展示。</div>}
                <div className="overflow-x-auto pb-1">
                  <div className="flex min-w-[760px]">
                    {timeline.map((node) => {
                      const tone = node.failed ? 'text-red-500' : node.runAt ? 'text-emerald-500' : node.near ? 'text-amber-500' : 'text-muted-foreground';
                      const dot = node.failed ? 'border-red-500 bg-red-500' : node.runAt ? 'border-emerald-500 bg-emerald-500' : node.near ? 'border-amber-500 bg-amber-500' : 'border-border bg-background';
                      const label = node.failed ? '执行失败' : node.runAt ? `已运行 ${formatClock(node.runAt)}` : !tradingDay ? '休市' : node.near ? '临近/进行中' : node.passed ? '未记录' : '等待';
                      return <div key={node.key} className="relative flex-1 px-1.5 first:pl-0 last:pr-0"><div className="absolute left-0 right-0 top-[7px] h-px bg-border" /><span className={cn('relative z-10 block h-3.5 w-3.5 rounded-full border-2', dot)} /><div className={cn('mt-1.5 text-[10px] font-medium', tone)}>{node.time} {node.label}</div><div className={cn('mt-0.5 text-[9px]', tone)}>{node.failed ? <AlertTriangle className="mr-0.5 inline h-2.5 w-2.5" /> : node.runAt ? <CheckCircle2 className="mr-0.5 inline h-2.5 w-2.5" /> : null}{label}</div></div>;
                    })}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-sm font-semibold"><Zap className="h-4 w-4 text-primary" />今日待办</h2><span className="text-[10px] text-muted-foreground">{phase === 'pre' ? '盘前：外盘与观察池优先' : phase === 'intraday' ? '盘中：黄灯持仓与异动优先' : '盘后：复盘与策略样本优先'} · 红灯固定置顶</span></div>
            <Panel tone="red" title="必须处理" subtitle="红灯持仓 · 距下限不足 1.0%" badge={`${redItems.length} 项`}>
              {holdings.error && <InlineError message={`持仓读取失败：${holdings.error}`} />}
              {holdings.loading && !records.length && <EmptyLine><Loader2 className="mr-1 inline h-3 w-3 animate-spin" />正在读取持仓诊断</EmptyLine>}
              {redItems.map((record) => {
                const lower = holdingLowerPrice(record);
                const distance = distanceToLower(record);
                const reasons = [...(record.lastReasons || []), ...(record.riskTags || [])];
                return (
                  <Link key={record.id} href="/holdings" className="block rounded-md border border-red-500/30 bg-red-500/[0.04] px-2.5 py-2 transition-colors hover:border-red-500/60">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs"><span className="font-medium">{record.name}<span className="ml-1 font-mono text-[10px] text-muted-foreground">{record.code}</span></span><span className="flex items-center gap-1"><Badge variant="outline" className="border-red-500/30 text-[10px] text-red-500">{record.lastStatus === 'red' ? '阈值触发' : '临近下限'}</Badge>{distance !== null && <span className={cn('text-[10px] tabular-nums', distance < 0 ? 'text-red-500' : 'text-amber-500')}>{distance < 0 ? '已跌破' : `距下限 ${distance.toFixed(2)}%`}</span>}</span></div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted-foreground"><span>现价 <span className="font-mono tabular-nums text-foreground">{record.lastPrice ? `¥${record.lastPrice.toFixed(3)}` : '--'}</span></span><span>下限 <span className="font-mono tabular-nums text-foreground">{lower ? `¥${lower.toFixed(3)}` : '--'}</span></span><span>净盈亏 <span className={cn('font-mono tabular-nums', netClass(record.lastNetProfit || 0))}>{record.lastNetProfit === undefined ? '--' : `¥${money(record.lastNetProfit)}`}</span></span></div>
                    <div className="mt-1 flex flex-wrap gap-1">{reasons.slice(0, 3).map((reason) => <span key={reason} className="rounded border border-red-500/30 px-1.5 py-0.5 text-[10px] text-red-500">{reason}</span>)}{reasons.length > 3 && <span className="text-[10px] text-muted-foreground">+{reasons.length - 3}</span>}</div>
                    {record.lastError && <div className="mt-1 text-[10px] text-amber-500">{record.lastError}</div>}
                  </Link>
                );
              })}
              {!holdings.loading && redItems.length === 0 && !holdings.error && <EmptyLine>暂无红灯持仓，也没有现价距离下限不足 1.0% 的预警。</EmptyLine>}
            </Panel>
            {focusOrder.map((key) => blocks[key])}
          </section>

          <div className="flex items-start gap-2 rounded-md border border-border/60 px-3 py-2 text-[10px] text-muted-foreground"><CircleHelp className="mt-0.5 h-3.5 w-3.5 shrink-0" />本页所有行情、持仓、观察池、事件与策略样本均来自现有真实接口和用户设定阈值，仅用于风险提示与复盘，不构成投资建议。</div>
        </div>
      </div>
    </AppLayout>
  );
}
