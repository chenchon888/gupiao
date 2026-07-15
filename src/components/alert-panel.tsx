'use client';

import { Bell, AlertTriangle, TrendingUp, TrendingDown, ArrowDownToLine, ArrowUpFromLine } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { AlertItem, AlertType } from '@/types/stock';
import { cn } from '@/lib/utils';

interface AlertPanelProps {
  alerts: AlertItem[];
  totalAlerts: number;
}

const alertConfig: Record<AlertType, { icon: React.ReactNode; color: string; bgColor: string; borderColor: string }> = {
  low_buy: {
    icon: <ArrowDownToLine className="w-3.5 h-3.5" />,
    color: 'text-yellow-500',
    bgColor: 'bg-yellow-500/10',
    borderColor: 'border-yellow-500/30',
  },
  oversold: {
    icon: <TrendingDown className="w-3.5 h-3.5" />,
    color: 'text-red-500',
    bgColor: 'bg-red-500/10',
    borderColor: 'border-red-500/30',
  },
  high_sell: {
    icon: <ArrowUpFromLine className="w-3.5 h-3.5" />,
    color: 'text-green-500',
    bgColor: 'bg-green-500/10',
    borderColor: 'border-green-500/30',
  },
  overbought: {
    icon: <TrendingUp className="w-3.5 h-3.5" />,
    color: 'text-purple-500',
    bgColor: 'bg-purple-500/10',
    borderColor: 'border-purple-500/30',
  },
};

export function AlertPanel({ alerts, totalAlerts }: AlertPanelProps) {
  return (
    <Card className="overflow-hidden h-full flex flex-col">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Bell className="w-4 h-4 text-orange-500" />
          实时预警
          {totalAlerts > 0 && (
            <Badge className="bg-red-500 hover:bg-red-600 text-white text-xs">
              {totalAlerts}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 flex-1 overflow-hidden flex flex-col p-0">
        {alerts.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-sm text-muted-foreground py-8">
            <AlertTriangle className="w-8 h-8 mb-2 opacity-30" />
            <p>暂无预警</p>
            <p className="text-xs mt-1">监控中，触发条件自动提醒</p>
          </div>
        ) : (
          <ScrollArea className="flex-1">
            <div className="p-2 space-y-2">
              {alerts.map(alert => {
                const config = alertConfig[alert.type];
                const isUp = alert.changePercent >= 0;

                return (
                  <div
                    key={alert.id}
                    className={cn(
                      'p-2.5 rounded-lg border transition-all',
                      config.bgColor,
                      config.borderColor
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className={cn('p-1 rounded', config.bgColor, config.color)}>
                          {config.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{alert.name}</div>
                          <div className="text-[10px] text-muted-foreground">{alert.code}</div>
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={cn('text-xs shrink-0 border-transparent', config.bgColor, config.color)}
                      >
                        {alert.typeLabel}
                      </Badge>
                    </div>

                    <div className="mt-2 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-muted-foreground">现价 </span>
                        <span className={cn('font-semibold tabular-nums', isUp ? 'text-red-500' : 'text-green-500')}>
                          {alert.price.toFixed(2)}
                        </span>
                        <span className={cn('ml-1 text-[10px]', isUp ? 'text-red-500' : 'text-green-500')}>
                          {isUp ? '+' : ''}{alert.changePercent.toFixed(2)}%
                        </span>
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {alert.timestampStr}
                      </div>
                    </div>

                    <div className="mt-1.5 text-[10px] text-muted-foreground">
                      目标区间: <span className={cn('font-medium', config.color)}>{alert.targetRange}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
