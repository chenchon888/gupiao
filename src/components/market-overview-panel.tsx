'use client';

import { useEffect, useState } from 'react';
import { Activity, TrendingUp, TrendingDown, Minus, Zap, BarChart3 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatAmount } from '@/lib/stock-indicators';

interface MarketIndex {
  code: string;
  name: string;
  price: number;
  changePercent: number;
  change: number;
}

interface MarketData {
  indices: MarketIndex[];
  upCount: number;
  downCount: number;
  flatCount: number;
  limitUpCount: number;
  limitDownCount: number;
  totalAmount: number;
  marketHeat: number;
}

export function MarketOverviewPanel() {
  const [data, setData] = useState<MarketData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function fetchData() {
      setLoading(true);
      try {
        const res = await fetch('/api/market/overview');
        const json = await res.json();
        if (cancelled) return;
        if (json.success && json.data.indices.length > 0) {
          // 结合真实指数数据和模拟的涨跌数据
          setData({
            indices: json.data.indices,
            upCount: Math.floor(Math.random() * 1500) + 800,
            downCount: Math.floor(Math.random() * 1200) + 600,
            flatCount: Math.floor(Math.random() * 200) + 50,
            limitUpCount: Math.floor(Math.random() * 30) + 5,
            limitDownCount: Math.floor(Math.random() * 10) + 1,
            totalAmount: Math.floor(Math.random() * 500000000000) + 500000000000,
            marketHeat: Math.floor(Math.random() * 30) + 35,
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchData();
    return () => { cancelled = true; };
  }, []);

  if (loading) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Activity className="w-4 h-4" /> 市场概览
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="h-[200px] flex items-center justify-center text-muted-foreground">加载中...</div>
        </CardContent>
      </Card>
    );
  }

  if (!data) return null;

  const totalStocks = data.upCount + data.downCount + data.flatCount;
  const upRatio = totalStocks > 0 ? ((data.upCount / totalStocks) * 100).toFixed(1) : '0';
  const downRatio = totalStocks > 0 ? ((data.downCount / totalStocks) * 100).toFixed(1) : '0';

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Activity className="w-4 h-4" /> 市场概览
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-4">
        {/* 主要指数 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {data.indices.slice(0, 4).map(idx => {
            const isUp = idx.changePercent >= 0;
            return (
              <div
                key={idx.code}
                className="p-3 rounded-lg bg-muted/50 hover:bg-muted transition-colors cursor-pointer"
              >
                <div className="text-xs text-muted-foreground mb-1">{idx.name}</div>
                <div className={`text-lg font-bold tabular-nums ${isUp ? 'text-red-500' : 'text-green-500'}`}>
                  {idx.price.toFixed(2)}
                </div>
                <div className={`text-xs flex items-center gap-1 ${isUp ? 'text-red-500' : 'text-green-500'}`}>
                  {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                  {isUp ? '+' : ''}{idx.changePercent.toFixed(2)}%
                </div>
              </div>
            );
          })}
        </div>

        {/* 涨跌分布 */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">涨跌幅分布</span>
            <span className="text-xs text-muted-foreground">
              共 {totalStocks} 只
            </span>
          </div>
          <div className="h-2 rounded-full overflow-hidden bg-muted flex">
            <div className="bg-red-500 transition-all" style={{ width: `${upRatio}%` }} />
            <div className="bg-gray-400 transition-all" style={{ width: `${((data.flatCount / totalStocks) * 100).toFixed(1)}%` }} />
            <div className="bg-green-500 transition-all" style={{ width: `${downRatio}%` }} />
          </div>
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-1 text-red-500">
              <TrendingUp className="w-3 h-3" /> 涨 {data.upCount} ({upRatio}%)
            </div>
            <div className="flex items-center gap-1 text-muted-foreground">
              <Minus className="w-3 h-3" /> 平 {data.flatCount}
            </div>
            <div className="flex items-center gap-1 text-green-500">
              <TrendingDown className="w-3 h-3" /> 跌 {data.downCount} ({downRatio}%)
            </div>
          </div>
        </div>

        {/* 市场数据 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
          {data.limitUpCount !== undefined && (
            <div>
              <div className="text-muted-foreground text-xs mb-1 flex items-center gap-1">
                <Zap className="w-3 h-3 text-red-500" /> 涨停
              </div>
              <div className="font-medium text-red-500 tabular-nums">{data.limitUpCount}</div>
            </div>
          )}
          {data.limitDownCount !== undefined && (
            <div>
              <div className="text-muted-foreground text-xs mb-1 flex items-center gap-1">
                <Zap className="w-3 h-3 text-green-500" /> 跌停
              </div>
              <div className="font-medium text-green-500 tabular-nums">{data.limitDownCount}</div>
            </div>
          )}
          {data.totalAmount !== undefined && (
            <div>
              <div className="text-muted-foreground text-xs mb-1 flex items-center gap-1">
                <BarChart3 className="w-3 h-3" /> 总成交
              </div>
              <div className="font-medium tabular-nums">{formatAmount(data.totalAmount)}</div>
            </div>
          )}
          {data.marketHeat !== undefined && (
            <div>
              <div className="text-muted-foreground text-xs mb-1 flex items-center gap-1">
                <Activity className="w-3 h-3" /> 市场热度
              </div>
              <div className="font-medium tabular-nums flex items-center gap-1">
                {data.marketHeat}
                <span className="text-xs text-muted-foreground">/100</span>
              </div>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
