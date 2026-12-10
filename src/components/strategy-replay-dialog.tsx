'use client';

import { useEffect, useMemo, useState } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useTheme } from '@/hooks/use-theme';
import type { KLineData } from '@/types/stock';
import type { StrategyTrackRecord } from '@/lib/strategy-tracker';

interface StrategyReplayDialogProps {
  record: StrategyTrackRecord | null;
  onClose: () => void;
}

export function StrategyReplayDialog({ record, onClose }: StrategyReplayDialogProps) {
  const { theme } = useTheme();
  const [rows, setRows] = useState<KLineData[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!record) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    setRows([]);
    fetch(`/api/stock/kline?code=${encodeURIComponent(record.fullCode)}&period=day`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json() as { data?: KLineData[]; error?: string };
        if (!response.ok || !Array.isArray(result.data)) throw new Error(result.error || '真实日 K 读取失败');
        setRows(result.data);
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === 'AbortError') return;
        setError(reason instanceof Error ? reason.message : '真实日 K 读取失败');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [record]);

  const visibleRows = useMemo(() => {
    if (!record) return [];
    const entryIndex = rows.findIndex((row) => row.date.slice(0, 10) === record.entryDate);
    if (entryIndex < 0) return rows.slice(-45);
    return rows.slice(Math.max(0, entryIndex - 25), Math.min(rows.length, entryIndex + 16));
  }, [record, rows]);

  const option = useMemo<EChartsOption>(() => {
    const dark = theme === 'dark';
    const dates = visibleRows.map((row) => row.date.slice(0, 10));
    const ma = (period: number) => visibleRows.map((_, index) => {
      if (index + 1 < period) return null;
      const values = visibleRows.slice(index + 1 - period, index + 1);
      return Number((values.reduce((sum, row) => sum + row.close, 0) / period).toFixed(3));
    });
    return {
      animation: false,
      backgroundColor: 'transparent',
      tooltip: { trigger: 'axis', axisPointer: { type: 'cross' } },
      legend: { data: ['K线', 'MA5', 'MA10', 'MA20'], textStyle: { color: dark ? '#94a3b8' : '#64748b' } },
      grid: { left: 58, right: 24, top: 48, bottom: 58 },
      xAxis: { type: 'category', data: dates, axisLabel: { color: dark ? '#94a3b8' : '#64748b' }, axisLine: { lineStyle: { color: dark ? '#334155' : '#cbd5e1' } } },
      yAxis: { type: 'value', scale: true, axisLabel: { color: dark ? '#94a3b8' : '#64748b' }, splitLine: { lineStyle: { color: dark ? '#1e293b' : '#e2e8f0' } } },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
      series: [
        {
          name: 'K线', type: 'candlestick', data: visibleRows.map((row) => [row.open, row.close, row.low, row.high]),
          itemStyle: { color: '#ef4444', color0: '#22c55e', borderColor: '#ef4444', borderColor0: '#22c55e' },
          markLine: record ? {
            symbol: ['none', 'none'], silent: true,
            lineStyle: { color: '#f59e0b', width: 2, type: 'dashed' },
            label: { formatter: '入选日', color: '#f59e0b', position: 'insideEndTop' },
            data: [{ xAxis: record.entryDate }],
          } : undefined,
        },
        { name: 'MA5', type: 'line', data: ma(5), showSymbol: false, smooth: true, lineStyle: { width: 1.2, color: '#f59e0b' } },
        { name: 'MA10', type: 'line', data: ma(10), showSymbol: false, smooth: true, lineStyle: { width: 1.2, color: '#38bdf8' } },
        { name: 'MA20', type: 'line', data: ma(20), showSymbol: false, smooth: true, lineStyle: { width: 1.2, color: '#a78bfa' } },
      ],
    };
  }, [record, theme, visibleRows]);

  return (
    <Dialog open={Boolean(record)} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{record ? `${record.name}（${record.code}）真实日 K 复盘` : '真实日 K 复盘'}</DialogTitle>
          <DialogDescription>
            {record ? `${record.strategyName}｜入选日 ${record.entryDate}｜入选价 ${record.entryPrice.toFixed(2)} 元。黄色虚线为入选日，不使用模拟行情。` : ''}
          </DialogDescription>
        </DialogHeader>
        {error && <div className="rounded border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-500">{error}</div>}
        {loading && <div className="flex h-[430px] items-center justify-center text-sm text-muted-foreground">正在读取真实日 K…</div>}
        {!loading && !error && visibleRows.length > 0 && <ReactECharts option={option} style={{ height: 460 }} notMerge />}
        {!loading && !error && record && rows.length > 0 && !rows.some((row) => row.date.slice(0, 10) === record.entryDate) && (
          <p className="text-xs text-amber-500">当前日 K 未找到入选日，图表仅展示现有真实数据，未绘制伪造标记。</p>
        )}
      </DialogContent>
    </Dialog>
  );
}
