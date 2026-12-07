'use client';

import { useState } from 'react';
import { AlertTriangle, ArrowDown, ArrowUp, BarChart3, Download, Loader2, RefreshCw, RotateCcw, Search, ShieldAlert, Upload, Wallet } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { FEE_PRESETS, useSimTrading, type FeeBreakdown } from '@/hooks/use-sim-trading';
import { PositionCalculator } from '@/components/position-calculator';
import { cn } from '@/lib/utils';
import type { SearchResult } from '@/types/stock';

function money(value: number) { return `¥${value.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
function FeeDetail({ fees }: { fees: FeeBreakdown }) { return <div className="text-[11px] leading-5 text-muted-foreground"><div>佣金 {money(fees.commission)}</div><div>印花税 {money(fees.stampTax)} · 过户费 {money(fees.transferFee)}</div><div className="text-foreground">合计 {money(fees.total)}</div></div>; }

export default function SimTradingPage() {
  const trading = useSimTrading();
  const { account, holdings, trades } = trading;
  const [direction, setDirection] = useState<'buy' | 'sell'>('buy');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [shares, setShares] = useState(100);
  const [reason, setReason] = useState('');
  const [stopLoss, setStopLoss] = useState(-5);
  const [trailingProfit, setTrailingProfit] = useState(8);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const config = FEE_PRESETS[account.feePreset];
  const importFile = async (file?: File) => {
    if (!file) return;
    setError(''); setMessage('');
    try { await trading.importBackup(file); setMessage('服务端账户已从 JSON 备份恢复'); }
    catch (reason) { setError(reason instanceof Error ? reason.message : '备份导入失败'); }
  };
  const marketValue = holdings.reduce((sum, item) => sum + item.marketValue, 0);
  const totalAssets = account.cash + marketValue;
  const totalProfit = totalAssets - account.initialCash;
  const disciplineHoldings = holdings.filter((item) => item.disciplineStatus !== 'normal' || item.halfProfitAlert || item.staleAlert || item.ma5BreakAlert);

  const search = async (value: string) => {
    setQuery(value);
    if (!value.trim()) { setResults([]); return; }
    try {
      const response = await fetch(`/api/stock/search?q=${encodeURIComponent(value)}`);
      const json = await response.json() as { success: boolean; data?: SearchResult[]; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '搜索失败');
      setResults(json.data || []);
    } catch (reasonValue) { setResults([]); setError(reasonValue instanceof Error ? reasonValue.message : '搜索失败'); }
  };

  const submit = async () => {
    setSubmitting(true); setMessage(''); setError('');
    try {
      const result = direction === 'buy' ? await trading.buyStock(code, name, shares, reason, stopLoss, trailingProfit) : await trading.sellStock(code, shares);
      if (!result.success) throw new Error(result.error || '交易失败');
      setMessage(`${direction === 'buy' ? '买入' : '卖出'}已按真实行情成交，费用已计入账户`);
      if (direction === 'buy') setReason('');
    } catch (reasonValue) { setError(reasonValue instanceof Error ? reasonValue.message : '交易失败'); }
    finally { setSubmitting(false); }
  };

  const refresh = async () => {
    setError(''); setMessage('');
    try { await trading.refreshPrices(); setMessage('持仓已按真实行情刷新'); }
    catch (reasonValue) { setError(reasonValue instanceof Error ? reasonValue.message : '行情刷新失败'); }
  };
  const protectBreakEven = async (fullCode: string) => {
    setError(''); setMessage('');
    const result = await trading.protectBreakEven(fullCode);
    if (!result.success) { setError(result.error || '底仓保本设置失败'); return; }
    setMessage('剩余底仓止损线已上移至含费保本卖出价，并开启真实 MA5 跌破提醒');
  };

  return <div className="h-full overflow-auto p-3 space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-lg font-semibold flex items-center gap-2"><Wallet className="h-5 w-5 text-blue-500" />A 股真实成本模拟交易</h1><p className="text-xs text-muted-foreground mt-1">真实行情成交 · T+1 · 整手交易 · 费用精算 · 止损与移动止盈</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={trading.exportBackup}><Download className="h-4 w-4" />导出备份</Button><Button variant="outline" size="sm" onClick={() => document.getElementById('sim-backup-input')?.click()}><Upload className="h-4 w-4" />导入恢复</Button><input id="sim-backup-input" type="file" accept="application/json,.json" className="hidden" onChange={(event) => { void importFile(event.target.files?.[0]); event.target.value = ''; }} /><Button variant="outline" size="sm" onClick={() => void refresh()} disabled={trading.loading || !holdings.length}>{trading.loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}刷新真实持仓</Button><Button variant="ghost" size="sm" onClick={trading.resetAccount}><RotateCcw className="h-4 w-4" />重置账户</Button></div></div>

    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {[['总资产', money(totalAssets), ''], ['可用资金', money(account.cash), ''], ['持仓市值', money(marketValue), ''], ['累计收益', `${totalProfit >= 0 ? '+' : ''}${money(totalProfit)}（${(totalProfit / account.initialCash * 100).toFixed(2)}%）`, totalProfit >= 0 ? 'text-red-500' : 'text-green-500']].map(([label, value, color]) => <Card key={label}><CardContent className="p-4"><div className="text-xs text-muted-foreground">{label}</div><div className={cn('mt-2 text-xl font-semibold tabular-nums', color)}>{value}</div></CardContent></Card>)}
    </div>

    <Card><CardHeader className="py-3 px-4 border-b border-border/50"><CardTitle className="text-sm flex items-center gap-2"><BarChart3 className="h-4 w-4 text-blue-500" />纪律复盘统计</CardTitle></CardHeader><CardContent className="grid grid-cols-2 md:grid-cols-4 gap-4 p-4">{[
      ['总成交笔数', `${trading.review.totalTrades} 笔`, `其中已平仓 ${trading.review.closedTrades} 笔`],
      ['平仓胜率', `${trading.review.winRate.toFixed(1)}%`, '仅统计含已实现盈亏的卖出'],
      ['盈亏比', Number.isFinite(trading.review.profitLossRatio) ? trading.review.profitLossRatio.toFixed(2) : trading.review.profitLossRatio > 0 ? '∞' : '--', '总盈利 / 总亏损绝对值'],
      ['累计手续费', money(trading.review.totalFees), '佣金、印花税与过户费合计'],
    ].map(([label, value, hint]) => <div key={label}><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-xl font-semibold tabular-nums">{value}</div><div className="mt-1 text-[11px] text-muted-foreground">{hint}</div></div>)}</CardContent></Card>

    <Card><CardContent className="p-3 flex flex-wrap items-center gap-x-6 gap-y-3">
      <div className="flex items-center gap-2 text-sm"><span className="text-muted-foreground">费率方案</span><Button size="sm" variant={account.feePreset === 'low' ? 'default' : 'outline'} onClick={() => trading.setFeePreset('low')}>万 0.854 · 最低 1 元</Button><Button size="sm" variant={account.feePreset === 'standard' ? 'default' : 'outline'} onClick={() => trading.setFeePreset('standard')}>万 2.5 · 最低 5 元</Button><Button size="sm" variant={account.feePreset === 'etf' ? 'default' : 'outline'} onClick={() => trading.setFeePreset('etf')}>场内 ETF · 万 0.6 · 最低 0.2 元</Button></div>
      <div className="text-xs text-muted-foreground">{account.feePreset === 'etf' ? 'ETF 免印花税、免过户费' : '股票卖出印花税 0.05% · 买卖双边过户费 0.001%'} · 当前最低佣金 {money(config.minCommission)}</div>
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={account.dingtalkEnabled} onChange={(event) => trading.setDingtalkEnabled(event.target.checked)} />成交与纪律预警同步钉钉</label>
      <div className="flex flex-wrap items-center gap-2 text-xs"><span className="text-muted-foreground">持仓纪律</span><label className="flex items-center gap-1">半仓止盈 +<Input type="number" min="0.1" max="100" step="0.5" value={account.halfProfitPercent} onChange={(event) => trading.setDisciplineSettings({ halfProfitPercent: Number(event.target.value) })} className="h-7 w-16 px-2 tabular-nums" />%</label><label className="flex items-center gap-1">持有超过<Input type="number" min="1" max="250" step="1" value={account.staleTradingDays} onChange={(event) => trading.setDisciplineSettings({ staleTradingDays: Number(event.target.value) })} className="h-7 w-16 px-2 tabular-nums" />日</label><label className="flex items-center gap-1">浮盈不足<Input type="number" min="0" max="100" step="0.5" value={account.staleProfitPercent} onChange={(event) => trading.setDisciplineSettings({ staleProfitPercent: Number(event.target.value) })} className="h-7 w-16 px-2 tabular-nums" />% 提醒</label></div>
    </CardContent></Card>

    {disciplineHoldings.length > 0 && <div className="space-y-2">{disciplineHoldings.map((holding) => <div key={holding.stockCode} role="alert" className={cn('rounded-md border-2 p-4 flex items-start gap-3', holding.disciplineStatus === 'stop_loss' ? 'border-green-500 bg-green-500/10 text-green-500' : 'border-amber-500 bg-amber-500/10 text-amber-500')}><ShieldAlert className="h-5 w-5 shrink-0" /><div className="space-y-1"><div className="font-semibold">{holding.stockName}（{holding.stockCode}）持仓纪律提醒</div><div className="flex flex-wrap gap-1">{holding.halfProfitAlert && <Badge className="bg-amber-500 text-black">半仓止盈提示</Badge>}{holding.staleAlert && <Badge variant="outline" className="border-amber-500">资金僵死/时间止损</Badge>}{holding.ma5BreakAlert && <Badge variant="outline" className="border-amber-500">跌破 MA5</Badge>}{holding.disciplineStatus === 'stop_loss' && <Badge variant="outline">触及止损线</Badge>}{holding.disciplineStatus === 'trailing_profit' && <Badge variant="outline">移动止盈回撤</Badge>}</div><div className="text-sm">收益率 {holding.profitPercent.toFixed(2)}%，已持有 {holding.holdingTradingDays} 个交易日，最高浮盈 {holding.highestProfitPercent.toFixed(2)}%{holding.ma5 ? `，MA5 ${holding.ma5.toFixed(2)}` : ''}。请按买入纪律复核，提醒不构成买卖建议。</div></div></div>)}</div>}
    <PositionCalculator />

    {(error || trading.error) && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error || trading.error}</div>}
    {trading.warnings.length > 0 && <div className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">{trading.warnings.map((warning) => <p key={warning}>{warning}</p>)}</div>}
    {message && <div className="rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm text-emerald-500">{message}</div>}

    <div className="grid grid-cols-1 2xl:grid-cols-[minmax(0,1fr)_360px] gap-3">
      <div className="space-y-3 min-w-0">
        <Card><CardHeader className="py-3 px-4"><CardTitle className="text-sm">持仓与保本价</CardTitle></CardHeader><CardContent className="p-0 overflow-x-auto"><table className="w-full text-xs whitespace-nowrap"><thead className="bg-muted/40 text-muted-foreground"><tr><th className="p-3 text-left">股票 / 买入理由</th><th className="p-2 text-right">持仓 / 可卖</th><th className="p-2 text-right">现价 / 成本</th><th className="p-2 text-right">保本卖出价</th><th className="p-2 text-right">收益</th><th className="p-2 text-left">累计费用</th><th className="p-2 text-center">纪律</th><th className="p-3 text-right">操作</th></tr></thead><tbody className="divide-y divide-border/50">{holdings.map((holding) => <tr key={holding.stockCode} className={holding.disciplineStatus !== 'normal' ? 'bg-amber-500/5' : ''}><td className="p-3"><div className="font-medium">{holding.stockName} <span className="text-muted-foreground">{holding.stockCode}</span></div><div className="max-w-52 truncate text-[11px] text-muted-foreground" title={holding.buyReason}>{holding.buyReason}</div><div className="text-[11px] text-muted-foreground">持有 {holding.holdingTradingDays} 个交易日{holding.partialSold ? ' · 已部分止盈' : ''}{holding.breakEvenProtected ? ' · 底仓保本' : ''}</div></td><td className="p-2 text-right tabular-nums">{holding.shares} / {holding.availableShares}</td><td className="p-2 text-right tabular-nums">{holding.currentPrice.toFixed(2)}<br /><span className="text-muted-foreground">{holding.avgCost.toFixed(3)}</span>{holding.ma5 && <><br /><span className="text-muted-foreground">MA5 {holding.ma5.toFixed(2)}</span></>}</td><td className="p-2 text-right font-semibold tabular-nums text-blue-500">{holding.breakEvenPrice.toFixed(2)}</td><td className={cn('p-2 text-right tabular-nums', holding.profit >= 0 ? 'text-red-500' : 'text-green-500')}>{money(holding.profit)}<br />{holding.profitPercent.toFixed(2)}%</td><td className="p-2"><div>买 {money(holding.totalBuyFees)} · 卖 {money(holding.totalSellFees)}</div><div className="font-medium">累计 {money(holding.totalFees)}</div></td><td className="p-2 text-center"><Badge variant="outline" className={holding.disciplineStatus === 'normal' ? '' : 'border-amber-500 text-amber-500'}>{holding.disciplineStatus === 'normal' ? `止损 ${holding.stopLoss}% / 止盈 +${holding.trailingProfit}%` : holding.disciplineStatus === 'stop_loss' ? '止损触发' : '止盈回撤'}</Badge></td><td className="p-3 text-right"><div className="flex justify-end gap-1">{holding.partialSold && !holding.breakEvenProtected && <Button size="sm" variant="outline" onClick={() => void protectBreakEven(holding.stockCode)}>底仓保本</Button>}<Button size="sm" variant="outline" onClick={() => { setDirection('sell'); setCode(holding.stockCode); setName(holding.stockName); setShares(Math.floor(holding.availableShares / 100) * 100 || 100); }}>卖出</Button></div></td></tr>)}</tbody></table>{!holdings.length && <div className="p-10 text-center text-sm text-muted-foreground">暂无持仓，请从右侧按真实行情买入</div>}</CardContent></Card>

        <Card><CardHeader className="py-3 px-4"><CardTitle className="text-sm">成交记录与扣费明细</CardTitle></CardHeader><CardContent className="p-0 overflow-x-auto"><table className="w-full text-xs whitespace-nowrap"><thead className="bg-muted/40 text-muted-foreground"><tr><th className="p-3 text-left">时间 / 股票</th><th className="p-2 text-center">方向</th><th className="p-2 text-right">价格 / 数量</th><th className="p-2 text-right">成交额 / 净额</th><th className="p-2 text-left">费用明细</th><th className="p-3 text-left">理由</th></tr></thead><tbody className="divide-y divide-border/50">{trades.map((trade) => <tr key={trade.id}><td className="p-3"><div>{new Date(trade.timestamp).toLocaleString('zh-CN')}</div><div className="font-medium">{trade.stockName} {trade.stockCode}</div></td><td className={cn('p-2 text-center font-medium', trade.type === 'buy' ? 'text-red-500' : 'text-green-500')}>{trade.type === 'buy' ? <ArrowUp className="inline h-3 w-3" /> : <ArrowDown className="inline h-3 w-3" />}{trade.type === 'buy' ? '买入' : '卖出'}</td><td className="p-2 text-right tabular-nums">{trade.price.toFixed(3)}<br />{trade.shares} 股</td><td className="p-2 text-right tabular-nums">{money(trade.amount)}<br /><span className="text-muted-foreground">{money(trade.netAmount)}</span></td><td className="p-2"><FeeDetail fees={trade.fees} /></td><td className="p-3 max-w-48 truncate" title={trade.reason}>{trade.reason}</td></tr>)}</tbody></table>{!trades.length && <div className="p-8 text-center text-sm text-muted-foreground">暂无成交记录</div>}</CardContent></Card>
      </div>

      <Card className="h-fit 2xl:sticky 2xl:top-3"><CardHeader className="py-3 px-4"><CardTitle className="text-sm">交易面板</CardTitle></CardHeader><CardContent className="p-4 space-y-3">
        <div className="grid grid-cols-2 gap-2"><Button variant={direction === 'buy' ? 'default' : 'outline'} onClick={() => setDirection('buy')}>买入</Button><Button variant={direction === 'sell' ? 'default' : 'outline'} onClick={() => setDirection('sell')}>卖出</Button></div>
        <div className="relative"><Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => void search(event.target.value)} placeholder="搜索主板股票或场内 ETF" className="pl-8" />{results.length > 0 && <div className="absolute z-30 top-full left-0 right-0 mt-1 max-h-52 overflow-auto rounded-md border bg-popover shadow-lg">{results.map((stock) => <button key={stock.fullCode} className="w-full p-2 text-left text-xs hover:bg-accent" onClick={() => { setCode(stock.fullCode); setName(stock.name); setQuery(''); setResults([]); }}>{stock.name} <span className="text-muted-foreground">{stock.fullCode}</span></button>)}</div>}</div>
        <div className="grid grid-cols-2 gap-2"><label className="text-xs space-y-1"><span className="text-muted-foreground">股票代码</span><Input value={code} onChange={(event) => setCode(event.target.value)} placeholder="SH600519" /></label><label className="text-xs space-y-1"><span className="text-muted-foreground">名称</span><Input value={name} onChange={(event) => setName(event.target.value)} /></label></div>
        <label className="block text-xs space-y-1"><span className="text-muted-foreground">数量（100 股整数倍）</span><Input type="number" min="100" step="100" value={shares} onChange={(event) => setShares(Number(event.target.value))} className="tabular-nums" /></label>
        {direction === 'buy' && <><label className="block text-xs space-y-1"><span>买入理由 <b className="text-destructive">必填</b></span><Textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="例如：尾盘放量站稳 VWAP，止损与仓位计划明确" className="min-h-20" /></label><div className="grid grid-cols-2 gap-2"><label className="text-xs space-y-1"><span className="text-muted-foreground">止损线（%）</span><Input type="number" max="-0.1" step="0.5" value={stopLoss} onChange={(event) => setStopLoss(Number(event.target.value))} /></label><label className="text-xs space-y-1"><span className="text-muted-foreground">移动止盈线（%）</span><Input type="number" min="0.1" step="0.5" value={trailingProfit} onChange={(event) => setTrailingProfit(Number(event.target.value))} /></label></div></>}
        <div className="rounded-md bg-muted/40 p-3 text-[11px] text-muted-foreground space-y-1"><p>佣金 {account.feePreset === 'low' ? '万 0.854，最低 1 元' : account.feePreset === 'standard' ? '万 2.5，最低 5 元' : 'ETF 万 0.6，最低 0.2 元'}；{account.feePreset === 'etf' ? '免印花税与过户费' : '股票卖出印花税 0.05%，双边过户费 0.001%'}。</p><p>买入当日可卖为 0，下一交易日自动转为可卖。移动止盈在浮盈曾达到设定线后，回落跌破该线时提醒。</p></div>
        <Button className="w-full" disabled={submitting || !code || (direction === 'buy' && !reason.trim())} onClick={() => void submit()}>{submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : direction === 'buy' ? <ArrowUp className="h-4 w-4" /> : <ArrowDown className="h-4 w-4" />}{submitting ? '正在获取真实行情并成交' : `确认${direction === 'buy' ? '买入' : '卖出'}`}</Button>
        <div className="flex items-start gap-2 text-[11px] text-muted-foreground"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />模拟交易不构成投资建议；真实行情接口失败时不会按假价格成交。</div>
      </CardContent></Card>
    </div>
  </div>;
}
