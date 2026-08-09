'use client';

import { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, AlertTriangle, Info, BarChart3, ArrowUp, ArrowDown, Minus, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';

interface MoneyFlowData {
  stockCode: string;
  stockName: string;
  date: string;
  totalAmount: number;
  bigBuy: number;
  bigSell: number;
  bigNet: number;
  midBuy: number;
  midSell: number;
  midNet: number;
  smallBuy: number;
  smallSell: number;
  smallNet: number;
  priceChange: number;
  disguise: { disguised: boolean; reason: string };
  details: { time: string; price: number; volume: number; amount: number; type: string }[];
}

function formatMoney(val: number): string {
  if (Math.abs(val) >= 100000000) return (val / 100000000).toFixed(2) + '亿';
  if (Math.abs(val) >= 10000) return (val / 10000).toFixed(0) + '万';
  return val.toFixed(0);
}

export function MoneyFlowPanel({ stockCode }: { stockCode: string }) {
  const [data, setData] = useState<MoneyFlowData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!stockCode) return;
    fetchData();
  }, [stockCode]);

  const fetchData = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/real/money-flow?code=${stockCode}`);
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      } else {
        setError(json.error || '获取数据失败');
      }
    } catch {
      setError('请求失败');
    }
    setLoading(false);
  };

  const FlowBar = ({ buy, sell, label, color }: { buy: number; sell: number; label: string; color: string }) => {
    const total = buy + sell;
    const net = buy - sell;
    const buyPct = total > 0 ? (buy / total) * 100 : 50;
    const sellPct = total > 0 ? (sell / total) * 100 : 50;

    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-muted-foreground">{label}</span>
          <div className="flex items-center gap-3">
            <span className="text-red-500 font-medium">
              <ArrowUp className="w-3 h-3 inline mr-0.5" />{formatMoney(buy)}
            </span>
            <span className="text-green-500 font-medium">
              <ArrowDown className="w-3 h-3 inline mr-0.5" />{formatMoney(sell)}
            </span>
          </div>
        </div>
        {/* 进度条 */}
        <div className="flex h-1.5 rounded-full overflow-hidden bg-muted">
          <div className="bg-red-500/70 transition-all" style={{ width: `${buyPct}%` }} />
          <div className="bg-green-500/70 transition-all" style={{ width: `${sellPct}%` }} />
        </div>
        <div className={cn(
          'text-xs font-medium',
          net > 0 ? 'text-red-500' : net < 0 ? 'text-green-500' : 'text-muted-foreground'
        )}>
          净额: {net > 0 ? '+' : ''}{formatMoney(net)}
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6 flex items-center justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
          <span className="ml-2 text-sm text-muted-foreground">加载资金流向数据...</span>
        </CardContent>
      </Card>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Info className="w-4 h-4" />
            <span>{error}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <BarChart3 className="w-4 h-4" />
            <span>选择股票查看资金流向分析</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-sm font-semibold flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-blue-500" />
          资金流向
          {data.date && <span className="text-xs font-normal text-muted-foreground">{data.date}</span>}
        </CardTitle>
        <button
          onClick={fetchData}
          className="text-xs text-blue-500 hover:text-blue-400 transition-colors"
        >
          刷新
        </button>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* 主力伪装预警 */}
        {data.disguise?.disguised && (
          <div className="p-2 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-medium text-amber-500">⚠️ 疑似主力异常行为</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{data.disguise.reason}</p>
            </div>
          </div>
        )}

        {/* 总成交额 */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-muted-foreground">总成交额</span>
          <span className="font-medium">{formatMoney(data.totalAmount)}</span>
        </div>

        {/* 主力（大单） */}
        <FlowBar buy={data.bigBuy} sell={data.bigSell} label="主力资金 (≥100万)" color="red" />
        {/* 中户 */}
        <FlowBar buy={data.midBuy} sell={data.midSell} label="中户资金 (10-100万)" color="yellow" />
        {/* 散户（小单） */}
        <FlowBar buy={data.smallBuy} sell={data.smallSell} label="散户资金 (<10万)" color="green" />

        {/* 净流向汇总 */}
        <div className="pt-2 border-t border-border">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-[10px] text-muted-foreground">主力净额</div>
              <div className={cn(
                'text-xs font-bold',
                data.bigNet > 0 ? 'text-red-500' : data.bigNet < 0 ? 'text-green-500' : ''
              )}>
                {data.bigNet > 0 ? '+' : ''}{formatMoney(data.bigNet)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">中户净额</div>
              <div className={cn(
                'text-xs font-bold',
                data.midNet > 0 ? 'text-red-500' : data.midNet < 0 ? 'text-green-500' : ''
              )}>
                {data.midNet > 0 ? '+' : ''}{formatMoney(data.midNet)}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-muted-foreground">散户净额</div>
              <div className={cn(
                'text-xs font-bold',
                data.smallNet > 0 ? 'text-red-500' : data.smallNet < 0 ? 'text-green-500' : ''
              )}>
                {data.smallNet > 0 ? '+' : ''}{formatMoney(data.smallNet)}
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}