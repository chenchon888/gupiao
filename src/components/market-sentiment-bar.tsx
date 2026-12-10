'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import type { MarketSentiment } from '@/lib/market-sentiment';
import { cn } from '@/lib/utils';

export function MarketSentimentBar({ onData }: { onData?: (data: MarketSentiment | null) => void }) {
  const [data, setData] = useState<MarketSentiment | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/market/sentiment', { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: MarketSentiment; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '大盘情绪读取失败');
      setData(json.data); onData?.(json.data); setError('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '大盘情绪读取失败'); }
    finally { setLoading(false); }
  }, [onData]);
  useEffect(() => { void load(); const timer = window.setInterval(() => void load(), 60_000); return () => window.clearInterval(timer); }, [load]);
  return <Card><CardContent className="flex flex-wrap items-center justify-between gap-3 p-3">
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <span className="font-semibold">大盘情绪红绿灯</span>
      {data ? <>
        <span className="tabular-nums">{data.indexName} <strong className={data.indexChangePercent >= 0 ? 'text-red-500' : 'text-green-500'}>{data.indexPrice.toFixed(2)}</strong> {data.indexChangePercent >= 0 ? '+' : ''}{data.indexChangePercent.toFixed(2)}%</span>
        <Badge variant="outline" className={data.aboveVwap ? 'text-red-500' : 'text-amber-500'}>{data.aboveVwap ? '站上' : '低于'}分时均线 {data.indexVwap ? data.indexVwap.toFixed(2) : '--'}</Badge>
        <span>涨 <strong className="text-red-500">{data.advanceCount}</strong> / 跌 <strong className="text-green-500">{data.declineCount}</strong> / 平 {data.flatCount} · 上涨占比 {data.advanceRatio.toFixed(1)}%</span>
      </> : <span className="text-muted-foreground">{loading ? '正在读取真实指数和全市场宽度' : '暂无真实大盘状态'}</span>}
    </div>
    <div className="flex items-center gap-2">
      {data && <Badge className={cn('border-0', data.level === 'red' ? 'bg-red-500/15 text-red-500' : data.level === 'yellow' ? 'bg-amber-500/15 text-amber-500' : 'bg-emerald-500/15 text-emerald-500')}><span className={cn('mr-1.5 h-2 w-2 rounded-full', data.level === 'red' ? 'bg-red-500' : data.level === 'yellow' ? 'bg-amber-500' : 'bg-emerald-500')} />{data.message}</Badge>}
      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={loading} onClick={() => void load()} title="刷新真实大盘状态"><RefreshCw className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /></Button>
    </div>
    {error && <div className="w-full text-xs text-destructive">{error}；未使用替代行情。</div>}
  </CardContent></Card>;
}
