'use client';

import { useState } from 'react';
import { Activity, Bell, Pause, Play, RefreshCw, Settings2, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { AlertPanel } from '@/components/alert-panel';
import { StockHeader } from '@/components/stock-header';
import { StockPoolList } from '@/components/stock-pool-list';
import { MarketSentimentBar } from '@/components/market-sentiment-bar';
import { ReportArchivePanel } from '@/components/report-archive-panel';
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
  const [tab, setTab] = useState<'live' | 'archive'>('live');
  const { settings, updateSettings } = monitor;

  const clearAll = async () => {
    setActionError('');
    try {
      const response = await fetch('/api/monitor/stocks?fullCode=all', { method: 'DELETE' });
      const json = await response.json() as { success: boolean; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '清空失败');
      await monitor.refreshStockPool();
    } catch (reason) {
      setActionError(reason instanceof Error ? reason.message : '清空失败');
    }
  };

  return <div className="h-full overflow-auto p-3 space-y-3">
    <StockHeader onSelectStock={(stock: SearchResult) => router.push(`/?code=${stock.fullCode}`)} />
    <MarketSentimentBar />
    <Card><CardContent className="p-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2"><Activity className="h-5 w-5 text-blue-500" /><span className="font-semibold">服务端 VWAP 常驻监控</span></div>
          <Badge variant="outline" className={monitor.isMonitoring ? 'text-emerald-500 border-emerald-500/30' : ''}><span className={cn('mr-1.5 inline-block h-2 w-2 rounded-full', monitor.isMonitoring ? 'bg-emerald-500' : 'bg-gray-500')} />{monitor.sleepReason}</Badge>
          <span className="text-xs text-muted-foreground">股票 {monitor.pool.length} 只 · 信号 {monitor.totalAlertCount} 次 · 本轮扫描 {monitor.scannedCount} 只</span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="outline" size="sm" onClick={() => void monitor.toggleMonitoring()}>{monitor.monitoring ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{monitor.monitoring ? '暂停' : '启动'}</Button>
          <Button variant="ghost" size="icon" onClick={monitor.toggleSound} title="声音提醒">{monitor.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}</Button>
          <Button variant="ghost" size="icon" onClick={() => void monitor.toggleNotification()} title="浏览器通知"><Bell className={cn('h-4 w-4', monitor.browserNotify && 'text-orange-500')} /></Button>
          <Button variant="ghost" size="icon" onClick={() => void monitor.refreshStockPool()} disabled={monitor.running} title="请求服务端执行一次真实扫描"><RefreshCw className={cn('h-4 w-4', monitor.running && 'animate-spin')} /></Button>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 text-[11px] text-muted-foreground"><span>最近扫描：{monitor.lastUpdate || '尚未扫描'}</span><span>浏览器仅同步服务端状态；关闭页面不中断监控</span><span>钉钉配置：{monitor.dingtalkConfigured ? '已加载' : '未配置'}</span></div>
    </CardContent></Card>

    <Card><CardContent className="p-3">
      <div className="flex items-center gap-2 mb-3 text-sm font-medium"><Settings2 className="h-4 w-4 text-blue-500" />服务端信号参数与推送</div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-3 items-end">
        <label className="text-xs space-y-1"><span className="text-muted-foreground">放量倍数</span><Input type="number" min="1" max="20" step="0.1" value={settings.volumeMultiple} onChange={(event) => updateSettings({ volumeMultiple: Number(event.target.value) })} className="h-8 tabular-nums" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">低吸偏离（%）</span><Input type="number" min="-20" max="-0.1" step="0.1" value={settings.lowDeviation} onChange={(event) => updateSettings({ lowDeviation: Number(event.target.value) })} className="h-8 tabular-nums" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">高抛偏离（%）</span><Input type="number" min="0.1" max="20" step="0.1" value={settings.highDeviation} onChange={(event) => updateSettings({ highDeviation: Number(event.target.value) })} className="h-8 tabular-nums" /></label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.requireAboveVwap} onChange={(event) => updateSettings({ requireAboveVwap: event.target.checked })} />现价高于 VWAP</label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.requireTwoMinutes} onChange={(event) => updateSettings({ requireTwoMinutes: event.target.checked })} />连续 2 分钟放量</label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.turnConfirmation} onChange={(event) => updateSettings({ turnConfirmation: event.target.checked })} />做 T 拐头确认</label>
        <label className="flex h-8 items-center gap-2 text-xs"><input type="checkbox" className="accent-blue-500" checked={settings.dingtalkEnabled} onChange={(event) => updateSettings({ dingtalkEnabled: event.target.checked })} />服务端钉钉推送</label>
        <div className="text-[11px] text-muted-foreground">参数防抖保存到服务端文件<br />同股同类冷却 15 分钟</div>
      </div>
    </CardContent></Card>

    <Card><CardContent className="p-3 space-y-3">
      <div className="text-sm font-medium">多日波段阈值与定时任务</div>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3 items-end">
        <label className="text-xs space-y-1"><span className="text-muted-foreground">MA5/10 回踩偏差 ±%</span><Input type="number" min="0.1" max="10" step="0.1" value={settings.waveMaDeviation} onChange={(event) => updateSettings({ waveMaDeviation: Number(event.target.value) })} className="h-8" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">最大浮盈触发 %</span><Input type="number" min="1" max="100" value={settings.waveProfitTrigger} onChange={(event) => updateSettings({ waveProfitTrigger: Number(event.target.value) })} className="h-8" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">最高点回撤 %</span><Input type="number" min="0.5" max="50" step="0.1" value={settings.waveDrawback} onChange={(event) => updateSettings({ waveDrawback: Number(event.target.value) })} className="h-8" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">巨量换手率 %</span><Input type="number" min="1" max="100" value={settings.waveTurnoverLimit} onChange={(event) => updateSettings({ waveTurnoverLimit: Number(event.target.value) })} className="h-8" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">日内高点回落 %</span><Input type="number" min="0.5" max="30" step="0.1" value={settings.waveHighDrawback} onChange={(event) => updateSettings({ waveHighDrawback: Number(event.target.value) })} className="h-8" /></label>
        <label className="text-xs space-y-1"><span className="text-muted-foreground">正 T 失效跌破 %</span><Input type="number" min="0.1" max="20" step="0.1" value={settings.tFailurePercent} onChange={(event) => updateSettings({ tFailurePercent: Number(event.target.value) })} className="h-8" /></label>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs">
        <label><input type="checkbox" className="mr-1 accent-blue-500" checked={settings.heartbeatEnabled} onChange={(event) => updateSettings({ heartbeatEnabled: event.target.checked })} />09:15 盘前心跳</label>
        <label><input type="checkbox" className="mr-1 accent-blue-500" checked={settings.auctionReportEnabled} onChange={(event) => updateSettings({ auctionReportEnabled: event.target.checked })} />09:25:30 竞价战报</label>
        <label><input type="checkbox" className="mr-1 accent-blue-500" checked={settings.tailReportEnabled} onChange={(event) => updateSettings({ tailReportEnabled: event.target.checked })} />14:35 尾盘战报</label>
        <label><input type="checkbox" className="mr-1 accent-blue-500" checked={settings.closeReportEnabled} onChange={(event) => updateSettings({ closeReportEnabled: event.target.checked })} />15:05 盘后复盘池</label>
        <span className="text-muted-foreground">法定休市日静默；同一交易日自动防重发</span>
      </div>
    </CardContent></Card>

    {(monitor.error || actionError) && <div role="alert" className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{actionError || monitor.error}</div>}
    {monitor.errors.length > 0 && <div className="rounded-md border border-amber-500/30 p-3 text-xs text-amber-500">{monitor.errors.map((item) => <div key={item}>{item}</div>)}</div>}

    <div className="flex gap-1 border-b border-border/60"><Button variant={tab === 'live' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('live')}>实时监控</Button><Button variant={tab === 'archive' ? 'default' : 'ghost'} size="sm" onClick={() => setTab('archive')}>历史战报与预警归档</Button></div>
    {tab === 'live' ? <>
      <div className="grid grid-cols-1 xl:grid-cols-[380px_minmax(0,1fr)] gap-3 min-h-[560px]">
        <StockPoolList stocks={monitor.pool} selectedStock={null} onSelectStock={() => undefined} onRefresh={() => void monitor.refreshStockPool()} refreshing={monitor.running} onAddStock={(stock) => monitor.addStock(stock.code, stock.name, stock.market)} onRemoveStock={monitor.removeStock} onClearAll={() => void clearAll()} onSaveWave={monitor.updateWave} />
        <div className="min-h-[560px]"><AlertPanel alerts={monitor.alerts} totalAlerts={monitor.totalAlertCount} /></div>
      </div>
      <div className="flex justify-end"><Button variant="ghost" size="sm" disabled={!monitor.alerts.length} onClick={() => void monitor.clearAlerts()}><Trash2 className="h-3.5 w-3.5" />清空当前预警</Button></div>
    </> : <ReportArchivePanel />}
  </div>;
}
