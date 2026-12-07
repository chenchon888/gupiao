'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, BellPlus, Check, Filter, Loader2, RefreshCw, ShieldCheck, Star, Crosshair, LineChart, CalendarPlus } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { QUANT_STRATEGIES, type QuantParams, type QuantScanItem, type QuantStrategyKey } from '@/lib/quant-api';
import { useWatchlist } from '@/hooks/use-watchlist';
import { cn, formatNumber } from '@/lib/utils';
import { RiskCheckButton } from '@/components/risk-check-button';
import { MarketSentimentBar } from '@/components/market-sentiment-bar';
import type { StrategyTrackRecord, StrategyTrackSummary } from '@/lib/strategy-tracker';

interface TrackerData { records: StrategyTrackRecord[]; summaries: StrategyTrackSummary[]; total: number }

function StrategyTrackerPanel() {
  const [data, setData] = useState<TrackerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await fetch('/api/strategy-tracker', { cache: 'no-store' }); const json = await response.json() as { success: boolean; data?: TrackerData; error?: string }; if (!response.ok || !json.success || !json.data) throw new Error(json.error || '账本读取失败'); setData(json.data); setError(''); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '账本读取失败'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const settle = async () => { const response = await fetch('/api/strategy-tracker', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'settle' }) }); const json = await response.json() as { success: boolean; error?: string }; if (!response.ok || !json.success) setError(json.error || '结算失败'); else await load(); };
  const percent = (value: number | null) => value === null ? '--' : `${value.toFixed(2)}%`;
  return <div className="space-y-3">
    <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4"><div><div className="font-medium">策略前向胜率追踪账本</div><div className="mt-1 text-xs text-muted-foreground">入选价与后续真实日 K 收盘价结算；样本不足时显示 --，绝不回填模拟收益。</div></div><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => void settle()} disabled={loading}>按真实日 K 结算</Button><Button variant="ghost" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? 'h-4 w-4 animate-spin' : 'h-4 w-4'} />刷新</Button></div></CardContent></Card>
    {error && <div className="rounded border border-destructive/40 p-3 text-sm text-destructive">{error}</div>}
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{(data?.summaries || []).map((item) => <Card key={item.strategy}><CardHeader className="pb-2"><CardTitle className="text-sm">{item.strategyName}<Badge variant="outline" className="ml-2">样本 {item.samples}</Badge></CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-3 text-xs"><div className="rounded bg-muted/30 p-3"><div className="text-muted-foreground">T+1 胜率 / 样本</div><div className="mt-1 text-lg font-semibold tabular-nums">{percent(item.t1WinRate)} <span className="text-xs font-normal">/ {item.t1Samples}</span></div><div className="mt-1">平均收益 {percent(item.t1AverageReturn)}</div></div><div className="rounded bg-muted/30 p-3"><div className="text-muted-foreground">T+3 胜率 / 样本</div><div className="mt-1 text-lg font-semibold tabular-nums">{percent(item.t3WinRate)} <span className="text-xs font-normal">/ {item.t3Samples}</span></div><div className="mt-1">平均收益 {percent(item.t3AverageReturn)}</div></div></CardContent></Card>)}</div>
    {data && !data.summaries.length && <Card><CardContent className="p-10 text-center text-sm text-muted-foreground">账本为空。可在选股结果逐只纳入追踪，定时战报命中的标的也会自动记录。</CardContent></Card>}
    {data?.records.length ? <Card><CardHeader><CardTitle className="text-sm">追踪明细（最近 {data.records.length} 条）</CardTitle></CardHeader><CardContent className="overflow-x-auto p-0"><table className="w-full whitespace-nowrap text-xs"><thead className="bg-muted/40 text-muted-foreground"><tr><th className="p-3 text-left">策略 / 股票</th><th className="p-3 text-right">入选日 / 价格</th><th className="p-3 text-right">T+1</th><th className="p-3 text-right">T+3</th><th className="p-3 text-left">状态</th></tr></thead><tbody className="divide-y divide-border/50">{data.records.map((record) => <tr key={record.id}><td className="p-3"><div>{record.strategyName} · {record.name}</div><div className="text-muted-foreground">{record.fullCode}</div></td><td className="p-3 text-right">{record.entryDate}<div>{record.entryPrice.toFixed(2)}</div></td><td className="p-3 text-right tabular-nums">{record.t1Return === undefined ? '待结算' : `${record.t1Return >= 0 ? '+' : ''}${record.t1Return.toFixed(2)}%`}</td><td className="p-3 text-right tabular-nums">{record.t3Return === undefined ? '待结算' : `${record.t3Return >= 0 ? '+' : ''}${record.t3Return.toFixed(2)}%`}</td><td className="p-3 text-muted-foreground">{record.lastError || '真实行情账本'}</td></tr>)}</tbody></table></CardContent></Card> : null}
  </div>;
}

interface ScanData { stocks: QuantScanItem[]; scanned: number; candidates: number; updateTime: string; errors?: string[] }

export default function QuantPage() {
  const [view, setView] = useState<'scan' | 'tracker'>('scan');
  const [strategy, setStrategy] = useState<QuantStrategyKey>('dawn');
  const [paramsByStrategy, setParamsByStrategy] = useState<Record<QuantStrategyKey, QuantParams>>(() => Object.fromEntries(QUANT_STRATEGIES.map((item) => [item.key, { ...item.params }])) as Record<QuantStrategyKey, QuantParams>);
  const [mainBoardOnly, setMainBoardOnly] = useState(true);
  const [result, setResult] = useState<ScanData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [addedMonitor, setAddedMonitor] = useState<Set<string>>(new Set());
  const { addToWatchlist, isInWatchlist } = useWatchlist();
  const definition = useMemo(() => QUANT_STRATEGIES.find((item) => item.key === strategy)!, [strategy]);
  const params = paramsByStrategy[strategy];
  const resonance = useMemo(() => {
    const counts = new Map<string, number>();
    result?.stocks.forEach((stock) => { if (stock.industry) counts.set(stock.industry, (counts.get(stock.industry) || 0) + 1); });
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [result]);

  const selectStrategy = (key: QuantStrategyKey) => {
    setStrategy(key);
    setResult(null);
    setError('');
    setMessage('');
  };

  const scan = async () => {
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/quant/scan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy, params, mainBoardOnly }),
      });
      const json = await response.json() as { success: boolean; data?: ScanData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '真实行情扫描失败');
      setResult(json.data);
    } catch (reason) {
      setResult(null);
      setError(reason instanceof Error ? reason.message : '真实行情扫描失败');
    } finally {
      setLoading(false);
    }
  };

  const addMonitor = async (stock: QuantScanItem) => {
    setError('');
    try {
      const response = await fetch('/api/monitor/stocks', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullCode: stock.fullCode, name: stock.name }),
      });
      const json = await response.json() as { success: boolean; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '加入监控失败');
      setAddedMonitor((previous) => new Set(previous).add(stock.fullCode));
      setMessage(`${stock.name} 已加入盘中监控`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '加入监控失败');
    }
  };

  const addWatchlist = (stock: QuantScanItem) => {
    addToWatchlist(stock);
    setMessage(`${stock.name} 已加入自选股`);
  };

  const trackStock = async (stock: QuantScanItem) => {
    try {
      const response = await fetch('/api/strategy-tracker', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ strategy, code: stock.code, fullCode: stock.fullCode, name: stock.name, price: stock.price }) });
      const json = await response.json() as { success: boolean; message?: string; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '纳入追踪失败');
      setMessage(json.message || `${stock.name} 已纳入追踪`); setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '纳入追踪失败'); }
  };

  const addAuction = async (stock: QuantScanItem) => {
    try {
      const response = await fetch('/api/auction-watch', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullCode: stock.fullCode, code: stock.code, name: stock.name, strategy }) });
      const json = await response.json() as { success: boolean; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '加入竞价观察池失败');
      setMessage(`${stock.name} 已加入次日竞价观察池，保留两个交易日`); setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '加入竞价观察池失败'); }
  };

  return (
    <div className="h-full overflow-auto p-3 space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold flex items-center gap-2"><Activity className="h-5 w-5 text-blue-500" />全主板实战选股</h1>
          <p className="text-xs text-muted-foreground mt-1">新浪全市场真实快照初筛，腾讯真实日 K 与分时行情复核；不读取本地股票池生成结果。</p>
        </div>
        <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
          <input type="checkbox" checked={mainBoardOnly} onChange={(event) => setMainBoardOnly(event.target.checked)} className="accent-blue-500" />
          <ShieldCheck className="h-4 w-4 text-blue-500" />基础过滤（主板 / 非 ST / 上市满一年）
        </label>
      </div>
      <MarketSentimentBar />
      <div className="flex gap-2 border-b border-border/60 pb-2"><Button variant={view === 'scan' ? 'default' : 'ghost'} size="sm" onClick={() => setView('scan')}><Crosshair className="h-4 w-4" />实时策略扫描</Button><Button variant={view === 'tracker' ? 'default' : 'ghost'} size="sm" onClick={() => setView('tracker')}><LineChart className="h-4 w-4" />策略胜率追踪</Button></div>

      {view === 'scan' ? <>
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-2">
        {QUANT_STRATEGIES.map((item) => (
          <button key={item.key} onClick={() => selectStrategy(item.key)} className={cn('text-left rounded-lg border p-3 transition-colors', strategy === item.key ? 'border-blue-500 bg-blue-500/10' : 'border-border bg-card hover:bg-accent/50')}>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-sm">{item.name}</span>
              {strategy === item.key && <Check className="h-4 w-4 text-blue-500" />}
            </div>
            <Badge variant="secondary" className="mt-2 text-[11px] font-normal">{item.timeHint}</Badge>
            <p className="text-xs text-muted-foreground mt-2">{item.description}</p>
          </button>
        ))}
      </div>

      <Card>
        <CardHeader className="py-3 px-4 border-b border-border/50">
          <CardTitle className="text-sm flex items-center gap-2"><Filter className="h-4 w-4 text-blue-500" />{definition.name}参数微调</CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3">
            {definition.paramDefs.map((field) => (
              <label key={field.key} className="text-xs space-y-1.5">
                <span className="text-muted-foreground">{field.label}{field.unit ? `（${field.unit}）` : ''}</span>
                <Input type="number" min={field.min} max={field.max} step={field.step} value={params[field.key]} onChange={(event) => {
                  const value = Number(event.target.value);
                  setParamsByStrategy((previous) => ({ ...previous, [strategy]: { ...previous[strategy], [field.key]: value } }));
                }} className="h-8 tabular-nums" />
              </label>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 mt-4">
            <Button onClick={scan} disabled={loading} className="min-w-40">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {loading ? '正在获取并复核真实行情' : '开始全市场扫描'}
            </Button>
            <Button variant="outline" size="sm" onClick={() => setParamsByStrategy((previous) => ({ ...previous, [strategy]: { ...definition.params } }))}>恢复默认参数</Button>
            {loading && <span className="text-xs text-muted-foreground">历史策略按成交额最多复核前 40 只；日 K 盘中缓存 5 分钟，盘后缓存至次日开盘。</span>}
          </div>
        </CardContent>
      </Card>

      {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
      {message && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-500">{message}</div>}

      {result && result.stocks.length > 0 && <Card><CardContent className="flex flex-wrap items-center gap-2 p-3 text-xs"><span className="mr-2 font-medium">真实行业共振</span>{resonance.length ? resonance.map((item) => <Badge key={item.name} variant={item.count >= 2 ? 'default' : 'outline'} className={item.count >= 2 ? 'bg-orange-500/15 text-orange-500 hover:bg-orange-500/20' : ''}>{item.name} {item.count} 只{item.count >= 2 ? ' · 共振' : ''}</Badge>) : <span className="text-muted-foreground">行业接口未返回可聚合资料，不使用推测概念替代。</span>}</CardContent></Card>}

      <Card className="min-h-64">
        <CardHeader className="py-3 px-4 border-b border-border/50">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-sm">筛选结果 {result ? <Badge variant="secondary">{result.stocks.length} 只</Badge> : null}</CardTitle>
            {result && <span className="text-xs text-muted-foreground">扫描 {result.scanned} 只，快照初筛 {result.candidates} 只</span>}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {result?.errors?.length ? <div className="border-b border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-600"><p className="font-medium">{result.errors.length} 只股票的历史行情复核失败，已明确跳过，未使用替代数据。</p><details className="mt-1"><summary className="cursor-pointer">查看失败明细</summary><div className="mt-2 max-h-32 space-y-1 overflow-auto">{result.errors.map((item) => <p key={item}>{item}</p>)}</div></details></div> : null}
          {!result && !loading ? <div className="py-16 text-center text-sm text-muted-foreground">选择策略并微调参数后，开始全市场真实扫描</div> : null}
          {loading ? <div className="py-16 flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />正在扫描，请勿重复提交</div> : null}
          {result && !loading && result.stocks.length === 0 ? <div className="py-16 text-center text-sm text-muted-foreground">当前真实行情下没有符合全部条件的股票</div> : null}
          {result && result.stocks.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="bg-muted/40 text-muted-foreground"><tr><th className="px-4 py-2 text-left">代码 / 名称</th><th className="px-3 py-2 text-right">现价</th><th className="px-3 py-2 text-right">涨幅</th><th className="px-3 py-2 text-right">换手率</th><th className="px-3 py-2 text-right">量比</th><th className="px-3 py-2 text-right">总市值</th><th className="px-3 py-2 text-center">VWAP</th><th className="px-4 py-2 text-right">操作</th></tr></thead>
                <tbody className="divide-y divide-border/50">
                  {result.stocks.map((stock) => (
                    <tr key={stock.fullCode} className="hover:bg-accent/40">
                      <td className="px-4 py-2.5"><div className="font-medium">{stock.name}</div><div className="text-muted-foreground">{stock.fullCode}{stock.industry ? ` · ${stock.industry}` : ''}</div></td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-medium">{stock.price.toFixed(2)}</td>
                      <td className={cn('px-3 py-2.5 text-right tabular-nums', stock.changePercent >= 0 ? 'text-red-500' : 'text-green-500')}>{stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{stock.turnoverRate.toFixed(2)}%</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{stock.volumeRatio.toFixed(2)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(stock.marketCap / 1e8, 2)} 亿</td>
                      <td className="px-3 py-2.5 text-center"><Badge variant={stock.aboveVwap ? 'default' : 'secondary'} className={stock.aboveVwap ? 'bg-red-500/15 text-red-500 hover:bg-red-500/20' : ''}>{stock.aboveVwap ? '站稳' : '未站稳'} · {stock.vwap.toFixed(2)}</Badge></td>
                      <td className="px-4 py-2.5"><div className="flex justify-end gap-1"><RiskCheckButton code={stock.code} name={stock.name} /><Button size="sm" variant="outline" onClick={() => void addAuction(stock)}><CalendarPlus className="h-3.5 w-3.5" />竞价观察</Button><Button size="sm" variant="outline" onClick={() => void trackStock(stock)}><LineChart className="h-3.5 w-3.5" />追踪</Button><Button size="sm" variant="outline" disabled={addedMonitor.has(stock.fullCode)} onClick={() => addMonitor(stock)}><BellPlus className="h-3.5 w-3.5" />{addedMonitor.has(stock.fullCode) ? '已监控' : '加入监控'}</Button><Button size="sm" variant="ghost" disabled={isInWatchlist(stock.fullCode)} onClick={() => addWatchlist(stock)}><Star className="h-3.5 w-3.5" />{isInWatchlist(stock.fullCode) ? '已自选' : '自选'}</Button></div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </CardContent>
      </Card>
      </> : <StrategyTrackerPanel />}
    </div>
  );
}
