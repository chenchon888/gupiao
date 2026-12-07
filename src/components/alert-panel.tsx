'use client';

import { Activity, ArrowDownToLine, ArrowUpFromLine, Bell } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import type { AlertItem, AlertType } from '@/types/stock';

const config: Record<AlertType, { icon: typeof Activity; className: string }> = {
  volume_surge: { icon: Activity, className: 'text-red-500 bg-red-500/10 border-red-500/30' },
  vwap_low: { icon: ArrowDownToLine, className: 'text-amber-500 bg-amber-500/10 border-amber-500/30' },
  vwap_high: { icon: ArrowUpFromLine, className: 'text-violet-500 bg-violet-500/10 border-violet-500/30' },
  wave_support: { icon: ArrowDownToLine, className: 'text-blue-500 bg-blue-500/10 border-blue-500/30' },
  wave_trailing: { icon: ArrowUpFromLine, className: 'text-amber-500 bg-amber-500/10 border-amber-500/30' },
  wave_breakdown: { icon: ArrowDownToLine, className: 'text-green-500 bg-green-500/10 border-green-500/30' },
  wave_churn: { icon: Activity, className: 'text-orange-500 bg-orange-500/10 border-orange-500/30' },
  t_failure: { icon: ArrowDownToLine, className: 'text-destructive bg-destructive/10 border-destructive/30' },
};

export function AlertPanel({ alerts, totalAlerts }: { alerts: AlertItem[]; totalAlerts: number }) {
  return <Card className="h-full flex flex-col overflow-hidden">
    <CardHeader className="py-3 px-4 flex flex-row items-center justify-between"><CardTitle className="text-sm flex items-center gap-2"><Bell className="h-4 w-4 text-orange-500" />真实信号记录</CardTitle><Badge variant="secondary">{totalAlerts}</Badge></CardHeader>
    <CardContent className="p-0 flex-1 min-h-0 border-t border-border/50">
      {alerts.length === 0 ? <div className="h-full min-h-40 flex items-center justify-center text-center text-xs text-muted-foreground p-4">满足放量、VWAP 和偏离条件后显示信号<br />同股同类 15 分钟内不重复</div> : <ScrollArea className="h-full"><div className="p-2 space-y-2">{alerts.map((alert) => {
        const Icon = config[alert.type].icon;
        return <div key={alert.id} className={cn('rounded-md border p-3', config[alert.type].className)}>
          <div className="flex items-start justify-between gap-2"><div className="flex items-center gap-2"><Icon className="h-4 w-4" /><div><div className="text-sm font-medium text-foreground">{alert.name} <span className="text-[10px] font-normal text-muted-foreground">{alert.fullCode}</span></div><div className="text-xs mt-0.5">{alert.typeLabel}</div></div></div><span className="text-[10px] text-muted-foreground">{alert.timestampStr}</span></div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 mt-2 text-[11px] tabular-nums"><span>现价 <b className="text-foreground">{alert.price.toFixed(2)}</b>（{alert.changePercent >= 0 ? '+' : ''}{alert.changePercent.toFixed(2)}%）</span><span>VWAP <b className="text-foreground">{alert.vwap.toFixed(2)}</b>（{alert.aboveVwap ? '上方' : '下方'}）</span><span>放量 {alert.volumeMultiple.toFixed(2)} 倍</span><span>偏离 {alert.deviation >= 0 ? '+' : ''}{alert.deviation.toFixed(2)}%</span></div>
          <p className="mt-2 text-[11px] text-muted-foreground">{alert.targetRange}</p>
        </div>;
      })}</div></ScrollArea>}
    </CardContent>
  </Card>;
}
