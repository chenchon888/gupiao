'use client';

import { useState } from 'react';
import { Activity, Bell, Pause, Play, RefreshCw, Settings2, Volume2, VolumeX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AlertPanel } from '@/components/alert-panel';
import { IntradayChart } from '@/components/intraday-chart';
import { StockHeader } from '@/components/stock-header';
import { StockPoolList } from '@/components/stock-pool-list';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useMonitor } from '@/hooks/use-monitor';
import { cn } from '@/lib/utils';
import type { SearchResult } from '@/types/stock';

export default function MonitorPage() {
  const router = useRouter();
  const monitor = useMonitor();
  const [actionError, setActionError] = useState('');
  const { settings, updateSettings } = monitor;

  const clearAll = async () => {
    setActionError('');
    try {
      const response = await fetch('/api/monitor/stocks?fullCode=all', { method: 'DELETE' });
      const json = await response.json() as { success: boolean; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '清空失败');
      await monitor.refreshStockPool();
    } catch (reason) { setActionError(reason instanceof Error ? reason.message : '清空失败'); }
  };

  return <div className="h-full overflow-auto p-3 space-y-3">
    <StockHeader onSelectStock={(stock: SearchResult) => router.push(`/?code=${stock.fullCode}`)} />
    <Card><CardContent className="p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-blue-500" /><span className="font-semibold">盘中 VWAP 异动监控</span></div>
          <Badge variant="outline" className={monitor.marketOpen ? 'text-emerald-500 border-emerald-500/30' : ''}><span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', monitor.marketOpen ? 'bg-emerald-500' : 'bg-gray-500')} />{monitor.sleepReason}</Badge>
          <span className="text-xs text-muted-foreground">监控 {monitor.stockPool.length} 只 · 信号 {monitor.totalAlertCount} 次</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={monitor.toggleMonitoring}>{monitor.monitoring ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{monitor.monitoring ? '暂停' : '启动'}</Button>
          <Button variant="ghost" size="icon" onClick={monitor.toggleSound} title="声音提醒">{monitor.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</Button>
          <Button variant="ghost" size="icon" onClick={() => void monitor.toggleNotification()} title="浏览器通知"><Bell className={cn('h-4 w-4', monitor.notificationEnabled && 'text-orange-500')} /></Button>
          <Button variant="ghost" size="icon" onClick={() => void monitor.refreshStockPool()} disabled={monitor.refreshing} title="手动刷新真实行情"><RefreshCw className={cn('h-4 w-4', monitor.refreshing && 'animate-spin')} /></Button>
        </div>
      </div>
    </CardContent></Card>

    <Card><CardContent className="p-3">
      <div className="flex items-center gap-2 mb-3 text-sm font-medium"><Settings2 className="h-4 w-4 text-blue-500" />信号参数与推送</div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-3 items-end">
        <label className="text-xs space-y-1"><span className="text-muted-foreground">放量倍数</span><Input type="number" min="1" max="20" step="0.1" value={settings.volumeMultiple} onChange={(event) => updateSettings({ volumeMultiple: Number(event.target.value) })} className="h-8 tabular-nums" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">低吸偏离（%）</span><Input type="number" min="-20" max="-0.1" step="0.1" value={settings.lowDeviation} onChange={(event) => updateSettings({ lowDeviation: Number(event.target.value) })} className="h-8 tabular-nums" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">高抛偏离（%）</span><Input type="number" min="0.1" max="20" step="0.1" value={settings.highDeviation} onChange={(event) => updateSettings({ highDeviation: Number(event.target.value) })} className="h-8 tabular-nums" /></label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.requireAboveVwap} onChange={(event) => updateSettings({ requireAboveVwap: event.target.checked })} />现价高于 VWAP</label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.requireTwoMinutes} onChange={(event) => updateSettings({ requireTwoMinutes: event.target.checked })} />连续 2 分钟放量</label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.dingtalkEnabled} onChange={(event) => updateSettings({ dingtalkEnabled: event.target.checked })} />钉钉推送</label>
        <div className="text-[11px] text-muted-foreground">服务端机器人：{monitor.dingtalkConfigured ? <span className="text-emerald-500">已配置</span> : '未连接或等待首次检测'}<br />同股同类冷却 15 分钟</div>
      </div>
    </CardContent></Card>

    {(monitor.error || actionError) && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{actionError || monitor.error}</div>}

    <div className="grid grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)] gap-3 min-h-[620px]">
      <StockPoolList stocks={monitor.stockPool} selectedStock={monitor.selectedStock} onSelectStock={monitor.setSelectedStock} onRefresh={() => void monitor.refreshStockPool()} refreshing={monitor.refreshing} currentPrices={monitor.currentPrices} currentChanges={monitor.currentChanges} onAddStock={(stock) => monitor.addStock(stock.code, stock.name, stock.market)} onRemoveStock={monitor.removeStock} onClearAll={() => void clearAll()} />
      <div className="grid grid-rows-[auto_minmax(300px,1fr)] gap-3 min-w-0">
        <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-3 min-h-[260px]">
          <Card><CardContent className="p-4">{monitor.selectedStock ? <>
            <div className="flex justify-between"><div><div className="text-lg font-semibold">{monitor.selectedStock.name}</div><div className="text-xs text-muted-foreground">{monitor.selectedStock.fullCode}</div></div><Badge variant="outline">{monitor.selectedStock.market}</Badge></div>
            <div className={cn('mt-4 text-3xl font-semibold tabular-nums', monitor.selectedStock.changePercent >= 0 ? 'text-red-500' : 'text-green-500')}>{monitor.selectedStock.price > 0 ? monitor.selectedStock.price.toFixed(2) : '--'}</div>
            <div className="text-sm tabular-nums">{monitor.selectedStock.price > 0 ? `${monitor.selectedStock.changePercent >= 0 ? '+' : ''}${monitor.selectedStock.changePercent.toFixed(2)}%` : '等待交易时段真实行情'}</div>
            <div className="grid grid-cols-2 gap-2 mt-4 text-xs"><div className="rounded bg-muted/40 p-2"><span className="text-muted-foreground">VWAP</span><div className="mt-1 font-medium tabular-nums">{monitor.selectedStock.vwap > 0 ? monitor.selectedStock.vwap.toFixed(3) : '--'}</div></div><div className="rounded bg-muted/40 p-2"><span className="text-muted-foreground">换手率</span><div className="mt-1 font-medium tabular-nums">{monitor.selectedStock.turnoverRate.toFixed(2)}%</div></div><div className="rounded bg-muted/40 p-2"><span className="text-muted-foreground">今开</span><div className="mt-1 tabular-nums">{monitor.selectedStock.todayOpen || '--'}</div></div><div className="rounded bg-muted/40 p-2"><span className="text-muted-foreground">昨收</span><div className="mt-1 tabular-nums">{monitor.selectedStock.preClose || '--'}</div></div></div>
          </> : <div className="text-sm text-muted-foreground">请选择监控股票</div>}</CardContent></Card>
          <AlertPanel alerts={monitor.alerts} totalAlerts={monitor.totalAlertCount} />
        </div>
        <Card className="min-h-[320px]"><CardContent className="h-full p-0">{monitor.selectedStock && monitor.intradayData.length > 0 ? <IntradayChart data={monitor.intradayData} preClose={monitor.intradayPreClose} lowBuyZone={monitor.lowBuyZone} highSellZone={monitor.highSellZone} stockName={monitor.selectedStock.name} currentPrice={monitor.currentPrices[monitor.selectedStock.fullCode]} /> : <div className="h-full flex items-center justify-center text-sm text-muted-foreground">{monitor.marketOpen ? '正在等待真实分时数据' : '非交易时段自动休眠，不请求分时行情'}</div>}</CardContent></Card>
      </div>
    </div>
  </div>;
}
