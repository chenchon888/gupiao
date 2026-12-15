'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Copy, Download, RefreshCw, RotateCcw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { StrategyTrackRecord, StrategyTrackSummary } from '@/lib/strategy-tracker';
import { StrategyReplayDialog } from '@/components/strategy-replay-dialog';
import { copyTextToClipboard, downloadTextFile, exportFileStamp, formatStrategyTrackerExport } from '@/lib/export-formatter';

type TrackerData = { records: StrategyTrackRecord[]; summaries: StrategyTrackSummary[]; total: number };
type SortMode = 'date-desc' | 'date-asc' | 't1-high' | 't3-return' | 't5-return';

const strategies: Array<[string, string]> = [
  ['dawn', '主板破晓'], ['early_rise', '早盘半路起爆'], ['tail_sniper', '尾盘 2:30 狙击'],
  ['first_yin', '涨停首阴低吸'], ['ma_breakout', '均线黏合起爆'], ['midday_pullback', '午盘回踩低吸'], ['dividend', '红利避风港'],
];
const sentimentNames: Record<string, string> = { red: '红灯', yellow: '黄灯', green: '绿灯' };

function metric(value: number | null | undefined, suffix = '%'): string {
  return typeof value === 'number' && Number.isFinite(value) ? `${value > 0 ? '+' : ''}${value.toFixed(2)}${suffix}` : '待结算';
}

function summarize(records: StrategyTrackRecord[]): StrategyTrackSummary[] {
  return [...new Set(records.map((record) => record.strategy))].map((strategy) => {
    const group = records.filter((record) => record.strategy === strategy);
    const values = (key: 't1HighReturn' | 't3Return' | 'maxProfit3' | 'maxDrawdown3') => group.map((record) => record[key]).filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    const t1High = values('t1HighReturn');
    const t3 = values('t3Return');
    const profits = values('maxProfit3');
    const drawdowns = values('maxDrawdown3');
    const average = (items: number[]) => items.length ? items.reduce((sum, value) => sum + value, 0) / items.length : null;
    const winRate = (items: number[]) => items.length ? items.filter((value) => value > 0).length / items.length * 100 : null;
    return {
      strategy, strategyName: group[0]?.strategyName || strategies.find(([key]) => key === strategy)?.[1] || strategy,
      samples: group.length, t1Samples: 0, t1WinRate: null, t1AverageReturn: null,
      t1HighSamples: t1High.length, t1HighWinRate: winRate(t1High), t3Samples: t3.length, t3WinRate: winRate(t3), t3AverageReturn: average(t3),
      t5Samples: 0, t5WinRate: null, t5AverageReturn: null, averageMaxProfit3: average(profits), averageMaxDrawdown3: average(drawdowns),
    };
  });
}

export function StrategyTrackerPanel() {
  const [data, setData] = useState<TrackerData>({ records: [], summaries: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [settling, setSettling] = useState(false);
  const [message, setMessage] = useState('');
  const [strategy, setStrategy] = useState('all');
  const [sentiment, setSentiment] = useState('all');
  const [priceBand, setPriceBand] = useState('all');
  const [sort, setSort] = useState<SortMode>('date-desc');
  const [selected, setSelected] = useState<StrategyTrackRecord | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/strategy-tracker', { cache: 'no-store' });
      const result = await response.json() as { success?: boolean; data?: TrackerData; error?: string };
      if (!response.ok || !result.success || !result.data) throw new Error(result.error || '策略账本读取失败');
      setData(result.data);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '策略账本读取失败');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const settle = async () => {
    setSettling(true);
    setMessage('');
    try {
      const response = await fetch('/api/strategy-tracker', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'settle' }),
      });
      const result = await response.json() as { success?: boolean; data?: TrackerData; changed?: number; error?: string };
      if (!response.ok || !result.success || !result.data) throw new Error(result.error || '结算失败');
      setData(result.data);
      setMessage(`真实日 K 补算完成，本次更新 ${result.changed ?? 0} 条；尚未到期的记录继续等待。`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '结算失败');
    } finally { setSettling(false); }
  };

  const records = useMemo(() => {
    const filtered = data.records.filter((record) => {
      if (strategy !== 'all' && record.strategy !== strategy) return false;
      if (sentiment !== 'all' && record.entrySentiment !== sentiment) return false;
      if (priceBand === 'under15' && record.entryPrice > 15) return false;
      if (priceBand === 'small' && (record.entryPrice < 3 || record.entryPrice > 8)) return false;
      return true;
    });
    return filtered.sort((a, b) => {
      if (sort === 'date-asc') return a.createdAt.localeCompare(b.createdAt);
      if (sort === 't1-high') return (b.t1HighReturn ?? -Infinity) - (a.t1HighReturn ?? -Infinity);
      if (sort === 't3-return') return (b.t3Return ?? -Infinity) - (a.t3Return ?? -Infinity);
      if (sort === 't5-return') return (b.t5Return ?? -Infinity) - (a.t5Return ?? -Infinity);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [data.records, priceBand, sentiment, sort, strategy]);
  const summaries = useMemo(() => summarize(records), [records]);
  const strategyLabel = strategy === 'all' ? '全部策略' : strategies.find(([key]) => key === strategy)?.[1] || strategy;
  const sentimentLabel = sentiment === 'all' ? '全部大盘情绪' : sentimentNames[sentiment] || sentiment;
  const priceBandLabel = priceBand === 'all' ? '全部价格带' : priceBand === 'under15' ? '入选价 ≤15 元' : '入选价 3~8 元';
  const sortLabel: Record<SortMode, string> = {
    'date-desc': '入选日期：新到旧', 'date-asc': '入选日期：旧到新', 't1-high': 'T+1 最高涨幅',
    't3-return': 'T+3 收盘收益', 't5-return': 'T+5 收盘收益',
  };
  const buildExport = () => formatStrategyTrackerExport({
    records, summaries, strategyLabel, sentimentLabel, priceBandLabel, sortLabel: sortLabel[sort],
  });
  const copyAnalysis = async () => {
    if (!records.length) return;
    const copied = await copyTextToClipboard(buildExport().markdown);
    setMessage(copied ? `已复制当前 ${records.length} 条筛选结果与分组统计` : '复制失败，请检查浏览器剪贴板权限后重试');
  };
  const downloadCsv = () => {
    if (!records.length) return;
    downloadTextFile(buildExport().csv, `strategy-tracker-${exportFileStamp(new Date(), false)}.csv`, 'text/csv;charset=utf-8');
    setMessage(`CSV 已开始下载，共 ${records.length} 条当前筛选结果`);
  };

  return (
    <Card>
      <CardHeader className="gap-3">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <CardTitle>策略胜率追踪复盘</CardTitle>
            <CardDescription>只按真实日 K 结算；同日同时触及止盈止损时采用止损优先的保守口径。</CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => void copyAnalysis()} disabled={!records.length}><Copy className="mr-1 h-4 w-4" />复制分析表</Button>
            <Button variant="outline" size="sm" onClick={downloadCsv} disabled={!records.length}><Download className="mr-1 h-4 w-4" />导出 CSV</Button>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading || settling}><RefreshCw className={`mr-1 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />刷新</Button>
            <Button size="sm" onClick={() => void settle()} disabled={settling}><RotateCcw className={`mr-1 h-4 w-4 ${settling ? 'animate-spin' : ''}`} />{settling ? '结算中…' : '手动立即结算'}</Button>
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <Select value={strategy} onValueChange={setStrategy}><SelectTrigger><SelectValue placeholder="策略" /></SelectTrigger><SelectContent><SelectItem value="all">全部策略</SelectItem>{strategies.map(([key, name]) => <SelectItem key={key} value={key}>{name}</SelectItem>)}</SelectContent></Select>
          <Select value={sentiment} onValueChange={setSentiment}><SelectTrigger><SelectValue placeholder="入选大盘情绪" /></SelectTrigger><SelectContent><SelectItem value="all">全部大盘情绪</SelectItem><SelectItem value="red">红灯</SelectItem><SelectItem value="yellow">黄灯</SelectItem><SelectItem value="green">绿灯</SelectItem></SelectContent></Select>
          <Select value={priceBand} onValueChange={setPriceBand}><SelectTrigger><SelectValue placeholder="入选价格带" /></SelectTrigger><SelectContent><SelectItem value="all">全部价格带</SelectItem><SelectItem value="under15">入选价 ≤15 元</SelectItem><SelectItem value="small">入选价 3~8 元</SelectItem></SelectContent></Select>
          <Select value={sort} onValueChange={(value) => setSort(value as SortMode)}><SelectTrigger><SelectValue placeholder="排序" /></SelectTrigger><SelectContent><SelectItem value="date-desc">入选日期：新到旧</SelectItem><SelectItem value="date-asc">入选日期：旧到新</SelectItem><SelectItem value="t1-high">T+1 最高涨幅</SelectItem><SelectItem value="t3-return">T+3 收盘收益</SelectItem><SelectItem value="t5-return">T+5 收盘收益</SelectItem></SelectContent></Select>
        </div>
        {message && <p className="text-xs text-muted-foreground">{message}</p>}
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
          {summaries.map((summary) => (
            <div key={summary.strategy} className="rounded-md border bg-muted/20 p-3 text-xs">
              <div className="mb-2 flex items-center justify-between"><span className="font-semibold">{summary.strategyName}</span><Badge variant="outline">{summary.samples} 样本</Badge></div>
              <div className="grid grid-cols-2 gap-y-1 tabular-nums text-muted-foreground">
                <span>T+1 冲高胜率</span><span className="text-right text-foreground">{metric(summary.t1HighWinRate)}</span>
                <span>T+3 胜率</span><span className="text-right text-foreground">{metric(summary.t3WinRate)}</span>
                <span>平均最大浮盈</span><span className="text-right text-red-500">{metric(summary.averageMaxProfit3)}</span>
                <span>平均最大回撤</span><span className="text-right text-green-500">{metric(summary.averageMaxDrawdown3)}</span>
              </div>
            </div>
          ))}
        </div>
        <div className="max-h-[680px] overflow-auto rounded-md border">
          <table className="w-full min-w-[1500px] border-collapse text-xs">
            <thead className="sticky top-0 z-10 bg-muted text-left shadow-[0_1px_0_0_hsl(var(--border))]">
              <tr>{['策略与标的', '入选日 / 价', '入选快照', 'T+1 最高 / 收盘', 'T+3 收盘', 'T+5 收盘', '3日最大浮盈 / 回撤', '纪律结局'].map((name) => <th key={name} className="whitespace-nowrap px-3 py-3 font-medium">{name}</th>)}</tr>
            </thead>
            <tbody>
              {records.map((record) => (
                <tr key={record.id} className="cursor-pointer border-t transition-colors hover:bg-muted/40" onClick={() => setSelected(record)}>
                  <td className="px-3 py-3"><div className="font-medium">{record.name} <span className="text-muted-foreground">{record.code}</span></div><div className="mt-1 text-muted-foreground">{record.strategyName}</div></td>
                  <td className="px-3 py-3 tabular-nums"><div>{record.entryDate}</div><div className="mt-1">{record.entryPrice.toFixed(2)} 元</div></td>
                  <td className="px-3 py-3"><div>{record.industry || '行业未提供'} · {record.entrySentiment ? sentimentNames[record.entrySentiment] : '情绪未记录'}</div><div className="mt-1 tabular-nums text-muted-foreground">涨跌 {metric(record.entryChangePercent)} · 换手 {metric(record.entryTurnoverRate)} · 评分 {record.qualityScore ?? '未记录'}</div>{record.entrySnapshotWarning && <div className="mt-1 text-amber-500" title={record.entrySnapshotWarning}>换手率待回补</div>}</td>
                  <td className="px-3 py-3 tabular-nums"><div className="text-red-500">最高 {metric(record.t1HighReturn)}</div><div className={record.t1Return && record.t1Return > 0 ? 'mt-1 text-red-500' : 'mt-1 text-green-500'}>收盘 {metric(record.t1Return)}</div></td>
                  <td className="px-3 py-3 tabular-nums"><div>{metric(record.t3Return)}</div><div className="mt-1 text-muted-foreground">{record.t3Date || '等待满 3 个交易日'}</div></td>
                  <td className="px-3 py-3 tabular-nums"><div>{metric(record.t5Return)}</div><div className="mt-1 text-muted-foreground">{record.t5Date || '等待满 5 个交易日'}</div></td>
                  <td className="px-3 py-3 tabular-nums"><div className="text-red-500">浮盈 {metric(record.maxProfit3)}</div><div className="mt-1 text-green-500">回撤 {metric(record.maxDrawdown3)}</div></td>
                  <td className="max-w-[240px] px-3 py-3"><Badge variant={record.disciplineOutcome === '触发止损' ? 'destructive' : 'outline'}>{record.disciplineOutcome || '待结算'}</Badge><div className="mt-1 text-muted-foreground">{record.disciplineDetail || record.lastError || '到期后自动使用真实日 K 补算'}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && records.length === 0 && <div className="p-10 text-center text-sm text-muted-foreground">当前筛选条件下暂无追踪记录。</div>}
          {loading && <div className="p-10 text-center text-sm text-muted-foreground">正在读取策略账本…</div>}
        </div>
        <p className="text-xs text-muted-foreground">点击任意一行查看真实日 K 与入选日竖线。共 {data.total} 条账本记录，当前显示 {records.length} 条；页面指标仅用于历史纪律复盘，不构成收益承诺。</p>
      </CardContent>
      <StrategyReplayDialog record={selected} onClose={() => setSelected(null)} />
    </Card>
  );
}
