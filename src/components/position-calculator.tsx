'use client';

import { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export function PositionCalculator() {
  const [capital, setCapital] = useState('100000');
  const [price, setPrice] = useState('10');
  const [stopPercent, setStopPercent] = useState('5');
  const [pioneerPercent, setPioneerPercent] = useState('50');
  const result = useMemo(() => {
    const funds = Math.max(0, Number(capital) || 0);
    const target = Math.max(0, Number(price) || 0);
    const stop = Math.min(50, Math.max(0.1, Number(stopPercent) || 5));
    const ratio = Math.min(100, Math.max(1, Number(pioneerPercent) || 50));
    const totalShares = target > 0 ? Math.floor(funds / target / 100) * 100 : 0;
    const pioneerShares = Math.floor(totalShares * ratio / 100 / 100) * 100;
    return {
      pioneerLots: pioneerShares / 100,
      reserveLots: (totalShares - pioneerShares) / 100,
      pioneerAmount: pioneerShares * target,
      maxLoss: totalShares * target * stop / 100,
      totalShares,
    };
  }, [capital, price, stopPercent, pioneerPercent]);
  return (
    <Card className="border-border/60 shadow-none">
      <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-sm"><Calculator className="h-4 w-4 text-primary" />分批开仓手数计算器</CardTitle><p className="text-xs text-muted-foreground">按 A 股 100 股/手向下取整，不含佣金、印花税和过户费；仅用于模拟盘资金规划。</p></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5"><Label>可用资金（元）</Label><Input type="number" min="0" value={capital} onChange={(event) => setCapital(event.target.value)} /></div>
          <div className="space-y-1.5"><Label>目标股价（元）</Label><Input type="number" min="0" step="0.01" value={price} onChange={(event) => setPrice(event.target.value)} /></div>
          <div className="space-y-1.5"><Label>止损比例（%）</Label><Input type="number" min="0.1" max="50" step="0.1" value={stopPercent} onChange={(event) => setStopPercent(event.target.value)} /></div>
          <div className="space-y-1.5"><Label>先锋仓占比（%）</Label><Input type="number" min="1" max="100" value={pioneerPercent} onChange={(event) => setPioneerPercent(event.target.value)} /></div>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded border border-primary/30 bg-primary/5 p-3"><p className="text-xs text-muted-foreground">先锋仓</p><p className="mt-1 text-xl font-semibold tabular-nums text-primary">{result.pioneerLots} 手</p><p className="text-xs text-muted-foreground">约 ¥{result.pioneerAmount.toFixed(2)}</p></div>
          <div className="rounded border border-border/60 p-3"><p className="text-xs text-muted-foreground">预留加仓</p><p className="mt-1 text-xl font-semibold tabular-nums">{result.reserveLots} 手</p><p className="text-xs text-muted-foreground">总可买 {result.totalShares} 股</p></div>
          <div className="rounded border border-red-500/30 bg-red-500/5 p-3"><p className="text-xs text-muted-foreground">最大预计止损</p><p className="mt-1 text-xl font-semibold tabular-nums text-red-500">¥{result.maxLoss.toFixed(2)}</p><p className="text-xs text-muted-foreground">按全部计划仓位计算</p></div>
          <div className="rounded border border-border/60 p-3"><p className="text-xs text-muted-foreground">参考止损价</p><p className="mt-1 text-xl font-semibold tabular-nums">¥{(Math.max(0, Number(price) || 0) * (1 - Math.min(50, Math.max(0.1, Number(stopPercent) || 5)) / 100)).toFixed(3)}</p><p className="text-xs text-muted-foreground">未计交易费用</p></div>
        </div>
      </CardContent>
    </Card>
  );
}
