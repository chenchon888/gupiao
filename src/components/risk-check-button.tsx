'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ShieldCheck, Loader2, ExternalLink, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface SourceItem { title: string; url: string; snippet?: string; source?: string; date?: string }
interface LocalRisk { keyword: string; title: string; url: string; source: string }
type StreamEvent = { type: 'sources'; sources: SourceItem[]; warnings?: string[] } | { type: 'local'; risks: LocalRisk[] } | { type: 'delta'; text: string } | { type: 'warning'; message: string } | { type: 'done'; aiUsed?: boolean } | { type: 'error'; message: string };

export function RiskCheckButton({ code, name, fullCode }: { code: string; name: string; fullCode?: string }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [text, setText] = useState('');
  const [sources, setSources] = useState<SourceItem[]>([]);
  const [risks, setRisks] = useState<LocalRisk[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState('');

  async function run(): Promise<void> {
    setOpen(true); setLoading(true); setText(''); setSources([]); setRisks([]); setWarnings([]); setError('');
    try {
      const response = await fetch('/api/ai/risk-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, name, fullCode }) });
      const contentType = response.headers.get('content-type') || '';
      if (!response.ok || !contentType.includes('text/event-stream') || !response.body) {
        const payload = await response.json() as { error?: string };
        throw new Error(payload.error || `排雷请求失败（HTTP ${response.status}）`);
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const consume = (event: StreamEvent): void => {
        if (event.type === 'sources') { setSources(event.sources); setWarnings(event.warnings || []); }
        else if (event.type === 'local') setRisks(event.risks);
        else if (event.type === 'delta') setText((previous) => previous + event.text);
        else if (event.type === 'warning') setWarnings((previous) => [...previous, event.message]);
        else if (event.type === 'error') setError(event.message);
      };
      const drain = (final: boolean): void => {
        buffer = buffer.replace(/\r\n/g, '\n');
        let boundary = buffer.indexOf('\n\n');
        while (boundary >= 0) {
          const block = buffer.slice(0, boundary); buffer = buffer.slice(boundary + 2);
          const data = block.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
          if (data) { try { consume(JSON.parse(data) as StreamEvent); } catch { /* 保留已接收的真实内容 */ } }
          boundary = buffer.indexOf('\n\n');
        }
        if (final && buffer.trim()) {
          const data = buffer.split('\n').filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n');
          if (data) { try { consume(JSON.parse(data) as StreamEvent); } catch { /* 无效尾块不覆盖已有内容 */ } }
        }
      };
      while (true) { const { done, value } = await reader.read(); buffer += decoder.decode(value, { stream: !done }); drain(done); if (done) break; }
    } catch (reason) { setError(reason instanceof Error ? reason.message : '排雷失败，请稍后重试'); }
    finally { setLoading(false); }
  }

  return <>
    <Button size="sm" variant="outline" onClick={() => void run()} className="h-7 gap-1 border-purple-500/30 px-2 text-[11px] text-purple-500 hover:bg-purple-500/10"><ShieldCheck className="h-3 w-3" />AI 排雷</Button>
    {open && <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4" onClick={() => !loading && setOpen(false)}>
      <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-2xl" onClick={(event) => event.stopPropagation()}>
        <div className="mb-4 flex items-start justify-between gap-4"><div><h3 className="flex items-center gap-2 text-base font-semibold"><ShieldCheck className="h-5 w-5 text-purple-500" />{name} · 公开信息排雷</h3><p className="mt-1 text-xs text-muted-foreground">真实公告/新闻标题 + 本地高危关键词；DeepSeek 仅作可选摘要</p></div><Button size="sm" variant="ghost" disabled={loading} onClick={() => setOpen(false)}>关闭</Button></div>
        {loading && <div className="mb-3 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />正在抓取公开材料并扫描...</div>}
        {error && <div className="mb-3 rounded border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
        {risks.length > 0 && <div className="mb-4 space-y-2"><h4 className="text-xs font-medium text-amber-500">本地规则命中 {risks.length} 项</h4>{risks.map((risk, index) => <a key={`${risk.url}-${index}`} href={risk.url} target="_blank" rel="noreferrer" className="block rounded border border-amber-500/25 bg-amber-500/5 p-2 text-xs hover:bg-amber-500/10"><span className="mr-2 rounded bg-amber-500/15 px-1.5 py-0.5 font-medium text-amber-500">{risk.keyword}</span><span>{risk.title}</span><span className="ml-2 text-[10px] text-muted-foreground">{risk.source}</span></a>)}</div>}
        <div className="whitespace-pre-wrap text-sm leading-7">{text || (!loading && !error ? '暂无公开材料。' : '')}</div>
        {warnings.length > 0 && <div className="mt-3 space-y-1">{warnings.map((warning, index) => <div key={index} className="flex gap-1.5 text-xs text-amber-500"><AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />{warning}</div>)}</div>}
        {sources.length > 0 && <div className="mt-5 border-t border-border pt-3"><h4 className="mb-2 text-xs font-medium text-muted-foreground">原始公开材料（{sources.length}）</h4><div className="space-y-2">{sources.slice(0, 20).map((source, index) => <a key={`${source.url}-${index}`} href={source.url} target="_blank" rel="noreferrer" className="block rounded border border-border/60 p-2 text-xs hover:border-primary/50"><span className="flex items-start justify-between gap-2"><span>{source.title}</span><ExternalLink className="h-3 w-3 shrink-0" /></span><span className="mt-1 block text-[10px] text-muted-foreground">{source.source}{source.date ? ` · ${source.date}` : ''}</span></a>)}</div></div>}
        <p className="mt-4 border-t border-border pt-3 text-[11px] leading-5 text-muted-foreground">仅基于公开标题和模型摘要排查线索，不预测涨跌、不提供买卖建议。未配置模型也可使用本地规则；配置见 <Link href="/notify" className="text-primary underline">通知与 AI 配置</Link>。</p>
      </div>
    </div>}
  </>;
}
