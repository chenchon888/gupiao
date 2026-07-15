'use client';

import { useEffect, useRef, useMemo } from 'react';
import * as echarts from 'echarts';
import { useTheme } from '@/hooks/use-theme';
import type { MinuteDataPoint } from '@/types/stock';

interface IntradayChartProps {
  data: MinuteDataPoint[];
  preClose: number;
  lowBuyZone: [number, number];
  highSellZone: [number, number];
  stockName?: string;
  currentPrice?: number;
}

export function IntradayChart({
  data,
  preClose,
  lowBuyZone,
  highSellZone,
  stockName,
  currentPrice,
}: IntradayChartProps) {
  const chartRef = useRef<HTMLDivElement>(null);
  const chartInstanceRef = useRef<echarts.ECharts | null>(null);
  const { theme } = useTheme();

  const isDark = theme === 'dark';

  const upColor = '#ef4444';
  const downColor = '#22c55e';
  const textColor = isDark ? '#94a3b8' : '#64748b';
  const gridColor = isDark ? '#1e293b' : '#e2e8f0';
  const bgColor = 'transparent';

  const prices = data.map(d => d.price);
  const minPrice = Math.min(...prices, lowBuyZone[0] * 0.99);
  const maxPrice = Math.max(...prices, highSellZone[1] * 1.01);

  const option = useMemo(() => {
    const times = data.map(d => d.time);
    const priceData = data.map(d => d.price);
    const avgData = data.map(d => d.avgPrice);
    const volumeData = data.map((d, i) => {
      const prevPrice = i > 0 ? data[i - 1].price : preClose;
      return {
        value: d.volume,
        itemStyle: { color: d.price >= prevPrice ? upColor : downColor },
      };
    });

    const currentP = currentPrice ?? (priceData.length > 0 ? priceData[priceData.length - 1] : preClose);

    return {
      backgroundColor: bgColor,
      animation: false,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: isDark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.95)',
        borderColor: isDark ? '#334155' : '#e2e8f0',
        textStyle: { color: isDark ? '#e2e8f0' : '#1e293b', fontSize: 12 },
        formatter: (params: any) => {
          let html = `<div style="font-weight:600;margin-bottom:4px">${params[0]?.axisValue || ''}</div>`;
          params.forEach((p: any) => {
            if (p.seriesType === 'line') {
              html += `<div style="display:flex;align-items:center;gap:6px;font-size:12px">
                <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${p.color}"></span>
                <span>${p.seriesName}: ${typeof p.value === 'number' ? p.value.toFixed(2) : p.value}</span>
              </div>`;
            }
          });
          return html;
        },
      },
      grid: [
        { left: 60, right: 60, top: 30, height: '55%' },
        { left: 60, right: 60, top: '72%', height: '20%' },
      ],
      xAxis: [
        {
          type: 'category',
          data: times,
          gridIndex: 0,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: textColor, fontSize: 10, interval: 30 },
          splitLine: { show: false },
        },
        {
          type: 'category',
          data: times,
          gridIndex: 1,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { show: false },
          splitLine: { show: false },
        },
      ],
      yAxis: [
        {
          type: 'value',
          gridIndex: 0,
          scale: true,
          min: minPrice,
          max: maxPrice,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: {
            color: textColor,
            fontSize: 10,
            formatter: (v: number) => v.toFixed(2),
          },
          splitLine: { lineStyle: { color: gridColor, type: 'dashed' } },
        },
        {
          type: 'value',
          gridIndex: 1,
          scale: true,
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { show: false },
          splitLine: { show: false },
        },
      ],
      series: [
        // 低吸区间背景
        {
          name: '低吸区间',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: priceData.map(() => lowBuyZone[1]),
          lineStyle: { opacity: 0 },
          symbol: 'none',
          markArea: {
            silent: true,
            data: [
              [
                { yAxis: lowBuyZone[0], itemStyle: { color: 'rgba(234, 179, 8, 0.1)' } },
                { yAxis: lowBuyZone[1] },
              ],
            ],
          },
        },
        // 高抛区间背景
        {
          name: '高抛区间',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: priceData.map(() => highSellZone[0]),
          lineStyle: { opacity: 0 },
          symbol: 'none',
          markArea: {
            silent: true,
            data: [
              [
                { yAxis: highSellZone[0], itemStyle: { color: 'rgba(34, 197, 94, 0.1)' } },
                { yAxis: highSellZone[1] },
              ],
            ],
          },
        },
        // 分时价格线
        {
          name: '价格',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: priceData,
          smooth: true,
          symbol: 'none',
          lineStyle: { color: '#3b82f6', width: 1.5 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: 'rgba(59, 130, 246, 0.2)' },
              { offset: 1, color: 'rgba(59, 130, 246, 0)' },
            ]),
          },
          markLine: {
            silent: true,
            symbol: 'none',
            data: [
              { yAxis: preClose, lineStyle: { color: textColor, type: 'dashed', width: 1 } },
            ],
          },
        },
        // 均价线
        {
          name: '均价',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: avgData,
          smooth: false,
          symbol: 'none',
          lineStyle: { color: '#f59e0b', width: 1, type: 'dashed' },
        },
        // 当前价格点
        {
          name: '当前价',
          type: 'scatter',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: [[times.length - 1, currentP]],
          symbolSize: 8,
          itemStyle: {
            color: currentP >= preClose ? upColor : downColor,
            borderColor: isDark ? '#0f172a' : '#ffffff',
            borderWidth: 2,
          },
          label: {
            show: true,
            position: 'right',
            formatter: currentP.toFixed(2),
            fontSize: 11,
            fontWeight: 'bold',
            color: currentP >= preClose ? upColor : downColor,
          },
        },
        // 成交量
        {
          name: '成交量',
          type: 'bar',
          xAxisIndex: 1,
          yAxisIndex: 1,
          data: volumeData,
          barWidth: '60%',
        },
      ],
    } as echarts.EChartsOption;
  }, [data, preClose, lowBuyZone, highSellZone, currentPrice, isDark, minPrice, maxPrice, textColor, gridColor, bgColor]);

  useEffect(() => {
    if (!chartRef.current) return;

    const chart = echarts.init(chartRef.current, undefined, { renderer: 'canvas' });
    chartInstanceRef.current = chart;

    const handleResize = () => chart.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      chart.dispose();
    };
  }, []);

  useEffect(() => {
    if (chartInstanceRef.current) {
      chartInstanceRef.current.setOption(option, { notMerge: true });
    }
  }, [option]);

  return (
    <div className="relative w-full h-full">
      {stockName && (
        <div className="absolute top-2 left-3 z-10 text-sm font-semibold">
          {stockName}
          <span className="ml-2 text-xs text-muted-foreground font-normal">分时图</span>
        </div>
      )}
      {/* 区间标注图例 */}
      <div className="absolute top-2 right-3 z-10 flex gap-3 text-[10px]">
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-yellow-500/20 border border-yellow-500/30"></div>
          <span className="text-muted-foreground">低吸区</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="w-3 h-3 rounded-sm bg-green-500/20 border border-green-500/30"></div>
          <span className="text-muted-foreground">高抛区</span>
        </div>
      </div>
      <div ref={chartRef} className="w-full h-full" />
    </div>
  );
}
