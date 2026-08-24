'use client';

import { useMemo, useRef, useEffect, memo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { KLineData, KLinePeriod } from '@/types/stock';
import { calculateMA } from '@/lib/stock-indicators';
import { useTheme } from '@/hooks/use-theme';

interface KLineChartProps {
  data: KLineData[];
  period: KLinePeriod;
  onPeriodChange: (period: KLinePeriod) => void;
  loading?: boolean;
}

export const KLineChart = memo(function KLineChart({ data, period, onPeriodChange, loading }: KLineChartProps) {
  const { theme } = useTheme();
  const chartRef = useRef<ReactECharts>(null);

  const option = useMemo<EChartsOption>(() => {
    const dates = data.map(d => d.date);
    const ohlc = data.map(d => [d.open, d.close, d.low, d.high]);
    const volumes = data.map(d => d.volume);

    const maResult = calculateMA(data, [5, 10, 20, 60]);

    const isDark = theme === 'dark';
    const textColor = isDark ? '#9ca3af' : '#6b7280';
    const borderColor = isDark ? '#374151' : '#e5e7eb';
    const upColor = '#ef4444';
    const downColor = '#22c55e';
    const bgColor = isDark ? 'transparent' : 'transparent';

    return {
      backgroundColor: bgColor,
      animation: false,
      tooltip: {
        trigger: 'axis',
        axisPointer: {
          type: 'cross',
          crossStyle: {
            color: textColor,
          },
        },
        backgroundColor: isDark ? '#1f2937' : '#ffffff',
        borderColor: borderColor,
        textStyle: {
          color: isDark ? '#e5e7eb' : '#374151',
          fontSize: 12,
        },
        formatter: (params: unknown) => {
          const p = params as { name: string; dataIndex: number; value: number[] }[];
          if (!p || p.length === 0) return '';
          const idx = p[0].dataIndex;
          const d = data[idx];
          if (!d) return '';
          const isUp = d.close >= d.open;
          const color = isUp ? upColor : downColor;
          return `
            <div style="font-weight:600;margin-bottom:4px">${d.date}</div>
            <div>开盘: <span style="color:${color}">${d.open.toFixed(2)}</span></div>
            <div>收盘: <span style="color:${color}">${d.close.toFixed(2)}</span></div>
            <div>最高: <span style="color:${upColor}">${d.high.toFixed(2)}</span></div>
            <div>最低: <span style="color:${downColor}">${d.low.toFixed(2)}</span></div>
            <div>成交量: ${(d.volume / 10000).toFixed(0)}万</div>
          `;
        },
      },
      legend: {
        data: ['K线', 'MA5', 'MA10', 'MA20', 'MA60'],
        top: 0,
        textStyle: { color: textColor, fontSize: 11 },
        itemWidth: 14,
        itemHeight: 8,
      },
      grid: [
        {
          left: '10px',
          right: '10px',
          top: '40px',
          height: '60%',
          containLabel: true,
        },
        {
          left: '10px',
          right: '10px',
          top: '78%',
          height: '18%',
          containLabel: true,
        },
      ],
      xAxis: [
        {
          type: 'category',
          data: dates,
          scale: true,
          boundaryGap: true,
          axisLine: { lineStyle: { color: borderColor } },
          axisLabel: { color: textColor, fontSize: 10 },
          splitLine: { show: false },
          gridIndex: 0,
        },
        {
          type: 'category',
          data: dates,
          scale: true,
          boundaryGap: true,
          axisLine: { lineStyle: { color: borderColor } },
          axisLabel: { show: false },
          splitLine: { show: false },
          gridIndex: 1,
        },
      ],
      yAxis: [
        {
          scale: true,
          splitLine: { lineStyle: { color: borderColor, type: 'dashed' } },
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: textColor, fontSize: 10 },
          gridIndex: 0,
        },
        {
          scale: true,
          splitLine: { show: false },
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: textColor, fontSize: 10, formatter: (v: number) => (v / 10000).toFixed(0) + '万' },
          gridIndex: 1,
        },
      ],
      dataZoom: [
        {
          type: 'inside',
          xAxisIndex: [0, 1],
          start: 60,
          end: 100,
        },
        {
          type: 'slider',
          xAxisIndex: [0, 1],
          start: 60,
          end: 100,
          bottom: 0,
          height: 20,
          borderColor: borderColor,
          fillerColor: isDark ? 'rgba(59, 130, 246, 0.2)' : 'rgba(59, 130, 246, 0.1)',
          handleStyle: { color: '#3b82f6' },
          textStyle: { color: textColor },
        },
      ],
      series: [
        {
          name: 'K线',
          type: 'candlestick',
          data: ohlc,
          xAxisIndex: 0,
          yAxisIndex: 0,
          itemStyle: {
            color: upColor,
            color0: downColor,
            borderColor: upColor,
            borderColor0: downColor,
          },
        },
        {
          name: 'MA5',
          type: 'line',
          data: maResult.ma5,
          xAxisIndex: 0,
          yAxisIndex: 0,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: '#f59e0b' },
        },
        {
          name: 'MA10',
          type: 'line',
          data: maResult.ma10,
          xAxisIndex: 0,
          yAxisIndex: 0,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: '#3b82f6' },
        },
        {
          name: 'MA20',
          type: 'line',
          data: maResult.ma20,
          xAxisIndex: 0,
          yAxisIndex: 0,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: '#a855f7' },
        },
        {
          name: 'MA60',
          type: 'line',
          data: maResult.ma60,
          xAxisIndex: 0,
          yAxisIndex: 0,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: '#06b6d4' },
        },
        {
          name: '成交量',
          type: 'bar',
          data: volumes,
          xAxisIndex: 1,
          yAxisIndex: 1,
          itemStyle: {
            color: (params: { dataIndex: number }) => {
              const idx = params.dataIndex;
              return data[idx] && data[idx].close >= data[idx].open ? upColor : downColor;
            },
          },
        },
      ],
    };
  }, [data, theme]);

  useEffect(() => {
    const handleResize = () => {
      chartRef.current?.getEchartsInstance().resize();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const periods: { value: KLinePeriod; label: string }[] = [
    { value: 'day', label: '日K' },
    { value: 'week', label: '周K' },
    { value: 'month', label: '月K' },
  ];

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold">K线图</CardTitle>
        <ToggleGroup type="single" value={period} onValueChange={v => v && onPeriodChange(v as KLinePeriod)} size="sm">
          {periods.map(p => (
            <ToggleGroupItem key={p.value} value={p.value} className="text-xs px-3">
              {p.label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardHeader>
      <CardContent className="pt-0">
        {loading ? (
          <div className="h-[400px] flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            <span className="text-sm">加载K线数据...</span>
          </div>
        ) : data.length === 0 ? (
          <div className="h-[400px] flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <svg className="h-12 w-12 text-muted-foreground/50" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
            </svg>
            <span className="text-sm">暂无K线数据</span>
          </div>
        ) : (
          <div style={{ height: '400px', width: '100%' }}>
            <ReactECharts
              ref={chartRef}
              option={option}
              style={{ height: '100%', width: '100%' }}
              notMerge={true}
              lazyUpdate={true}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
});
