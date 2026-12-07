'use client';

import { useCallback, useEffect, useState } from 'react';
import { Archive, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { ReportArchiveItem, ReportArchiveType } from '@/lib/report-archive';

const labels: Record<ReportArchiveType, string> = { heartbeat: '盘前心跳', auction: '竞价战报', 'tail-report': '尾盘战报', 'close-report': '盘后复盘', alert: '盘中预警' };

export function ReportArchivePanel() {
  const [items, setItems] = useState<ReportArchiveItem[]>([]);
  const [date, setDate] = useState('');
  const [type, setType] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams();
      if (date) query.set('date', date);
      if (type !== 'all') query.set('type', type);
      const response = await fetch(`/api/report-archive?${query.toString()}`, { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: ReportArchiveItem[]; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '归档读取失败');
      setItems(json.data || []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '归档读取失败'); }
    finally { setLoading(false); }
  }, [date, type]);
  useEffect(() => { void load(); }, [load]);
  return <Card><CardContent className="space-y-3 p-3">
    <div className="flex flex-wrap items-end gap-2"><div className="mr-auto flex items-center gap-2 text-sm font-medium"><Archive className="h-4 w-4 text-blue-500" />历史战报与预警归档 <Badge variant="outline">最近 30 天</Badge></div><label className="text-xs">日期<Input type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 h-8 w-36" /></label><label className="text-xs">类型<select value={type} onChange={(event) => setType(event.target.value)} className="mt-1 flex h-8 rounded-md border border-input bg-background px-2"><option value="all">全部</option>{Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label><Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}><RefreshCw className={loading ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />刷新</Button></div>
    {error && <div className="rounded border border-destructive/40 p-3 text-xs text-destructive">{error}</div>}
    {!loading && items.length === 0 && <div className="py-12 text-center text-xs text-muted-foreground">当前筛选条件下暂无真实战报或预警</div>}
    <div className="max-h-[680px] space-y-2 overflow-auto">{items.map((item) => <article key={item.id} className="rounded-md border border-border/60 p-3"><div className="flex flex-wrap items-center gap-2"><Badge variant="outline">{labels[item.type]}</Badge><span className="text-sm font-medium">{item.title}</span><time className="ml-auto text-[10px] tabular-nums text-muted-foreground">{new Date(item.createdAt).toLocaleString('zh-CN')}</time></div><pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-5 text-muted-foreground">{item.content}</pre></article>)}</div>
  </CardContent></Card>;
}
