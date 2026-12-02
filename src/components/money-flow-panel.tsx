'use client';

import { memo, useEffect, useState } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, RefreshCw } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

interface FlowHistory {
  date: string;
  close: number;
  changePercent: number;
  mainNet: number;
  superLargeNet: number;
  largeNet: number;
}
interface MoneyFlowData {
  code: string;
  name: string;
  tradeDate: string;
  close: number;
  changePercent: number;
  turnoverRate: number;
  mainNet: number;
  superLargeNet: number;
  largeNet: number;
  mainNetRatio: number;
  source: string;
  history: FlowHistory[];
}
function NetValue({ label, value }: { label: string; value: number }) {
  return <div className="rounded-md border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-800/50"><p className="text-xs text-slate-500">{label}</p><p className={`mt-2 text-lg font-semibold tabular-nums ${value >= 0 ? 'text-red-500' : 'text-green-500'}`}>{value >= 0 ? '+' : ''}{(value / 100_000_000).toFixed(2)} 亿</p></div>;
}
export const MoneyFlowPanel = memo(function MoneyFlowPanel({ stockCode: code }: { stockCode: string }) {
  const [data, setData] = useState<MoneyFlowData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const load = async () => {
    if (!code) return;
    setLoading(true); setError('');
    try {
      const response = await fetch(`/api/real/money-flow?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
      const result = await response.json() as { success: boolean; data?: MoneyFlowData; error?: string };
      if (!response.ok || !result.success || !result.data) throw new Error(result.error || '资金流获取失败');
      setData(result.data);
    } catch (reason) { setData(null); setError(reason instanceof Error ? reason.message : '资金流获取失败'); }
    finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [code]);
  return <Card>
    <CardHeader><div className="flex items-center justify-between"><CardTitle className="flex items-center gap-2 text-base"><Activity className="h-4 w-4 text-blue-500" />真实资金流向</CardTitle><Button variant="ghost" size="icon" onClick={() => void load()} disabled={loading}><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></Button></div><p className="text-xs text-slate-500">数据源公开主力口径，不以分钟涨跌推算，不提供无法验证的中户/散户拆分</p></CardHeader>
    <CardContent>
      {error && <div className="rounded border border-amber-500/30 bg-amber-500/5 p-3 text-sm text-amber-600">{error}</div>}
      {!data && !error && <div className="py-10 text-center text-sm text-slate-500">{loading ? '正在获取真实资金流…' : '暂无数据'}</div>}
      {data && <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500"><span>{data.tradeDate}</span><span>{data.source}</span><span>换手率 {data.turnoverRate.toFixed(2)}%</span><span className={data.mainNet >= 0 ? 'text-red-500' : 'text-green-500'}>{data.mainNet >= 0 ? <ArrowUpRight className="mr-1 inline h-3 w-3" /> : <ArrowDownLeft className="mr-1 inline h-3 w-3" />}主力净流入率 {data.mainNetRatio.toFixed(2)}%</span></div>
        <div className="grid gap-3 md:grid-cols-3"><NetValue label="主力净额" value={data.mainNet} /><NetValue label="超大单净额" value={data.superLargeNet} /><NetValue label="大单净额（主力减超大单）" value={data.largeNet} /></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><thead><tr className="border-b text-left text-xs text-slate-500"><th className="py-2">日期</th><th>收盘价</th><th>涨跌幅</th><th className="text-right">主力净额</th><th className="text-right">超大单净额</th></tr></thead><tbody>{data.history.slice(0, 8).map((row) => <tr key={row.date} className="border-b border-slate-100 tabular-nums dark:border-slate-800"><td className="py-2 text-slate-500">{row.date}</td><td>{row.close.toFixed(2)}</td><td className={row.changePercent >= 0 ? 'text-red-500' : 'text-green-500'}>{row.changePercent >= 0 ? '+' : ''}{row.changePercent.toFixed(2)}%</td><td className={`text-right ${row.mainNet >= 0 ? 'text-red-500' : 'text-green-500'}`}>{(row.mainNet / 100_000_000).toFixed(2)} 亿</td><td className={`text-right ${row.superLargeNet >= 0 ? 'text-red-500' : 'text-green-500'}`}>{(row.superLargeNet / 100_000_000).toFixed(2)} 亿</td></tr>)}</tbody></table></div>
      </div>}
    </CardContent>
  </Card>;
});
