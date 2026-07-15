'use client';

import { RefreshCw, TrendingUp, TrendingDown, DollarSign, Activity } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import type { StockPoolItem } from '@/types/stock';
import { formatAmountShort } from '@/lib/monitor-api';
import { cn } from '@/lib/utils';

interface StockPoolListProps {
  stocks: StockPoolItem[];
  selectedStock: StockPoolItem | null;
  onSelectStock: (stock: StockPoolItem) => void;
  onRefresh: () => void;
  refreshing: boolean;
  currentPrices?: Record<string, number>;
  currentChanges?: Record<string, number>;
}

export function StockPoolList({
  stocks,
  selectedStock,
  onSelectStock,
  onRefresh,
  refreshing,
  currentPrices,
  currentChanges,
}: StockPoolListProps) {
  return (
    <Card className="overflow-hidden h-full flex flex-col">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-blue-500" />
          人气股池
          <Badge variant="outline" className="text-xs font-normal">
            {stocks.length} 只
          </Badge>
        </CardTitle>
        <Button
          variant="ghost"
          size="icon"
          onClick={onRefresh}
          disabled={refreshing}
          className="h-8 w-8"
          title="刷新股票池"
        >
          <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
        </Button>
      </CardHeader>
      <CardContent className="pt-0 flex-1 overflow-hidden flex flex-col p-0">
        {/* 列表标题 */}
        <div className="px-3 py-2 border-b border-border grid grid-cols-12 text-[10px] text-muted-foreground font-medium gap-2">
          <div className="col-span-4">股票</div>
          <div className="col-span-3 text-right">现价</div>
          <div className="col-span-2 text-right">振幅</div>
          <div className="col-span-3 text-right">5日均额</div>
        </div>

        <ScrollArea className="flex-1">
          <div className="p-1 space-y-0.5">
            {stocks.map(stock => {
              const isUp = (currentChanges?.[stock.fullCode] ?? stock.changePercent) >= 0;
              const price = currentPrices?.[stock.fullCode] ?? stock.price;
              const change = currentChanges?.[stock.fullCode] ?? stock.changePercent;
              const isSelected = selectedStock?.fullCode === stock.fullCode;

              return (
                <button
                  key={stock.fullCode}
                  onClick={() => onSelectStock(stock)}
                  className={cn(
                    'w-full p-2 rounded-lg text-left transition-all grid grid-cols-12 gap-2 items-center',
                    'hover:bg-muted/50',
                    isSelected && 'bg-primary/10 ring-1 ring-primary/30'
                  )}
                >
                  {/* 股票信息 */}
                  <div className="col-span-4 min-w-0">
                    <div className="text-sm font-medium truncate">{stock.name}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{stock.code}</div>
                    <div className="flex flex-wrap gap-0.5 mt-0.5">
                      {stock.themes.slice(0, 2).map(tag => (
                        <span
                          key={tag.id}
                          className="text-[9px] px-1 py-0.5 rounded bg-blue-500/10 text-blue-500"
                        >
                          {tag.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* 现价 */}
                  <div className={cn('col-span-3 text-right tabular-nums', isUp ? 'text-red-500' : 'text-green-500')}>
                    <div className="text-sm font-semibold">{price.toFixed(2)}</div>
                    <div className={cn('text-[10px] flex items-center justify-end gap-0.5', isUp ? 'text-red-500' : 'text-green-500')}>
                      {isUp ? <TrendingUp className="w-2.5 h-2.5" /> : <TrendingDown className="w-2.5 h-2.5" />}
                      {isUp ? '+' : ''}{change.toFixed(2)}%
                    </div>
                  </div>

                  {/* 振幅 */}
                  <div className="col-span-2 text-right">
                    <div className="text-xs tabular-nums text-amber-500 flex items-center justify-end gap-0.5">
                      <Activity className="w-3 h-3" />
                      {stock.avgAmplitude5d.toFixed(1)}%
                    </div>
                  </div>

                  {/* 5日均额 */}
                  <div className="col-span-3 text-right">
                    <div className="text-xs tabular-nums text-muted-foreground">
                      {formatAmountShort(stock.avgAmount5d)}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
