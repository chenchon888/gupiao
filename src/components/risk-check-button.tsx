'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

interface Source { title: string; url?: string; site_name?: string; publish_time?: string }
interface StreamPayload { content?: string; sources?: Source[]; error?: string; configureUrl?: string; done?: boolean }

export function RiskCheckButton({ code, name }: { code: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [content, setContent] = useState('');
  const [sources, setSources] = useState<Source[]>([]);
  const [error, setError] = useState('');
  const [configureUrl, setConfigureUrl] = useState('');

  const run = async () => {
    if (loading) return;
    setLoading(true); setContent(''); setSources([]); setError(''); setConfigureUrl('');
    try {
      const response = await fetch('/api/ai/risk-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name }) });
      if (!response.ok || !response.body) {
        const data = await response.json() as { error?: string; configureUrl?: string };
        setError(data.error || `请求失败（HTTP ${response.status}）`); setConfigureUrl(data.configureUrl || ''); return;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n'); buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          try {
            const payload = JSON.parse(line.slice(5).trim()) as StreamPayload;
            if (payload.content) setContent((current) => current + payload.content);
            if (payload.sources) setSources(payload.sources);
            if (payload.error) setError(payload.error);
          } catch { /* 忽略不完整的数据行，等待下一块 */ }
        }
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'AI 排雷请求失败'); }
    finally { setLoading(false); }
  };

  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button type="button" size="sm" variant="outline" onClick={() => { if (!content && !error) void run(); }}><ShieldAlert className="mr-1 h-3.5 w-3.5" />AI 排雷</Button></DialogTrigger><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>{name}（{code}）公开信息排雷</DialogTitle><DialogDescription>基于近期公开新闻与公告，仅提炼事实风险，不构成投资建议或涨跌预测。</DialogDescription></DialogHeader>
    {loading && !content && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />正在检索公开信息并流式生成风险简评</div>}
    {error && <div className="rounded border border-red-500/30 bg-red-500/5 p-3 text-sm text-red-500"><p>{error}</p>{configureUrl && <Link href={configureUrl} className="mt-2 inline-block underline">前往配置 DeepSeek Key</Link>}</div>}
    {content && <div className="whitespace-pre-wrap rounded border bg-muted/20 p-4 text-sm leading-6">{content}</div>}
    {sources.length > 0 && <div><h4 className="mb-2 text-sm font-medium">公开材料来源</h4><ol className="space-y-2 text-xs text-muted-foreground">{sources.map((source, index) => <li key={`${source.title}-${index}`}>{index + 1}. {source.url ? <a href={source.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">{source.title}</a> : source.title}<span className="ml-1">{source.site_name || ''} {source.publish_time || ''}</span></li>)}</ol></div>}
    <Button type="button" variant="outline" size="sm" onClick={() => void run()} disabled={loading}>{loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ShieldAlert className="mr-2 h-4 w-4" />}重新检索</Button>
  </DialogContent></Dialog>;
}
