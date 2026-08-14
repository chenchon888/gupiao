'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import ReactECharts from 'echarts-for-react';
import {
  RefreshCw, TrendingUp, TrendingDown, BarChart3, Settings,
  ChevronDown, ChevronUp, Filter, Zap, Target, Layers,
  Database, Search, X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTheme } from '@/hooks/use-theme';
import { StockHeader } from '@/components/stock-header';
import {
  factorScreen,
  runBacktest,
  FACTOR_DEFS,
  STRATEGY_DEFS,
} from '@/lib/quant-api';
import type {
  FactorType,
  FactorScreenResult,
  StockFactorData,
  StrategyType,
  BacktestResult,
  StrategyParam,
} from '@/types/stock';
import { cn, formatNumber, formatPercent } from '@/lib/utils';

export default function QuantPage() {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // 多因子选股状态
  const [factorResult, setFactorResult] = useState<FactorScreenResult | null>(null);
  const [selectedFactors, setSelectedFactors] = useState<FactorType[]>(
    FACTOR_DEFS.slice(0, 8).map(f => f.key),
  );
  const [showFactorPanel, setShowFactorPanel] = useState(true);
  const [keyword, setKeyword] = useState('');
  const [sortBy, setSortBy] = useState<'rank' | 'score' | 'change'>('rank');

  // 策略回测状态
  const [selectedStock, setSelectedStock] = useState<StockFactorData | null>(null);
  const [selectedStrategy, setSelectedStrategy] = useState<StrategyType>('ma_cross');
  const [backtestResult, setBacktestResult] = useState<BacktestResult | null>(null);
  const [strategyParams, setStrategyParams] = useState<Record<string, number | string>>({});
  const [initialCapital, setInitialCapital] = useState(100000);
  const [positionRatio, setPositionRatio] = useState(100);
  const [loading, setLoading] = useState(false);

  // 量化股票池管理
  const [quantStocks, setQuantStocks] = useState<{fullCode: string; name: string}[]>([]);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [searchResults, setSearchResults] = useState<{code: string; name: string; fullCode: string}[]>([]);
  const [searching, setSearching] = useState(false);

  const handleClearAll = async () => {
    try {
      await fetch('/api/quant/stocks?fullCode=all', { method: 'DELETE' });
      loadQuantStocks();
    } catch {}
  };

  const handleAddStock = async (fullCode: string, name: string) => {
    try {
      const res = await fetch('/api/quant/stocks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullCode, name }),
      });
      const data = await res.json();
      if (data.success) {
        setSearchKeyword('');
        setSearchResults([]);
        loadQuantStocks();
      }
    } catch (e) {
      console.error('添加失败', e);
    }
  };

  const handleRemoveStock = async (fullCode: string) => {
    try {
      const res = await fetch(`/api/quant/stocks?fullCode=${encodeURIComponent(fullCode)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        loadQuantStocks();
      }
    } catch (e) {
      console.error('删除失败', e);
    }
  };

  // 加载量化股票池
  useEffect(() => {
    loadQuantStocks();
  }, []);

  const loadQuantStocks = async () => {
    try {
      const res = await fetch('/api/quant/stocks');
      const json = await res.json();
      if (json.success) setQuantStocks(json.data);
    } catch {}
  };

  const addQuantStock = async (stock: {code: string; name: string; market: string; fullCode: string}) => {
    try {
      await fetch('/api/quant/stocks', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ fullCode: stock.fullCode, name: stock.name }),
      });
      setSearchKeyword('');
      setSearchResults([]);
      loadQuantStocks();
    } catch {}
  };

  const removeQuantStock = async (fullCode: string) => {
    try {
      await fetch('/api/quant/stocks', {
        method: 'DELETE',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ fullCode }),
      });
      loadQuantStocks();
    } catch {}
  };

  const searchStock = async (kw: string) => {
    if (!kw.trim()) { setSearchResults([]); return; }
    setSearching(true);
    try {
      const res = await fetch(`/api/stock/search?q=${encodeURIComponent(kw)}`);
      const json = await res.json();
      if (json.success) setSearchResults(json.data);
    } catch {}
    setSearching(false);
  };

  // 初始化
  useEffect(() => {
    const result = factorScreen(selectedFactors);
    setFactorResult(result);
    if (result.stocks.length > 0) {
      setSelectedStock(result.stocks[0]);
    }
  }, []);

  // 默认策略参数
  useEffect(() => {
    const def = STRATEGY_DEFS.find(s => s.key === selectedStrategy);
    if (def) {
      const params: Record<string, number | string> = {};
      def.params.forEach((p: StrategyParam) => { params[p.key] = p.defaultValue; });
      setStrategyParams(params);
    }
  }, [selectedStrategy]);

  // 选中股票变化时自动回测
  useEffect(() => {
    if (selectedStock) {
      runBacktestForStock(selectedStock);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedStock, selectedStrategy, strategyParams, initialCapital, positionRatio]);

  const runBacktestForStock = (stock: StockFactorData) => {
    setLoading(true);
    setTimeout(() => {
      const result = runBacktest({
        strategy: selectedStrategy,
        code: stock.code,
        name: stock.name,
        startDate: '',
        endDate: '',
        initialCapital,
        positionRatio: positionRatio / 100,
        params: strategyParams,
      });
      setBacktestResult(result);
      setLoading(false);
    }, 200);
  };

  const handleRefresh = () => {
    const result = factorScreen(selectedFactors);
    setFactorResult(result);
  };

  const toggleFactor = (key: FactorType) => {
    setSelectedFactors(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key],
    );
  };

  const applyFactorSelection = () => {
    const result = factorScreen(selectedFactors);
    setFactorResult(result);
  };

  // 过滤股票
  const filteredStocks = useMemo(() => {
    if (!factorResult) return [];
    let list = factorResult.stocks;
    if (keyword) {
      const kw = keyword.toLowerCase();
      list = list.filter(s =>
        s.code.toLowerCase().includes(kw) || s.name.toLowerCase().includes(kw),
      );
    }
    if (sortBy === 'score') {
      list = [...list].sort((a, b) => b.totalScore - a.totalScore);
    } else if (sortBy === 'change') {
      list = [...list].sort((a, b) => b.changePercent - a.changePercent);
    } else {
      list = [...list].sort((a, b) => a.rank - b.rank);
    }
    return list;
  }, [factorResult, keyword, sortBy]);

  const currentStrategy = STRATEGY_DEFS.find(s => s.key === selectedStrategy);

  // 回测收益曲线图配置
  const equityChartOption = useMemo(() => {
    if (!backtestResult) return {};
    const dates = backtestResult.equityCurve.map(p => p.date);
    const strategyData = backtestResult.equityCurve.map(p => +(p.value * 100 - 100).toFixed(2));
    const benchmarkData = backtestResult.equityCurve.map(p => +(p.benchmark * 100 - 100).toFixed(2));
    const drawdownData = backtestResult.drawdownCurve.map(p => p.value);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? '#1f2937' : '#fff',
        borderColor: isDark ? '#374151' : '#e5e7eb',
        textStyle: { color: isDark ? '#e5e7eb' : '#1f2937', fontSize: 12 },
        formatter: (params: any) => {
          let html = `<div style="font-weight:600;margin-bottom:4px">${params[0].axisValue}</div>`;
          params.forEach((p: any) => {
            const color = p.color;
            const val = typeof p.value === 'number' ? p.value.toFixed(2) + '%' : p.value;
            html += `<div style="display:flex;justify-content:space-between;gap:16px"><span><span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:${color};margin-right:6px"></span>${p.seriesName}</span><span style="font-weight:600">${val}</span></div>`;
          });
          return html;
        },
      },
      legend: {
        data: ['策略收益', '基准收益', '回撤'],
        textStyle: { color: isDark ? '#9ca3af' : '#6b7280', fontSize: 12 },
        top: 0,
        right: 0,
      },
      grid: [
        { left: 50, right: 20, top: 30, height: '55%' },
        { left: 50, right: 20, top: '72%', height: '20%' },
      ],
      xAxis: [
        {
          type: 'category',
          data: dates,
          gridIndex: 0,
          axisLine: { lineStyle: { color: isDark ? '#374151' : '#e5e7eb' } },
          axisLabel: { show: false },
          axisTick: { show: false },
        },
        {
          type: 'category',
          data: dates,
          gridIndex: 1,
          axisLine: { lineStyle: { color: isDark ? '#374151' : '#e5e7eb' } },
          axisLabel: { color: isDark ? '#6b7280' : '#9ca3af', fontSize: 10 },
          axisTick: { show: false },
        },
      ],
      yAxis: [
        {
          type: 'value',
          gridIndex: 0,
          axisLine: { show: false },
          axisTick: { show: false },
          splitLine: { lineStyle: { color: isDark ? '#1f2937' : '#f3f4f6', type: 'dashed' } },
          axisLabel: { color: isDark ? '#6b7280' : '#9ca3af', fontSize: 11, formatter: '{value}%' },
        },
        {
          type: 'value',
          gridIndex: 1,
          axisLine: { show: false },
          axisTick: { show: false },
          splitLine: { lineStyle: { color: isDark ? '#1f2937' : '#f3f4f6', type: 'dashed' } },
          axisLabel: { color: isDark ? '#6b7280' : '#9ca3af', fontSize: 11, formatter: '{value}%' },
        },
      ],
      series: [
        {
          name: '策略收益',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: strategyData,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 2, color: '#3b82f6' },
          areaStyle: {
            color: {
              type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(59,130,246,0.25)' },
                { offset: 1, color: 'rgba(59,130,246,0.02)' },
              ],
            },
          },
        },
        {
          name: '基准收益',
          type: 'line',
          xAxisIndex: 0,
          yAxisIndex: 0,
          data: benchmarkData,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: isDark ? '#6b7280' : '#9ca3af', type: 'dashed' },
        },
        {
          name: '回撤',
          type: 'line',
          xAxisIndex: 1,
          yAxisIndex: 1,
          data: drawdownData,
          smooth: true,
          symbol: 'none',
          lineStyle: { width: 1.5, color: '#ef4444' },
          areaStyle: {
            color: {
              type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
              colorStops: [
                { offset: 0, color: 'rgba(239,68,68,0.02)' },
                { offset: 1, color: 'rgba(239,68,68,0.2)' },
              ],
            },
          },
        },
      ],
      dataZoom: [
        { type: 'inside', xAxisIndex: [0, 1], start: 0, end: 100 },
      ],
    };
  }, [backtestResult, isDark]);

  // 因子分布雷达图
  const factorRadarOption = useMemo(() => {
    if (!selectedStock || !factorResult) return {};
    const factors = factorResult.factors;
    const indicator = factors.map(f => ({
      name: f.name,
      max: 100,
    }));
    const values = factors.map(f => selectedStock.factorScores[f.key] ?? 0);

    return {
      backgroundColor: 'transparent',
      tooltip: {
        backgroundColor: isDark ? '#1f2937' : '#fff',
        borderColor: isDark ? '#374151' : '#e5e7eb',
        textStyle: { color: isDark ? '#e5e7eb' : '#1f2937', fontSize: 12 },
      },
      radar: {
        indicator,
        radius: '65%',
        center: ['50%', '50%'],
        axisName: { color: isDark ? '#9ca3af' : '#6b7280', fontSize: 11 },
        splitLine: { lineStyle: { color: isDark ? '#1f2937' : '#e5e7eb' } },
        splitArea: { areaStyle: { color: isDark ? ['#111827', '#0f172a'] : ['#f9fafb', '#fff'] } },
        axisLine: { lineStyle: { color: isDark ? '#1f2937' : '#e5e7eb' } },
      },
      series: [{
        type: 'radar',
        data: [{
          value: values,
          name: selectedStock.name,
          lineStyle: { width: 2, color: '#3b82f6' },
          areaStyle: { color: 'rgba(59,130,246,0.25)' },
          itemStyle: { color: '#3b82f6' },
        }],
      }],
    };
  }, [selectedStock, factorResult, isDark]);

  const categoryColors: Record<string, string> = {
    value: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    quality: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    growth: 'bg-purple-500/20 text-purple-400 border-purple-500/30',
    momentum: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    volatility: 'bg-pink-500/20 text-pink-400 border-pink-500/30',
    liquidity: 'bg-cyan-500/20 text-cyan-400 border-cyan-500/30',
    sentiment: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
  };

  return (
    <div className="h-full flex flex-col gap-3 p-3 overflow-hidden">

      {/* 顶部量化概览指标 */}
        {backtestResult && (
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
            <StatCard label="总收益率" value={`${backtestResult.totalReturn > 0 ? '+' : ''}${backtestResult.totalReturn}%`} valueClass={backtestResult.totalReturn >= 0 ? 'text-red-500' : 'text-green-500'} />
            <StatCard label="年化收益" value={`${backtestResult.annualReturn > 0 ? '+' : ''}${backtestResult.annualReturn}%`} valueClass={backtestResult.annualReturn >= 0 ? 'text-red-500' : 'text-green-500'} />
            <StatCard label="最大回撤" value={`${backtestResult.maxDrawdown}%`} valueClass="text-orange-400" />
            <StatCard label="夏普比率" value={backtestResult.sharpeRatio.toString()} valueClass="text-blue-400" />
            <StatCard label="胜率" value={`${backtestResult.winRate}%`} valueClass="text-purple-400" />
            <StatCard label="盈亏比" value={backtestResult.profitFactor.toString()} valueClass="text-emerald-400" />
            <StatCard label="交易次数" value={backtestResult.totalTrades.toString()} valueClass="text-cyan-400" />
            <StatCard label="平均持仓" value={`${backtestResult.holdDays}天`} valueClass="text-amber-400" />
          </div>
        )}

        {/* 股票池管理 */}
        <Card className="flex-shrink-0">
          <CardHeader className="py-2 px-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Database className="w-4 h-4 text-blue-500" />
                <CardTitle className="text-sm font-semibold">股票池管理</CardTitle>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="输入股票代码/名称搜索添加..."
                    className="h-7 w-56 rounded-md border border-input bg-background pl-7 pr-2 text-xs outline-none focus:border-blue-500"
                    value={searchKeyword}
                    onChange={(e) => {
                      setSearchKeyword(e.target.value);
                      if (e.target.value.trim().length >= 2) {
                        searchStock(e.target.value.trim());
                      } else {
                        setSearchResults([]);
                      }
                    }}
                    onFocus={() => {
                      if (searchKeyword.trim().length >= 2) {
                        searchStock(searchKeyword.trim());
                      }
                    }}
                    onBlur={() => setTimeout(() => setSearchResults([]), 200)}
                  />
                  {searchResults.length > 0 && (
                    <div className="absolute top-full left-0 mt-1 w-56 max-h-48 overflow-y-auto rounded-md border border-border bg-card shadow-lg z-50">
                      {searchResults.map((result) => (
                        <button
                          key={result.fullCode}
                          className="w-full text-left px-3 py-1.5 text-xs hover:bg-accent flex items-center justify-between"
                          onMouseDown={() => {
                            handleAddStock(result.fullCode, result.name);
                            setSearchKeyword('');
                            setSearchResults([]);
                          }}
                        >
                          <span className="font-medium">{result.name}</span>
                          <span className="text-muted-foreground">{result.fullCode}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {quantStocks.length > 0 && (
                  <button
                    onClick={handleClearAll}
                    className="h-7 px-2 text-xs text-destructive hover:text-destructive/80 hover:bg-destructive/10 rounded border border-destructive/30 transition-colors"
                    title="清空全部"
                  >
                    清空
                  </button>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="py-2 px-4">
            <div className="flex flex-wrap gap-1.5">
              {quantStocks.map((stock) => (
                <div key={stock.fullCode} className="flex items-center gap-1 px-2 py-0.5 bg-blue-500/10 border border-blue-500/20 rounded text-xs">
                  <span className="text-blue-400 font-medium">{stock.name}</span>
                  <span className="text-muted-foreground">{stock.fullCode}</span>
                  <button
                    onClick={() => handleRemoveStock(stock.fullCode)}
                    className="ml-0.5 text-muted-foreground hover:text-red-400 transition-colors"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">

          {/* 左侧：多因子选股 */}
          <Card className="w-full lg:w-[380px] xl:w-[420px] flex flex-col overflow-hidden">
            <CardHeader className="py-3 px-4 flex-shrink-0 border-b border-border/40">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-blue-500" />
                  <CardTitle className="text-sm font-semibold">多因子选股</CardTitle>
                  <Badge variant="secondary" className="text-xs font-normal">
                    {factorResult?.stocks.length ?? 0}只
                  </Badge>
                </div>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={handleRefresh}>
                    <RefreshCw className="w-3.5 h-3.5" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    onClick={() => setShowFactorPanel(!showFactorPanel)}
                  >
                    <Settings className="w-3.5 h-3.5" />
                  </Button>
                </div>
              </div>

              {/* 因子筛选面板 */}
              {showFactorPanel && (
                <div className="mt-3 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">已选 {selectedFactors.length} 个因子</span>
                    <Button variant="default" size="sm" className="h-6 text-xs" onClick={applyFactorSelection}>
                      应用筛选
                    </Button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {FACTOR_DEFS.map(f => (
                      <button
                        key={f.key}
                        onClick={() => toggleFactor(f.key)}
                        className={cn(
                          'px-2 py-0.5 text-[11px] rounded border transition-all',
                          selectedFactors.includes(f.key)
                            ? `border-transparent ${categoryColors[f.category]}`
                            : 'border-border/50 text-muted-foreground hover:border-border bg-transparent',
                        )}
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 搜索 + 排序 */}
              <div className="mt-3 flex items-center gap-2">
                <div className="flex-1 relative">
                  <Filter className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="搜索股票代码/名称"
                    className="h-7 pl-7 text-xs"
                    value={keyword}
                    onChange={e => setKeyword(e.target.value)}
                  />
                </div>
                <select
                  value={sortBy}
                  onChange={e => setSortBy(e.target.value as any)}
                  className="h-7 px-2 text-xs rounded-md border border-input bg-background text-foreground"
                >
                  <option value="rank">按排名</option>
                  <option value="score">按得分</option>
                  <option value="change">按涨幅</option>
                </select>
              </div>
            </CardHeader>

            <CardContent className="flex-1 overflow-y-auto p-0">
              <div className="divide-y divide-border/40">
                {filteredStocks.map(stock => (
                  <div
                    key={stock.code}
                    onClick={() => setSelectedStock(stock)}
                    className={cn(
                      'px-4 py-2.5 cursor-pointer transition-colors',
                      selectedStock?.code === stock.code
                        ? 'bg-blue-500/10 border-l-2 border-l-blue-500'
                        : 'hover:bg-muted/30 border-l-2 border-l-transparent',
                    )}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground w-5">{stock.rank}</span>
                        <span className="font-medium text-sm">{stock.name}</span>
                        <span className="text-xs text-muted-foreground">{stock.market}{stock.code}</span>
                      </div>
                      <div className="text-right">
                        <div className={cn(
                          'text-sm font-semibold tabular-nums',
                          stock.changePercent >= 0 ? 'text-red-500' : 'text-green-500',
                        )}>
                          {stock.changePercent > 0 ? '+' : ''}{stock.changePercent}%
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium tabular-nums">{stock.price.toFixed(2)}</span>
                        <span className={cn(
                          'px-1.5 py-0.5 text-[10px] rounded font-medium',
                          stock.totalScore >= 70 ? 'bg-emerald-500/20 text-emerald-400' :
                          stock.totalScore >= 50 ? 'bg-blue-500/20 text-blue-400' :
                          stock.totalScore >= 30 ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-gray-500/20 text-gray-400',
                        )}>
                          综合 {stock.totalScore}分
                        </span>
                      </div>
                      <div className="flex gap-1 max-w-[140px] flex-wrap justify-end">
                        {factorResult?.factors.slice(0, 3).map(f => (
                          <span key={f.key} className="text-[10px] text-muted-foreground">
                            {f.name.replace(/[（(].+[）)]/g, '')}: {Math.round(stock.factorScores[f.key] ?? 0)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* 右侧：策略回测 */}
          <div className="flex-1 min-w-0 flex flex-col gap-3 overflow-hidden">
            <Card className="flex-1 flex flex-col overflow-hidden">
              <CardHeader className="py-3 px-4 flex-shrink-0 border-b border-border/40">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-purple-500" />
                    <CardTitle className="text-sm font-semibold">
                      策略回测
                      {selectedStock && (
                        <span className="ml-2 font-normal text-xs text-muted-foreground">
                          {selectedStock.name} ({selectedStock.market}{selectedStock.code})
                        </span>
                      )}
                    </CardTitle>
                  </div>

                  {/* 策略选择 */}
                  <div className="flex items-center gap-2 flex-wrap">
                    {currentStrategy?.params.map((p: StrategyParam) => (
                      <div key={p.key} className="flex items-center gap-1.5">
                        <span className="text-xs text-muted-foreground whitespace-nowrap">{p.name}</span>
                        <input
                          type="number"
                          value={strategyParams[p.key] as number ?? ''}
                          onChange={e => setStrategyParams({ ...strategyParams, [p.key]: Number(e.target.value) })}
                          className="w-14 h-6 px-1.5 text-xs rounded border border-input bg-background text-center"
                          min={p.min}
                          max={p.max}
                          step={p.step}
                        />
                      </div>
                    ))}
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-muted-foreground">仓位</span>
                      <input
                        type="number"
                        value={positionRatio}
                        onChange={e => setPositionRatio(Math.min(100, Math.max(10, Number(e.target.value))))}
                        className="w-14 h-6 px-1.5 text-xs rounded border border-input bg-background text-center"
                      />
                      <span className="text-xs text-muted-foreground">%</span>
                    </div>
                  </div>
                </div>

                {/* 策略 Tab */}
                <div className="mt-2 flex gap-1 overflow-x-auto pb-1">
                  {STRATEGY_DEFS.map(s => (
                    <button
                      key={s.key}
                      onClick={() => setSelectedStrategy(s.key)}
                      className={cn(
                        'px-3 py-1 text-xs rounded-md whitespace-nowrap transition-all',
                        selectedStrategy === s.key
                          ? 'bg-blue-500/20 text-blue-400 border border-blue-500/40'
                          : 'text-muted-foreground border border-transparent hover:text-foreground hover:bg-muted/30',
                      )}
                    >
                      {s.name}
                    </button>
                  ))}
                </div>
              </CardHeader>

              <CardContent className="flex-1 p-3 overflow-y-auto">
                {!backtestResult && loading && (
                  <div className="h-full flex items-center justify-center text-muted-foreground text-sm">
                    <RefreshCw className="w-5 h-5 animate-spin mr-2" />
                    回测计算中...
                  </div>
                )}

                {backtestResult && (
                  <div className="h-full flex flex-col gap-3">
                    {/* 策略描述 */}
                    <div className="text-xs text-muted-foreground bg-muted/30 rounded-lg p-3 border border-border/30">
                      <span className="font-medium text-foreground">{currentStrategy?.name}</span>
                      <span className="mx-2">·</span>
                      <span>{currentStrategy?.description}</span>
                      <span className="mx-2">·</span>
                      <span>回测区间：{backtestResult.startDate} ~ {backtestResult.endDate}</span>
                    </div>

                    {/* 净值曲线图 */}
                    <div className="h-[280px] flex-shrink-0">
                      <ReactECharts
                        option={equityChartOption}
                        notMerge
                        lazyUpdate
                        style={{ height: '100%', width: '100%' }}
                        opts={{ renderer: 'canvas' }}
                      />
                    </div>

                    {/* 详细指标 + 交易记录 */}
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3 min-h-[200px]">
                      {/* 因子雷达图 */}
                      {selectedStock && factorResult && (
                        <Card className="overflow-hidden">
                          <CardHeader className="py-2 px-3 border-b border-border/40">
                            <CardTitle className="text-xs font-medium flex items-center gap-2">
                              <Layers className="w-3.5 h-3.5 text-purple-500" />
                              因子得分分布
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="p-2">
                            <div className="h-[200px]">
                              <ReactECharts
                                option={factorRadarOption}
                                notMerge
                                lazyUpdate
                                style={{ height: '100%', width: '100%' }}
                                opts={{ renderer: 'canvas' }}
                              />
                            </div>
                          </CardContent>
                        </Card>
                      )}

                      {/* 交易记录 */}
                      <Card className="overflow-hidden">
                        <CardHeader className="py-2 px-3 border-b border-border/40 flex flex-row items-center justify-between">
                          <CardTitle className="text-xs font-medium flex items-center gap-2">
                            <Zap className="w-3.5 h-3.5 text-yellow-500" />
                            交易记录
                          </CardTitle>
                          <span className="text-[11px] text-muted-foreground">{backtestResult.trades.length}笔</span>
                        </CardHeader>
                        <CardContent className="p-0 max-h-[200px] overflow-y-auto">
                          <table className="w-full text-xs">
                            <thead className="sticky top-0 bg-muted/50 backdrop-blur">
                              <tr className="text-muted-foreground">
                                <th className="px-3 py-1.5 text-left font-normal">日期</th>
                                <th className="px-2 py-1.5 text-left font-normal">方向</th>
                                <th className="px-2 py-1.5 text-right font-normal">价格</th>
                                <th className="px-2 py-1.5 text-right font-normal">数量</th>
                                <th className="px-3 py-1.5 text-left font-normal">原因</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-border/30">
                              {[...backtestResult.trades].reverse().map((t, i) => (
                                <tr key={i}>
                                  <td className="px-3 py-1.5">{t.date}</td>
                                  <td className="px-2 py-1.5">
                                    <span className={cn(
                                      'px-1.5 py-0.5 rounded text-[10px] font-medium',
                                      t.type === 'buy'
                                        ? 'bg-red-500/20 text-red-400'
                                        : 'bg-green-500/20 text-green-400',
                                    )}>
                                      {t.type === 'buy' ? '买入' : '卖出'}
                                    </span>
                                  </td>
                                  <td className="px-2 py-1.5 text-right tabular-nums">{t.price.toFixed(2)}</td>
                                  <td className="px-2 py-1.5 text-right tabular-nums">{formatNumber(t.shares)}</td>
                                  <td className="px-3 py-1.5 text-muted-foreground truncate max-w-[180px]" title={t.reason}>
                                    {t.reason}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </CardContent>
                      </Card>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="rounded-lg border border-border/40 bg-card/50 px-3 py-2">
      <div className="text-[11px] text-muted-foreground mb-0.5">{label}</div>
      <div className={cn('text-sm font-semibold tabular-nums', valueClass)}>{value}</div>
    </div>
  );
}
