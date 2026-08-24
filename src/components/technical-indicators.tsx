'use client';

import { useMemo, useRef, useState, useEffect, memo } from 'react';
import ReactECharts from 'echarts-for-react';
import type { EChartsOption } from 'echarts';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { KLineData, IndicatorType } from '@/types/stock';
import {
  calculateMACD,
  calculateKDJ,
  calculateRSI,
  calculateBOLL,
} from '@/lib/stock-indicators';
import { useTheme } from '@/hooks/use-theme';

interface TechnicalIndicatorsProps {
  data: KLineData[];
  loading?: boolean;
}

export const TechnicalIndicators = memo(function TechnicalIndicators({ data, loading }: TechnicalIndicatorsProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';
  const textColor = isDark ? '#9ca3af' : '#6b7280';
  const borderColor = isDark ? '#374151' : '#e5e7eb';
  const upColor = '#ef4444';
  const downColor = '#22c55e';
  const bgColor = 'transparent';

  const [activeTab, setActiveTab] = useState<IndicatorType>('MACD');
  const chartRef = useRef<ReactECharts>(null);

  useEffect(() => {
    const handleResize = () => {
      chartRef.current?.getEchartsInstance().resize();
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const { option, latestValues } = useMemo(() => {
    const dates = data.map(d => d.date);
    let series: EChartsOption['series'] = [];
    let yAxis: EChartsOption['yAxis'] = {};
    const values: Record<string, number> = {};

    if (data.length === 0) {
      return { option: {}, latestValues: values };
    }

    if (activeTab === 'MACD') {
      const macdData = calculateMACD(data);
      const difValues = macdData.map(d => d.dif);
      const deaValues = macdData.map(d => d.dea);
      const macdValues = macdData.map(d => d.macd);

      const last = macdData[macdData.length - 1];
      values.DIF = last.dif;
      values.DEA = last.dea;
      values.MACD = last.macd;

      series = [
        {
          name: 'DIF',
          type: 'line',
          data: difValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#f59e0b' },
        },
        {
          name: 'DEA',
          type: 'line',
          data: deaValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#3b82f6' },
        },
        {
          name: 'MACD',
          type: 'bar',
          data: macdValues.map((v, i) => ({
            value: v,
            itemStyle: {
              color: v >= 0 ? upColor : downColor,
            },
          })),
          barWidth: '40%',
        },
      ];

      yAxis = {
        scale: true,
        splitLine: { lineStyle: { color: borderColor, type: 'dashed' } },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10 },
      };
    } else if (activeTab === 'KDJ') {
      const kdjData = calculateKDJ(data);
      const kValues = kdjData.map(d => d.k);
      const dValues = kdjData.map(d => d.d);
      const jValues = kdjData.map(d => d.j);

      const last = kdjData[kdjData.length - 1];
      values.K = last.k;
      values.D = last.d;
      values.J = last.j;

      series = [
        {
          name: 'K',
          type: 'line',
          data: kValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#f59e0b' },
        },
        {
          name: 'D',
          type: 'line',
          data: dValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#3b82f6' },
        },
        {
          name: 'J',
          type: 'line',
          data: jValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#a855f7' },
        },
      ];

      yAxis = {
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: borderColor, type: 'dashed' } },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10 },
      };
    } else if (activeTab === 'RSI') {
      const rsiData = calculateRSI(data);
      const rsi6Values = rsiData.map(d => d.rsi6);
      const rsi12Values = rsiData.map(d => d.rsi12);
      const rsi24Values = rsiData.map(d => d.rsi24);

      const last = rsiData[rsiData.length - 1];
      values.RSI6 = last.rsi6;
      values.RSI12 = last.rsi12;
      values.RSI24 = last.rsi24;

      series = [
        {
          name: 'RSI6',
          type: 'line',
          data: rsi6Values,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#f59e0b' },
        },
        {
          name: 'RSI12',
          type: 'line',
          data: rsi12Values,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#3b82f6' },
        },
        {
          name: 'RSI24',
          type: 'line',
          data: rsi24Values,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#a855f7' },
        },
      ];

      yAxis = {
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: borderColor, type: 'dashed' } },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10 },
      };
    } else if (activeTab === 'BOLL') {
      const bollData = calculateBOLL(data);
      const upperValues = bollData.map(d => (d.upper === 0 ? null : d.upper));
      const middleValues = bollData.map(d => (d.middle === 0 ? null : d.middle));
      const lowerValues = bollData.map(d => (d.lower === 0 ? null : d.lower));
      const closeValues = data.map(d => d.close);

      const last = bollData[bollData.length - 1];
      values.上轨 = last.upper;
      values.中轨 = last.middle;
      values.下轨 = last.lower;

      series = [
        {
          name: '上轨',
          type: 'line',
          data: upperValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: '#ef4444' },
          areaStyle: {
            color: 'transparent',
          },
        },
        {
          name: '下轨',
          type: 'line',
          data: lowerValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: '#22c55e' },
          areaStyle: {
            color: isDark ? 'rgba(59, 130, 246, 0.05)' : 'rgba(59, 130, 246, 0.03)',
          },
        },
        {
          name: '中轨',
          type: 'line',
          data: middleValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#3b82f6' },
        },
        {
          name: '收盘价',
          type: 'line',
          data: closeValues,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1, color: textColor, type: 'dashed' as const },
        },
      ];

      yAxis = {
        scale: true,
        splitLine: { lineStyle: { color: borderColor, type: 'dashed' } },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: textColor, fontSize: 10 },
      };
    }

    const option: EChartsOption = {
      backgroundColor: bgColor,
      animation: false,
      legend: {
        data: activeTab === 'MACD' ? ['DIF', 'DEA', 'MACD'] :
          activeTab === 'KDJ' ? ['K', 'D', 'J'] :
            activeTab === 'RSI' ? ['RSI6', 'RSI12', 'RSI24'] :
              ['上轨', '下轨', '中轨', '收盘价'],
        top: 0,
        textStyle: { color: textColor, fontSize: 11 },
        itemWidth: 14,
        itemHeight: 8,
      },
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        backgroundColor: isDark ? '#1f2937' : '#ffffff',
        borderColor: borderColor,
        textStyle: { color: isDark ? '#e5e7eb' : '#374151', fontSize: 12 },
      },
      grid: {
        left: '10px',
        right: '10px',
        top: '35px',
        bottom: '10px',
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: dates,
        boundaryGap: false,
        axisLine: { lineStyle: { color: borderColor } },
        axisLabel: { color: textColor, fontSize: 10 },
        splitLine: { show: false },
      },
      yAxis,
      dataZoom: [
        {
          type: 'inside',
          start: 60,
          end: 100,
        },
      ],
      series,
    };

    return { option, latestValues: values };
  }, [data, activeTab, theme]);

  const indicators: { value: IndicatorType; label: string }[] = [
    { value: 'MACD', label: 'MACD' },
    { value: 'KDJ', label: 'KDJ' },
    { value: 'RSI', label: 'RSI' },
    { value: 'BOLL', label: '布林带' },
  ];

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold">技术分析</CardTitle>
      </CardHeader>
      <CardContent className="pt-0">
        <Tabs value={activeTab} onValueChange={v => setActiveTab(v as IndicatorType)}>
          <TabsList className="mb-4">
            {indicators.map(i => (
              <TabsTrigger key={i.value} value={i.value} className="text-xs px-3">
                {i.label}
              </TabsTrigger>
            ))}
          </TabsList>

          {/* 当前值显示 */}
          <div className="flex flex-wrap gap-4 mb-3 text-xs">
            {Object.entries(latestValues).map(([k, v]) => (
              <div key={k} className="flex items-center gap-1.5">
                <span className="text-muted-foreground">{k}:</span>
                <span className="font-mono font-medium">{v.toFixed(2)}</span>
              </div>
            ))}
          </div>

          {loading ? (
            <div className="h-[280px] flex items-center justify-center text-muted-foreground">加载中...</div>
          ) : (
            <div style={{ height: '280px', width: '100%' }}>
              <ReactECharts
                ref={chartRef}
                option={option}
                style={{ height: '100%', width: '100%' }}
                notMerge={true}
                lazyUpdate={true}
              />
            </div>
          )}
        </Tabs>
      </CardContent>
    </Card>
  );
});
