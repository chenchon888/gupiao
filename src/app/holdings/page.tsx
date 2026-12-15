'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, AlertTriangle, Calculator, Copy, Download,
  CircleHelp, Loader2, Pencil, Plus, RefreshCw, ShieldAlert, Trash2, WalletCards,
} from 'lucide-react';
import { StockHeader } from '@/components/stock-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { HoldingRecord, HoldingsSummary } from '@/lib/holdings-store';
import type { SupportReport } from '@/lib/support-calc';
import { copyTextToClipboard, downloadTextFile, exportFileStamp, formatHoldingsSnapshotExport } from '@/lib/export-formatter';

interface LedgerData {
  records: HoldingRecord[];
  summary: HoldingsSummary;
}

interface EditForm {
  costPrice: string;
  quantity: string;
  buyDate: string;
  costMode: 'account' | 'trade';
  feePreset: 'low' | 'standard' | 'etf';
  lowerPercent: string;
  lowerPrice: string;
  highProfitTrigger: string;
  highDrawdownPercent: string;
  turnoverLimit: string;
  volumeMultiple: string;
  churnDrawdownPercent: string;
  staleTradingDays: string;
  staleProfitPercent: string;
}

const EMPTY_SUMMARY: HoldingsSummary = {
  count: 0, totalMarketValue: 0, totalNetProfit: 0, totalNetProfitPercent: 0,
  green: 0, yellow: 0, red: 0, unpriced: 0,
};

const STATUS_META = {
  green: { label: '状态正常', dot: 'bg-emerald-500', text: 'text-emerald-500', border: 'border-emerald-500/30' },
  yellow: { label: '偏弱观察', dot: 'bg-amber-500', text: 'text-amber-500', border: 'border-amber-500/30' },
  red: { label: '阈值触发', dot: 'bg-red-500', text: 'text-red-500', border: 'border-red-500/30' },
};

function money(value: number, digits = 2): string {
  if (Math.abs(value) >= 100_000_000) return `${(value / 100_000_000).toFixed(2)} 亿`;
  if (Math.abs(value) >= 10_000) return `${(value / 10_000).toFixed(2)} 万`;
  return value.toFixed(digits);
}

function percent(value: number | undefined): string {
  if (value === undefined || !Number.isFinite(value)) return '--';
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`;
}

function toEditForm(record: HoldingRecord): EditForm {
  return {
    costPrice: String(record.costPrice),
    quantity: String(record.quantity),
    buyDate: record.buyDate,
    costMode: record.costMode,
    feePreset: record.feePreset,
    lowerPercent: String(record.lowerPercent),
    lowerPrice: record.lowerPrice ? String(record.lowerPrice) : '',
    highProfitTrigger: String(record.highProfitTrigger),
    highDrawdownPercent: String(record.highDrawdownPercent),
    turnoverLimit: String(record.turnoverLimit),
    volumeMultiple: String(record.volumeMultiple),
    churnDrawdownPercent: String(record.churnDrawdownPercent),
    staleTradingDays: String(record.staleTradingDays),
    staleProfitPercent: String(record.staleProfitPercent),
  };
}

function ThresholdField({ label, value, onChange, suffix }: { label: string; value: string; onChange: (value: string) => void; suffix?: string }) {
  return <label className="space-y-1 text-xs"><span className="text-muted-foreground">{label}{suffix ? `（${suffix}）` : ''}</span><Input type="number" value={value} onChange={(event) => onChange(event.target.value)} className="h-8 tabular-nums" /></label>;
}

export default function HoldingsPage() {
  const [ledger, setLedger] = useState<LedgerData>({ records: [], summary: EMPTY_SUMMARY });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [code, setCode] = useState('');
  const [userCost, setUserCost] = useState('');
  const [refPrice, setRefPrice] = useState('');
  const [quantity, setQuantity] = useState('100');
  const [costMode, setCostMode] = useState<'account' | 'trade'>('account');
  const [buyDate, setBuyDate] = useState('');
  const [feePreset, setFeePreset] = useState<'low' | 'standard' | 'etf'>('low');
  const [report, setReport] = useState<SupportReport | null>(null);
  const [editing, setEditing] = useState<HoldingRecord | null>(null);
  const [editForm, setEditForm] = useState<EditForm | null>(null);

  const loadLedger = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const response = await fetch('/api/holdings', { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: LedgerData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '持仓台账读取失败');
      setLedger(json.data);
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '持仓台账读取失败');
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLedger();
    const timer = window.setInterval(() => void loadLedger(true), 60_000);
    return () => window.clearInterval(timer);
  }, [loadLedger]);

  const calculate = async () => {
    if (!code.trim()) {
      setError('请输入股票代码');
      return;
    }
    setBusy('support');
    setError('');
    setNotice('');
    try {
      const params = new URLSearchParams({ code: code.trim(), feePreset });
      if (userCost.trim()) params.set('userCost', userCost.trim());
      if (refPrice.trim()) params.set('refPrice', refPrice.trim());
      const response = await fetch(`/api/holdings/support?${params.toString()}`, { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: SupportReport; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '技术锚点测算失败');
      setReport(json.data);
      setNotice(`已完成 ${json.data.name} 真实日 K 技术锚点测算`);
    } catch (reason) {
      setReport(null);
      setError(reason instanceof Error ? reason.message : '技术锚点测算失败');
    } finally {
      setBusy('');
    }
  };

  const addFromReport = async () => {
    if (!report || !report.cost) {
      setError('请先输入我的持仓成本价并完成测算');
      return;
    }
    const quantityValue = Number(quantity);
    if (!Number.isFinite(quantityValue) || quantityValue <= 0) {
      setError('持仓股数必须大于 0');
      return;
    }
    setBusy('add');
    setError('');
    try {
      const response = await fetch('/api/holdings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add', code: report.fullCode, costPrice: report.cost.costPrice,
          quantity: quantityValue, buyDate: buyDate || undefined, costMode, feePreset,
          lowerPrice: report.referenceFloor, lowerPercent: -4.5,
        }),
      });
      const json = await response.json() as { success: boolean; data?: LedgerData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '加入持仓台账失败');
      setLedger({ records: json.data.records, summary: json.data.summary });
      setNotice(`${report.name} 已加入持仓台账${report.referenceFloor ? `，参考下限 ¥${report.referenceFloor.toFixed(3)}` : ''}`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '加入持仓台账失败');
    } finally {
      setBusy('');
    }
  };

  const runAction = async (action: 'scan' | 'risk') => {
    setBusy(action);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/holdings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }),
      });
      const json = await response.json() as { success: boolean; data?: LedgerData & { errors?: string[]; hits?: unknown[]; checked?: number }; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '任务执行失败');
      setLedger({ records: json.data.records, summary: json.data.summary });
      if (action === 'scan') {
        setNotice(`全台账真实行情诊断完成${json.data.errors?.length ? `，${json.data.errors.length} 项失败` : ''}`);
      } else {
        setNotice(`公告关键词检测完成，检查 ${json.data.checked || 0} 只，命中 ${json.data.hits?.length || 0} 只${json.data.errors?.length ? `，${json.data.errors.length} 项失败` : ''}`);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '任务执行失败');
    } finally {
      setBusy('');
    }
  };

  const openEdit = (record: HoldingRecord) => {
    setEditing(record);
    setEditForm(toEditForm(record));
  };

  const saveEdit = async () => {
    if (!editing || !editForm) return;
    setBusy(`edit:${editing.id}`);
    setError('');
    try {
      const response = await fetch('/api/holdings', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing.id,
          costPrice: Number(editForm.costPrice),
          quantity: Number(editForm.quantity),
          buyDate: editForm.buyDate,
          costMode: editForm.costMode,
          feePreset: editForm.feePreset,
          lowerPercent: Number(editForm.lowerPercent),
          lowerPrice: editForm.lowerPrice ? Number(editForm.lowerPrice) : null,
          highProfitTrigger: Number(editForm.highProfitTrigger),
          highDrawdownPercent: Number(editForm.highDrawdownPercent),
          turnoverLimit: Number(editForm.turnoverLimit),
          volumeMultiple: Number(editForm.volumeMultiple),
          churnDrawdownPercent: Number(editForm.churnDrawdownPercent),
          staleTradingDays: Number(editForm.staleTradingDays),
          staleProfitPercent: Number(editForm.staleProfitPercent),
        }),
      });
      const json = await response.json() as { success: boolean; data?: LedgerData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '台账更新失败');
      setLedger({ records: json.data.records, summary: json.data.summary });
      setEditing(null);
      setEditForm(null);
      setNotice('持仓成本、股数与阈值已更新');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '台账更新失败');
    } finally {
      setBusy('');
    }
  };

  const removeRecord = async (record: HoldingRecord) => {
    if (!window.confirm(`确认归档删除 ${record.name}（${record.code}）？台账数据将从服务端移除。`)) return;
    setBusy(`delete:${record.id}`);
    setError('');
    try {
      const response = await fetch(`/api/holdings?id=${encodeURIComponent(record.id)}`, { method: 'DELETE' });
      const json = await response.json() as { success: boolean; data?: LedgerData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '删除失败');
      setLedger({ records: json.data.records, summary: json.data.summary });
      setNotice(`${record.name} 已从持仓台账移除`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '删除失败');
    } finally {
      setBusy('');
    }
  };

  const buildLedgerExport = () => formatHoldingsSnapshotExport({ records: ledger.records, summary: ledger.summary });
  const copySnapshot = async () => {
    if (!ledger.records.length) return;
    const copied = await copyTextToClipboard(buildLedgerExport().markdown);
    if (copied) { setNotice(`已复制 ${ledger.records.length} 只持仓的台账快照`); setError(''); }
    else setError('复制失败，请检查浏览器剪贴板权限后重试');
  };
  const downloadSnapshot = () => {
    if (!ledger.records.length) return;
    downloadTextFile(buildLedgerExport().csv, `holdings-snapshot-${exportFileStamp()}.csv`, 'text/csv;charset=utf-8');
    setNotice('台账 CSV 已开始下载，文件已带 UTF-8 BOM 供 Excel 直接打开');
    setError('');
  };

  const statusCards = useMemo(() => ([
    { key: 'green', label: '绿色正常', value: ledger.summary.green, className: 'text-emerald-500' },
    { key: 'yellow', label: '黄色观察', value: ledger.summary.yellow, className: 'text-amber-500' },
    { key: 'red', label: '红色触发', value: ledger.summary.red, className: 'text-red-500' },
  ]), [ledger.summary]);

  return <div className="min-h-screen bg-background">
    <StockHeader onSelectStock={(stock) => { setCode(stock.fullCode); setReport(null); }} currentStock={null} />
    <div className="p-3 md:p-5 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2"><WalletCards className="h-5 w-5 text-primary" /><h1 className="text-lg font-semibold">持仓台账</h1><Badge variant="outline">真实行情诊断</Badge></div>
          <p className="mt-1 text-xs text-muted-foreground">技术锚点、双模式保本价、三色状态与公告关键词同源核对；服务端文件持久化，局域网多端共享。</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadLedger()} disabled={loading}><RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />刷新台账</Button>
          <Button variant="outline" size="sm" onClick={() => void runAction('scan')} disabled={Boolean(busy)}>{busy === 'scan' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Activity className="h-4 w-4" />}立即诊断</Button>
          <Button size="sm" onClick={() => void runAction('risk')} disabled={Boolean(busy) || !ledger.records.length}>{busy === 'risk' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldAlert className="h-4 w-4" />}全台账公告检测</Button>
        </div>
      </div>

      {(error || notice) && <div className={cn('rounded-lg border px-3 py-2 text-sm', error ? 'border-red-500/30 bg-red-500/5 text-red-500' : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-500')}>{error || notice}</div>}

      <div className="grid grid-cols-2 gap-2 lg:grid-cols-5">
        <Card><CardContent className="p-3"><div className="text-[11px] text-muted-foreground">总持仓市值</div><div className="mt-1 text-xl font-semibold tabular-nums">¥{money(ledger.summary.totalMarketValue)}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-[11px] text-muted-foreground">扣费后总净盈亏</div><div className={cn('mt-1 text-xl font-semibold tabular-nums', ledger.summary.totalNetProfit >= 0 ? 'text-red-500' : 'text-green-500')}>¥{money(ledger.summary.totalNetProfit)}</div><div className={cn('text-xs tabular-nums', ledger.summary.totalNetProfit >= 0 ? 'text-red-500' : 'text-green-500')}>{percent(ledger.summary.totalNetProfitPercent)}</div></CardContent></Card>
        <Card><CardContent className="p-3"><div className="text-[11px] text-muted-foreground">台账标的</div><div className="mt-1 text-xl font-semibold tabular-nums">{ledger.summary.count} <span className="text-xs font-normal text-muted-foreground">只</span></div>{ledger.summary.unpriced > 0 && <div className="text-[11px] text-amber-500">{ledger.summary.unpriced} 只待首次诊断</div>}</CardContent></Card>
        {statusCards.map((item) => <Card key={item.key}><CardContent className="p-3"><div className="text-[11px] text-muted-foreground">{item.label}</div><div className={cn('mt-1 text-xl font-semibold tabular-nums', item.className)}>{item.value}</div></CardContent></Card>)}
      </div>

      <Card>
        <CardHeader className="pb-2"><CardTitle className="flex items-center gap-2 text-sm"><Calculator className="h-4 w-4 text-primary" />技术锚点与成本测算</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-7">
            <label className="space-y-1 text-xs lg:col-span-2"><span className="text-muted-foreground">股票代码</span><Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="如 SH600519" className="h-8" /></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">我的成本价（可选）</span><Input type="number" min="0" step="0.001" value={userCost} onChange={(event) => setUserCost(event.target.value)} placeholder="用于成本对照" className="h-8 tabular-nums" /></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">参考价（可选）</span><Input type="number" min="0" step="0.001" value={refPrice} onChange={(event) => setRefPrice(event.target.value)} placeholder="默认最新现价" className="h-8 tabular-nums" /></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">持仓股数</span><Input type="number" min="100" step="100" value={quantity} onChange={(event) => setQuantity(event.target.value)} className="h-8 tabular-nums" /></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">成本模式</span><select className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" value={costMode} onChange={(event) => setCostMode(event.target.value === 'trade' ? 'trade' : 'account')}><option value="account">账户综合成本</option><option value="trade">原始成交价</option></select></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">费率预设</span><select className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" value={feePreset} onChange={(event) => setFeePreset(event.target.value === 'standard' || event.target.value === 'etf' ? event.target.value : 'low')}><option value="low">股票万0.854</option><option value="etf">ETF万0.6</option><option value="standard">常规万2.5</option></select></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">建仓日期（可选）</span><Input type="date" value={buyDate} onChange={(event) => setBuyDate(event.target.value)} className="h-8" /></label>
            <div className="flex items-end"><Button className="h-8 w-full" onClick={() => void calculate()} disabled={Boolean(busy)}>{busy === 'support' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Calculator className="h-4 w-4" />}开始测算</Button></div>
          </div>

          {report && <div className="space-y-3 rounded-lg border border-border/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{report.name}</span><span className="font-mono text-xs text-muted-foreground">{report.fullCode}</span><Badge variant="outline" className="tabular-nums">现价 ¥{report.refPrice.toFixed(3)}</Badge><Badge variant="outline" className={report.changePercent >= 0 ? 'text-red-500' : 'text-green-500'}>{percent(report.changePercent)}</Badge><Badge variant="outline">VWAP ¥{report.vwap.toFixed(3)}</Badge></div>
              <Button size="sm" onClick={() => void addFromReport()} disabled={!report.cost || Boolean(busy)}>{busy === 'add' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}按此成本与参考下限加入台账</Button>
            </div>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7">
              {[['MA5', report.ma5], ['MA10', report.ma10], ['MA20', report.ma20], ['昨日最低', report.yesterdayLow], ['昨日开盘', report.yesterdayOpen], ['10日箱体低', report.boxLow10], ['前日换手', report.previousTurnoverRate ?? 0]].map(([label, value]) => <div key={String(label)} className="rounded-md bg-muted/40 p-2"><div className="text-[10px] text-muted-foreground">{label}</div><div className="font-mono text-sm tabular-nums">{label === '前日换手' ? (report.previousTurnoverRate === null ? '--' : `${Number(value).toFixed(2)}%`) : `¥${Number(value).toFixed(3)}`}</div></div>)}
            </div>
            <div className="grid gap-2 md:grid-cols-3">
              <div className="rounded-md border border-border/70 p-2 text-xs"><div className="text-muted-foreground">20 日累计涨幅</div><div className={cn('mt-1 font-mono text-base tabular-nums', report.twentyDayChange > 20 ? 'text-amber-500' : '')}>{percent(report.twentyDayChange)}</div></div>
              <div className="rounded-md border border-border/70 p-2 text-xs"><div className="text-muted-foreground">均线参考区间（现价 -0.5% ～ -1.5%）</div><div className="mt-1 font-mono text-sm tabular-nums">¥{report.maReferenceRange.lower.toFixed(3)} ～ ¥{report.maReferenceRange.upper.toFixed(3)}</div><div className="mt-1 text-[10px] text-muted-foreground">VWAP {report.maReferenceRange.vwapInRange ? '位于区间' : '不在区间'}·MA5 {report.maReferenceRange.ma5InRange ? '位于区间' : '不在区间'}</div></div>
              <div className="rounded-md border border-border/70 p-2 text-xs"><div className="text-muted-foreground">核心参考锚点</div>{report.coreAnchor ? <><div className="mt-1 text-sm font-medium">{report.coreAnchor.label} ¥{report.coreAnchor.price.toFixed(3)}</div><div className="mt-1 font-mono text-xs tabular-nums text-amber-500">参考下限 ¥{report.referenceFloor?.toFixed(3)}（{percent(report.referenceFloorDistancePercent ?? undefined)}）</div></> : <div className="mt-1 text-sm text-amber-500">-5% ～ -1.5% 区间暂无锚点</div>}</div>
            </div>
            {report.anchors.length > 0 && <div className="flex flex-wrap gap-2">{report.anchors.map((anchor) => <Badge key={anchor.key} variant="outline" className="tabular-nums">{anchor.label} ¥{anchor.price.toFixed(3)} <span className={anchor.distancePercent >= -5 && anchor.distancePercent <= -1.5 ? 'ml-1 text-amber-500' : 'ml-1 text-muted-foreground'}>{percent(anchor.distancePercent)}</span></Badge>)}</div>}
            {report.cost && <div className="grid grid-cols-2 gap-2 rounded-md bg-muted/40 p-2 text-xs md:grid-cols-4"><div><span className="text-muted-foreground">保本价</span><div className="font-mono text-sm tabular-nums">¥{report.cost.breakEvenPrice.toFixed(3)}</div></div><div><span className="text-muted-foreground">100 股扣费净盈亏</span><div className={cn('font-mono text-sm tabular-nums', report.cost.netProfitPerHundred >= 0 ? 'text-red-500' : 'text-green-500')}>¥{report.cost.netProfitPerHundred.toFixed(2)} / {percent(report.cost.netProfitPercent)}</div></div><div><span className="text-muted-foreground">参考下限相对成本</span><div className="font-mono text-sm tabular-nums">{percent(report.cost.referenceFloorDistancePercent)}</div></div><div><span className="text-muted-foreground">锚点位置</span><div className={cn('text-sm font-medium', report.cost.referenceFloorAboveCost ? 'text-amber-500' : '')}>{report.cost.referenceFloorAboveCost ? '成本上方锚点' : '成本下方锚点'}</div></div></div>}
            {report.statuses.length > 0 && <div className="flex flex-wrap gap-2">{report.statuses.map((status) => <div key={status.key} className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 px-2 py-1 text-xs text-amber-600 dark:text-amber-400"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /><span><strong>{status.label}</strong>：{status.detail}</span></div>)}</div>}
            {report.warnings.length > 0 && <div className="text-[11px] text-muted-foreground">数据警告：{report.warnings.join('；')}</div>}
          </div>}

          {!report && <div className="flex items-center gap-2 rounded-md border border-dashed border-border px-3 py-4 text-xs text-muted-foreground"><CircleHelp className="h-4 w-4" />输入代码后可测算近 30 个交易日真实日 K 技术位；成本测算仅按卖出端费率，100 股口径展示。</div>}
        </CardContent>
      </Card>

      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-semibold"><WalletCards className="h-4 w-4 text-primary" />持仓台账明细</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-muted-foreground">服务端每分钟诊断·红色事件同类 15 分钟冷却推送</span>
            <Button variant="outline" size="sm" onClick={() => void copySnapshot()} disabled={!ledger.records.length}><Copy className="h-3.5 w-3.5" />复制台账快照</Button>
            <Button variant="outline" size="sm" onClick={downloadSnapshot} disabled={!ledger.records.length}><Download className="h-3.5 w-3.5" />导出 CSV</Button>
          </div>
        </div>
        {loading && !ledger.records.length ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />正在读取服务端台账</div> : ledger.records.length === 0 ? <Card><CardContent className="py-12 text-center text-sm text-muted-foreground">台账为空。先在上方测算技术锚点，再按成本与参考下限加入。</CardContent></Card> : <div className="grid gap-3 xl:grid-cols-2">
          {ledger.records.map((record) => {
            const status = record.lastStatus || 'green';
            const meta = STATUS_META[status];
            return <Card key={record.id} className={cn('border', record.lastStatus ? meta.border : '')}>
              <CardContent className="space-y-3 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <span className={cn('mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full', record.lastStatus ? meta.dot : 'bg-muted-foreground/40')} />
                    <div><div className="flex flex-wrap items-center gap-2"><span className="font-semibold">{record.name}</span><span className="font-mono text-[11px] text-muted-foreground">{record.fullCode}</span><Badge variant="outline" className={cn('text-[10px]', record.lastStatus ? meta.text : '')}>{record.lastStatus ? meta.label : '待诊断'}</Badge>{record.lastT1Available === false && <Badge variant="outline" className="text-[10px] text-amber-500">T+1 未可用</Badge>}</div><div className="mt-1 text-[11px] text-muted-foreground">{record.costMode === 'account' ? '账户综合成本（仅卖出端扣费）' : '原始成交价（买卖双边扣费）'}·{record.feePreset === 'low' ? '股票万0.854' : record.feePreset === 'etf' ? 'ETF万0.6' : '常规万2.5'}·持有 {record.lastHoldingDays ?? 0} 个交易日</div></div>
                  </div>
                  <div className="flex items-center gap-1"><Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(record)} title="校准成本与股数"><Pencil className="h-3.5 w-3.5" /></Button><Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-red-500" onClick={() => void removeRecord(record)} disabled={Boolean(busy)} title="归档删除">{busy === `delete:${record.id}` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}</Button></div>
                </div>

                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs md:grid-cols-4">
                  <div><div className="text-muted-foreground">现价 / 涨跌</div><div className="font-mono text-sm font-medium tabular-nums">{record.lastPrice ? `¥${record.lastPrice.toFixed(3)}` : '--'} <span className={cn((record.lastChangePercent || 0) >= 0 ? 'text-red-500' : 'text-green-500')}>{percent(record.lastChangePercent)}</span></div></div>
                  <div><div className="text-muted-foreground">我的成本 / 保本</div><div className="font-mono text-sm tabular-nums">¥{record.costPrice.toFixed(3)} / {record.lastBreakEvenPrice ? `¥${record.lastBreakEvenPrice.toFixed(3)}` : '--'}</div></div>
                  <div><div className="text-muted-foreground">扣费后净盈亏</div><div className={cn('font-mono text-sm font-medium tabular-nums', (record.lastNetProfit || 0) >= 0 ? 'text-red-500' : 'text-green-500')}>{record.lastNetProfit === undefined ? '--' : `¥${money(record.lastNetProfit)} / ${percent(record.lastNetProfitPercent)}`}</div></div>
                  <div><div className="text-muted-foreground">持仓市值 / 下限</div><div className="font-mono text-sm tabular-nums">{record.lastMarketValue === undefined ? '--' : `¥${money(record.lastMarketValue)}`} / {record.lastLowerPrice ? `¥${record.lastLowerPrice.toFixed(3)}` : '--'}</div></div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(record.lastReasons || []).map((reason) => <Badge key={reason} variant="outline" className={cn('text-[10px]', record.lastStatus === 'red' ? 'border-red-500/30 text-red-500' : 'border-amber-500/30 text-amber-500')}>{reason}</Badge>)}
                  {!record.lastReasons?.length && record.lastStatus === 'green' && <span className="text-[11px] text-emerald-500">站稳均线与 VWAP，各项阈值未触发</span>}
                  {record.lastError && <span className="text-[11px] text-amber-500">{record.lastError}</span>}
                </div>

                <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-foreground md:grid-cols-4">
                  <div>MA5：<span className="font-mono tabular-nums">{record.lastMa5?.toFixed(3) || '--'}</span></div>
                  <div>MA10：<span className="font-mono tabular-nums">{record.lastMa10?.toFixed(3) || '--'}</span></div>
                  <div>VWAP：<span className="font-mono tabular-nums">{record.lastVwap?.toFixed(3) || '--'}</span></div>
                  <div>诊断：<span className="tabular-nums">{record.lastEvaluatedAt ? new Date(record.lastEvaluatedAt).toLocaleTimeString('zh-CN', { hour12: false }) : '尚未诊断'}</span></div>
                </div>

                {(record.riskTags?.length || record.riskCheckedAt) && <div className="flex flex-wrap items-center gap-1.5 text-[11px]"><ShieldAlert className="h-3.5 w-3.5 text-muted-foreground" />{record.riskTags?.length ? record.riskTags.map((tag) => <Badge key={tag} variant="outline" className="border-amber-500/30 text-[10px] text-amber-500">{tag}</Badge>) : <span className="text-muted-foreground">公告关键词未命中</span>}</div>}
              </CardContent>
            </Card>;
          })}
        </div>}
      </div>
    </div>

    <Dialog open={Boolean(editing)} onOpenChange={(open) => { if (!open) { setEditing(null); setEditForm(null); } }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>校准成本与阈值{editing ? `·${editing.name}` : ''}</DialogTitle></DialogHeader>
        {editForm && <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <ThresholdField label="我的成本价" value={editForm.costPrice} onChange={(value) => setEditForm({ ...editForm, costPrice: value })} />
            <ThresholdField label="持仓股数" value={editForm.quantity} onChange={(value) => setEditForm({ ...editForm, quantity: value })} />
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">建仓日期</span><Input type="date" value={editForm.buyDate} onChange={(event) => setEditForm({ ...editForm, buyDate: event.target.value })} className="h-8" /></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">成本模式</span><select className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" value={editForm.costMode} onChange={(event) => setEditForm({ ...editForm, costMode: event.target.value === 'trade' ? 'trade' : 'account' })}><option value="account">账户综合成本</option><option value="trade">原始成交价</option></select></label>
            <label className="space-y-1 text-xs"><span className="text-muted-foreground">费率预设</span><select className="h-8 w-full rounded-md border border-input bg-background px-2 text-xs" value={editForm.feePreset} onChange={(event) => setEditForm({ ...editForm, feePreset: event.target.value === 'standard' || event.target.value === 'etf' ? event.target.value : 'low' })}><option value="low">股票万0.854</option><option value="etf">ETF万0.6</option><option value="standard">常规万2.5</option></select></label>
            <ThresholdField label="下限百分比" value={editForm.lowerPercent} onChange={(value) => setEditForm({ ...editForm, lowerPercent: value })} suffix="%" />
            <ThresholdField label="自定义下限价" value={editForm.lowerPrice} onChange={(value) => setEditForm({ ...editForm, lowerPrice: value })} suffix="留空自动" />
            <ThresholdField label="最大浮盈触发" value={editForm.highProfitTrigger} onChange={(value) => setEditForm({ ...editForm, highProfitTrigger: value })} suffix="%" />
            <ThresholdField label="高点回撤" value={editForm.highDrawdownPercent} onChange={(value) => setEditForm({ ...editForm, highDrawdownPercent: value })} suffix="%" />
            <ThresholdField label="高换手阈值" value={editForm.turnoverLimit} onChange={(value) => setEditForm({ ...editForm, turnoverLimit: value })} suffix="%" />
            <ThresholdField label="分钟放量倍数" value={editForm.volumeMultiple} onChange={(value) => setEditForm({ ...editForm, volumeMultiple: value })} suffix="倍" />
            <ThresholdField label="日内回落" value={editForm.churnDrawdownPercent} onChange={(value) => setEditForm({ ...editForm, churnDrawdownPercent: value })} suffix="%" />
            <ThresholdField label="滞涨天数" value={editForm.staleTradingDays} onChange={(value) => setEditForm({ ...editForm, staleTradingDays: value })} suffix="交易日" />
            <ThresholdField label="滞涨收益上限" value={editForm.staleProfitPercent} onChange={(value) => setEditForm({ ...editForm, staleProfitPercent: value })} suffix="%" />
          </div>
          <div className="rounded-md bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">账户综合成本默认买入费用已体现在成本价，仅计算卖出佣金、印花税与过户费；原始成交价模式会同时计算买卖双边费用。</div>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={() => { setEditing(null); setEditForm(null); }}>取消</Button><Button onClick={() => void saveEdit()} disabled={busy === `edit:${editing?.id}`}>{busy === `edit:${editing?.id}` ? <Loader2 className="h-4 w-4 animate-spin" /> : <Pencil className="h-4 w-4" />}保存校准</Button></div>
        </div>}
      </DialogContent>
    </Dialog>
  </div>;
}
