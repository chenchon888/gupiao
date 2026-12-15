'use client';

import { useEffect, useMemo, useState } from 'react';
import { Activity, BellPlus, CalendarPlus, Check, Copy, Crosshair, Download, Filter, LineChart, Loader2, RefreshCw, ShieldCheck, Star } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { QuantScanItem } from '@/lib/quant-api';
import { QUANT_STRATEGIES, type QuantParams, type QuantStrategyKey } from '@/lib/quant-strategies';
import type { QuantPriceBand, QuantScanMode } from '@/lib/quant-quality';
import type { MarketSentiment } from '@/lib/market-sentiment';
import { useWatchlist } from '@/hooks/use-watchlist';
import { cn, formatNumber } from '@/lib/utils';
import { RiskCheckButton } from '@/components/risk-check-button';
import { MarketSentimentBar } from '@/components/market-sentiment-bar';
import { StrategyTrackerPanel } from '@/components/strategy-tracker-panel';
import { copyTextToClipboard, downloadTextFile, exportFileStamp, formatQuantScanExport } from '@/lib/export-formatter';

interface ScanData {
  stocks: QuantScanItem[]; scanned: number; candidates: number; updateTime: string;
  errors?: string[]; riskErrors?: string[];
}

const qualityStrategies = new Set<QuantStrategyKey>(['dawn', 'tail_sniper', 'early_rise', 'midday_pullback', 'ma_breakout']);
const offensiveStrategies = new Set<QuantStrategyKey>(['dawn', 'tail_sniper', 'early_rise', 'midday_pullback', 'ma_breakout']);
const operationType = (key: QuantStrategyKey) => ['early_rise', 'midday_pullback', 'tail_sniper'].includes(key) ? '盘中即买型' : '盘后观察池·次日竞价/回踩确认';

function environmentRecommendation(month: number | null, sentiment: MarketSentiment | null): { strategies: Set<QuantStrategyKey>; text: string } {
  if (sentiment?.level === 'red') return { strategies: new Set(['dividend', 'first_yin']), text: '大盘红灯：优先防守与低吸观察，进攻策略仅作谨慎复核，不把盘后候选直接当作追涨买点。' };
  if (month === 11 || month === 12) return { strategies: new Set(['dividend', 'first_yin']), text: '11–12 月偏防守：推荐红利避风港与首阴低吸，重视估值、位置和确认条件。' };
  if (month === 4 || month === 7 || month === 8) return { strategies: new Set(['dividend', 'first_yin']), text: '4 月与 7–8 月偏业绩窗口：优先低波动、防御与公告排雷，避免单纯追逐题材强度。' };
  if (month !== null && month >= 1 && month <= 3) return { strategies: new Set(['dawn', 'early_rise']), text: '1–3 月偏弹性：可重点观察主板破晓与早盘起爆，仍须通过质量和大盘滤网。' };
  return { strategies: new Set(['dawn', 'midday_pullback']), text: '当前月份无季节性偏向：按真实大盘状态、形态质量与策略时机执行。' };
}

export default function QuantPage() {
  const [view, setView] = useState<'scan' | 'tracker'>('scan');
  const [strategy, setStrategy] = useState<QuantStrategyKey>('dawn');
  const [paramsByStrategy, setParamsByStrategy] = useState<Record<QuantStrategyKey, QuantParams>>(() => Object.fromEntries(QUANT_STRATEGIES.map((item) => [item.key, { ...item.params }])) as Record<QuantStrategyKey, QuantParams>);
  const [mainBoardOnly, setMainBoardOnly] = useState(true);
  const [qualityEnabled, setQualityEnabled] = useState(true);
  const [qualityMaxGain20, setQualityMaxGain20] = useState(20);
  const [mode, setMode] = useState<QuantScanMode>('strict');
  const [priceBand, setPriceBand] = useState<QuantPriceBand>('all');
  const [riskScan, setRiskScan] = useState(true);
  const [hideHighRisk, setHideHighRisk] = useState(false);
  const [marketSentiment, setMarketSentiment] = useState<MarketSentiment | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [result, setResult] = useState<ScanData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [addedMonitor, setAddedMonitor] = useState<Set<string>>(new Set());
  const { addToWatchlist, isInWatchlist } = useWatchlist();
  const definition = useMemo(() => QUANT_STRATEGIES.find((item) => item.key === strategy)!, [strategy]);
  const params = paramsByStrategy[strategy];
  const recommendation = useMemo(() => environmentRecommendation(month, marketSentiment), [marketSentiment, month]);
  const visibleStocks = useMemo(() => (result?.stocks || []).filter((stock) => !hideHighRisk || !(stock.riskTags && stock.riskTags.length > 0)), [hideHighRisk, result]);
  const riskFailures = useMemo(() => (result?.stocks || []).filter((stock) => stock.riskStatus === 'error'), [result]);
  const resonance = useMemo(() => {
    const counts = new Map<string, number>();
    visibleStocks.forEach((stock) => { if (stock.industry) counts.set(stock.industry, (counts.get(stock.industry) || 0) + 1); });
    return [...counts.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
  }, [visibleStocks]);
  const modeLabel = mode === 'strict' ? '严格档' : '温和档';
  const priceBandLabel = priceBand === 'all' ? '不限' : priceBand === 'under15' ? '≤15元' : '3~8元（小资金分批）';
  const sentimentLabel = marketSentiment ? ({ red: '红灯', yellow: '黄灯', green: '绿灯' }[marketSentiment.level] || marketSentiment.level) : '未获取';
  const buildScanExport = () => formatQuantScanExport({
    stocks: visibleStocks,
    strategyName: definition.name,
    modeLabel,
    priceBandLabel,
    sentimentLabel,
    scanned: result?.scanned,
    candidates: result?.candidates,
  });

  // 月份只在客户端挂载后读取，避免服务端与本地时区产生 hydration 差异。
  useEffect(() => { setMonth(new Date().getMonth() + 1); }, []);

  const selectStrategy = (key: QuantStrategyKey) => {
    setStrategy(key); setResult(null); setError(''); setMessage('');
  };

  const scan = async () => {
    setLoading(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/quant/scan', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy, params, mainBoardOnly, qualityEnabled, qualityMaxGain20, mode, priceBand, riskScan }),
      });
      const json = await response.json() as { success: boolean; data?: ScanData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '真实行情扫描失败');
      setResult(json.data);
    } catch (reason) {
      setResult(null); setError(reason instanceof Error ? reason.message : '真实行情扫描失败');
    } finally { setLoading(false); }
  };

  const copyScan = async () => {
    if (!visibleStocks.length) return;
    const copied = await copyTextToClipboard(buildScanExport().markdown);
    if (copied) { setMessage('选股扫描结果已复制为 Markdown'); setError(''); }
    else setError('复制失败，请检查浏览器剪贴板权限后重试');
  };

  const downloadScan = () => {
    if (!visibleStocks.length) return;
    downloadTextFile(buildScanExport().csv, `quant-scan-${exportFileStamp()}.csv`, 'text/csv;charset=utf-8');
    setMessage('CSV 已开始下载，文件已带 UTF-8 BOM 供 Excel 直接打开');
  };

  const addMonitor = async (stock: QuantScanItem) => {
    setError('');
    try {
      const response = await fetch('/api/monitor/stocks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fullCode: stock.fullCode, name: stock.name }) });
      const json = await response.json() as { success: boolean; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '加入监控失败');
      setAddedMonitor((previous) => new Set(previous).add(stock.fullCode)); setMessage(`${stock.name} 已加入盘中监控`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '加入监控失败'); }
  };

  const trackStock = async (stock: QuantScanItem) => {
    try {
      const response = await fetch('/api/strategy-tracker', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ strategy, code: stock.code, fullCode: stock.fullCode, name: stock.name, price: stock.price, industry: stock.industry, changePercent: stock.changePercent, turnoverRate: stock.turnoverRate, qualityScore: stock.qualityScore, marketSentiment: marketSentiment?.level }),
      });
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
    <div className="h-full space-y-3 overflow-auto p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div><h1 className="flex items-center gap-2 text-lg font-semibold"><Activity className="h-5 w-5 text-blue-500" />全主板实战选股</h1><p className="mt-1 text-xs text-muted-foreground">真实快照初筛，真实日 K、VWAP、行业与公开公告复核；不使用模拟行情或推测风险。</p></div>
        <label className="flex cursor-pointer select-none items-center gap-2 text-xs"><input type="checkbox" checked={mainBoardOnly} onChange={(event) => setMainBoardOnly(event.target.checked)} className="accent-blue-500" /><ShieldCheck className="h-4 w-4 text-blue-500" />基础过滤（主板 / 非 ST / 上市满一年）</label>
      </div>
      <MarketSentimentBar onData={setMarketSentiment} />
      <div className="flex gap-2 border-b border-border/60 pb-2"><Button variant={view === 'scan' ? 'default' : 'ghost'} size="sm" onClick={() => setView('scan')}><Crosshair className="h-4 w-4" />实时策略扫描</Button><Button variant={view === 'tracker' ? 'default' : 'ghost'} size="sm" onClick={() => setView('tracker')}><LineChart className="h-4 w-4" />策略胜率追踪</Button></div>

      {view === 'scan' ? <>
        <div className="rounded-md border border-blue-500/20 bg-blue-500/5 px-3 py-2 text-xs text-muted-foreground"><span className="font-medium text-foreground">当前环境推荐：</span>{recommendation.text}</div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-7">
          {QUANT_STRATEGIES.map((item) => {
            const recommended = recommendation.strategies.has(item.key);
            const cautious = marketSentiment?.level === 'red' && offensiveStrategies.has(item.key);
            return <button key={item.key} onClick={() => selectStrategy(item.key)} className={cn('rounded-lg border p-3 text-left transition-colors', strategy === item.key ? 'border-blue-500 bg-blue-500/10' : 'border-border bg-card hover:bg-accent/50', recommended && strategy !== item.key && 'border-amber-500/50')}>
              <div className="flex items-center justify-between gap-2"><span className="text-sm font-medium">{item.name}</span>{strategy === item.key ? <Check className="h-4 w-4 text-blue-500" /> : recommended ? <Badge variant="outline" className="text-[10px] text-amber-500">环境推荐</Badge> : null}</div>
              <div className="mt-2 flex flex-wrap gap-1"><Badge variant="secondary" className="text-[10px] font-normal">{item.timeHint}</Badge><Badge variant="outline" className="text-[10px] font-normal">{operationType(item.key)}</Badge></div>
              <p className="mt-2 text-xs text-muted-foreground">{item.description}</p>{cautious && <p className="mt-2 text-[11px] text-amber-500">大盘红灯，进攻条件需谨慎并控制仓位。</p>}
            </button>;
          })}
        </div>

        <Card>
          <CardHeader className="border-b border-border/50 px-4 py-3"><CardTitle className="flex items-center gap-2 text-sm"><Filter className="h-4 w-4 text-blue-500" />{definition.name}参数与质量滤网</CardTitle></CardHeader>
          <CardContent className="space-y-4 p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs text-muted-foreground">扫描档位</span>
              {(['strict', 'gentle'] as QuantScanMode[]).map((item) => <Button key={item} size="sm" variant={mode === item ? 'default' : 'outline'} onClick={() => setMode(item)}>{item === 'strict' ? '严格档' : '温和档'}</Button>)}
              <span className="mx-2 h-4 w-px bg-border" /><span className="text-xs text-muted-foreground">价格带</span>
              {([['all', '不限'], ['under15', '≤15元'], ['small', '3~8元（小资金分批）']] as Array<[QuantPriceBand, string]>).map(([key, label]) => <Button key={key} size="sm" variant={priceBand === key ? 'default' : 'outline'} onClick={() => setPriceBand(key)}>{label}</Button>)}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9">
              {definition.paramDefs.map((field) => <label key={field.key} className="space-y-1.5 text-xs"><span className="text-muted-foreground">{field.label}{field.unit ? `（${field.unit}）` : ''}</span><Input type="number" min={field.min} max={field.max} step={field.step} value={params[field.key]} onChange={(event) => { const value = Number(event.target.value); setParamsByStrategy((previous) => ({ ...previous, [strategy]: { ...previous[strategy], [field.key]: value } })); }} className="h-8 tabular-nums" /></label>)}
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md border bg-muted/20 p-3 text-xs">
              <label className={cn('flex items-center gap-2', !qualityStrategies.has(strategy) && 'opacity-50')}><input type="checkbox" className="accent-blue-500" checked={qualityEnabled && qualityStrategies.has(strategy)} disabled={!qualityStrategies.has(strategy)} onChange={(event) => setQualityEnabled(event.target.checked)} />K 线质量滤网{qualityStrategies.has(strategy) ? '（默认开启）' : strategy === 'first_yin' ? '（首阴使用专属评分）' : '（本策略不适用）'}</label>
              <label className="flex items-center gap-2">20 日涨幅上限 <Input type="number" min={5} max={100} value={qualityMaxGain20} onChange={(event) => setQualityMaxGain20(Number(event.target.value))} className="h-7 w-20 tabular-nums" />%</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-blue-500" checked={riskScan} onChange={(event) => setRiskScan(event.target.checked)} />前 15 只轻量公告排雷</label>
              <label className="flex items-center gap-2"><input type="checkbox" className="accent-blue-500" checked={hideHighRisk} onChange={(event) => setHideHighRisk(event.target.checked)} />隐藏高危公告股</label>
              <span className="text-muted-foreground">质量滤网校验上影线、VWAP、MA20 与短期均线；抓取失败不会被当成无风险。</span>
            </div>
            <div className="flex flex-wrap items-center gap-3"><Button onClick={scan} disabled={loading} className="min-w-40">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{loading ? '正在获取并复核真实行情' : '开始全市场扫描'}</Button><Button variant="outline" size="sm" onClick={() => setParamsByStrategy((previous) => ({ ...previous, [strategy]: { ...definition.params } }))}>恢复默认参数</Button>{loading && <span className="text-xs text-muted-foreground">最多复核成交额前 100 只（红利前 160 只），公告仅检查最终前 15 只。</span>}</div>
          </CardContent>
        </Card>

        {error && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</div>}
        {message && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-sm text-emerald-500">{message}</div>}
        {result && mode === 'strict' && result.stocks.length < 3 && <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm text-amber-600">当前严格条件命中极少，说明符合条件的强势股稀缺，可切温和档观察但需谨慎控仓。</div>}
        {result && riskFailures.length > 0 && <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-4 py-2 text-xs text-amber-600">{riskFailures.length} 只候选的公告抓取失败，已单独标记“排雷失败”，不会按无风险处理，也不会被“隐藏高危”开关静默隐藏。</div>}

        {result && visibleStocks.length > 0 && <Card><CardContent className="flex flex-wrap items-center gap-2 p-3 text-xs"><span className="mr-2 font-medium">真实行业共振</span>{resonance.length ? resonance.map((item) => <Badge key={item.name} variant={item.count >= 2 ? 'default' : 'outline'} className={item.count >= 2 ? 'bg-orange-500/15 text-orange-500 hover:bg-orange-500/20' : ''}>{item.name} {item.count} 只{item.count >= 2 ? ' · 共振' : ''}</Badge>) : <span className="text-muted-foreground">行业接口未返回可聚合资料，不使用推测概念替代。</span>}</CardContent></Card>}

        <Card className="min-h-64">
          <CardHeader className="border-b border-border/50 px-4 py-3"><div className="flex flex-wrap items-center justify-between gap-2"><CardTitle className="text-sm">筛选结果 {result ? <Badge variant="secondary">显示 {visibleStocks.length} / {result.stocks.length} 只</Badge> : null}</CardTitle>{result && <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-muted-foreground">扫描 {result.scanned} 只，快照初筛 {result.candidates} 只 · 默认按综合质量分降序</span>{visibleStocks.length > 0 && <><Button variant="outline" size="sm" onClick={() => void copyScan()}><Copy className="h-3.5 w-3.5" />复制 Markdown</Button><Button variant="outline" size="sm" onClick={downloadScan}><Download className="h-3.5 w-3.5" />导出 CSV</Button></>}</div>}</div></CardHeader>
          <CardContent className="p-0">
            {result?.errors?.length ? <div className="border-b border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-600"><p className="font-medium">{result.errors.length} 只股票的历史行情复核失败，已明确跳过，未使用替代数据。</p><details className="mt-1"><summary className="cursor-pointer">查看失败明细</summary><div className="mt-2 max-h-32 space-y-1 overflow-auto">{result.errors.map((item) => <p key={item}>{item}</p>)}</div></details></div> : null}
            {!result && !loading ? <div className="py-16 text-center text-sm text-muted-foreground">选择策略并微调参数后，开始全市场真实扫描</div> : null}
            {loading ? <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />正在扫描，请勿重复提交</div> : null}
            {result && !loading && visibleStocks.length === 0 ? <div className="py-16 text-center text-sm text-muted-foreground">{result.stocks.length ? '候选均已被高危公告过滤；可关闭隐藏开关逐项复核。' : '当前真实行情下没有符合全部条件的股票'}</div> : null}
            {result && visibleStocks.length > 0 ? <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-xs"><thead className="bg-muted/40 text-muted-foreground"><tr><th className="px-4 py-2 text-left">代码 / 名称 / 行业</th><th className="px-3 py-2 text-right">质量分</th><th className="px-3 py-2 text-left">质量标签 / 公告风险</th><th className="px-3 py-2 text-right">现价</th><th className="px-3 py-2 text-right">涨幅 / 20日</th><th className="px-3 py-2 text-right">换手 / 量比</th><th className="px-3 py-2 text-right">总市值</th><th className="px-3 py-2 text-center">VWAP</th><th className="px-4 py-2 text-right">操作</th></tr></thead><tbody className="divide-y divide-border/50">
              {visibleStocks.map((stock) => <tr key={stock.fullCode} className="hover:bg-accent/40">
                <td className="px-4 py-2.5"><div className="font-medium">{stock.name}</div><div className="text-muted-foreground">{stock.fullCode}{stock.industry ? ` · ${stock.industry}` : ''}</div></td>
                <td className="px-3 py-2.5 text-right"><span className={cn('text-lg font-semibold tabular-nums', (stock.qualityScore || 0) >= 80 ? 'text-red-500' : (stock.qualityScore || 0) >= 65 ? 'text-amber-500' : 'text-muted-foreground')}>{stock.qualityScore ?? '--'}</span><span className="text-muted-foreground"> /100</span></td>
                <td className="max-w-[300px] whitespace-normal px-3 py-2.5"><div className="flex flex-wrap gap-1">{stock.qualityLabels?.map((label) => <Badge key={label} variant="outline" className="text-[10px]">{label}</Badge>)}{stock.qualityFailures?.map((label) => <Badge key={label} variant="outline" className="text-[10px] text-amber-500">扣分：{label}</Badge>)}{stock.riskTags?.map((label) => <Badge key={label} variant="destructive" className="text-[10px]">{label}</Badge>)}{stock.riskStatus === 'checked' && !stock.riskTags?.length && <Badge variant="outline" className="text-[10px] text-emerald-500">近期标题未命中高危词</Badge>}{stock.riskStatus === 'error' && <Badge variant="outline" className="text-[10px] text-amber-500" title={stock.riskError}>排雷失败</Badge>}</div></td>
                <td className="px-3 py-2.5 text-right font-medium tabular-nums">{stock.price.toFixed(2)}</td>
                <td className="px-3 py-2.5 text-right tabular-nums"><div className={stock.changePercent >= 0 ? 'text-red-500' : 'text-green-500'}>{stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%</div><div className="mt-1 text-muted-foreground">20日 {typeof stock.twentyDayChange === 'number' ? `${stock.twentyDayChange.toFixed(1)}%` : '--'}</div></td>
                <td className="px-3 py-2.5 text-right tabular-nums"><div>{stock.turnoverRate.toFixed(2)}%</div><div className="mt-1 text-muted-foreground">量比 {stock.volumeRatio.toFixed(2)}</div></td>
                <td className="px-3 py-2.5 text-right tabular-nums">{formatNumber(stock.marketCap / 1e8, 2)} 亿</td>
                <td className="px-3 py-2.5 text-center"><Badge variant={stock.aboveVwap ? 'default' : 'secondary'} className={stock.aboveVwap ? 'bg-red-500/15 text-red-500 hover:bg-red-500/20' : ''}>{stock.aboveVwap ? '站稳' : '未站稳'} · {stock.vwap.toFixed(2)}</Badge></td>
                <td className="px-4 py-2.5"><div className="flex justify-end gap-1"><RiskCheckButton code={stock.code} name={stock.name} /><Button size="sm" variant="outline" onClick={() => void addAuction(stock)}><CalendarPlus className="h-3.5 w-3.5" />竞价观察</Button><Button size="sm" variant="outline" onClick={() => void trackStock(stock)}><LineChart className="h-3.5 w-3.5" />追踪</Button><Button size="sm" variant="outline" disabled={addedMonitor.has(stock.fullCode)} onClick={() => void addMonitor(stock)}><BellPlus className="h-3.5 w-3.5" />{addedMonitor.has(stock.fullCode) ? '已监控' : '加入监控'}</Button><Button size="sm" variant="ghost" disabled={isInWatchlist(stock.fullCode)} onClick={() => { addToWatchlist(stock); setMessage(`${stock.name} 已加入自选股`); }}><Star className="h-3.5 w-3.5" />{isInWatchlist(stock.fullCode) ? '已自选' : '自选'}</Button></div></td>
              </tr>)}
            </tbody></table></div> : null}
          </CardContent>
        </Card>
      </> : <StrategyTrackerPanel />}
    </div>
  );
}
