'use client';

import { useState } from 'react';
import { RefreshCw, TrendingUp, TrendingDown, DollarSign, Activity, X, Plus, Search as SearchIcon } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Input } from '@/components/ui/input';
import type { StockPoolItem, SearchResult } from '@/types/stock';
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
  onAddStock?: (stock: SearchResult) => void;
  onRemoveStock?: (fullCode: string) => void;
  onClearAll?: () => void;
}

export function StockPoolList({
  stocks,
  selectedStock,
  onSelectStock,
  onRefresh,
  refreshing,
  currentPrices,
  currentChanges,
  onAddStock,
  onRemoveStock,
  onClearAll,
}: StockPoolListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    try {
      const res = await fetch(`/api/stock/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      setSearchResults(data.data || []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleAddStock = (result: SearchResult) => {
    onAddStock?.(result);
    setSearchQuery('');
    setSearchResults([]);
  };

  return (
    <Card className="overflow-hidden h-full flex flex-col">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-blue-500" />
          股票池
          <Badge variant="outline" className="text-xs font-normal">
            {stocks.length} 只
          </Badge>
        </CardTitle>
        <div className="flex items-center gap-1">
          {onClearAll && stocks.length > 0 && (
            <Button
              variant="ghost"
              size="icon"
              onClick={onClearAll}
              className="h-8 w-8 text-destructive hover:text-destructive"
              title="清空全部"
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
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
        </div>
      </CardHeader>

      {/* 搜索添加股票 */}
      <div className="px-3 pb-2 relative">
        <div className="relative">
          <SearchIcon className="absolute left-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            placeholder="搜索添加股票..."
            value={searchQuery}
            onChange={e => handleSearch(e.target.value)}
            className="pl-7 h-8 text-xs"
          />
        </div>
        {searchResults.length > 0 && (
          <div className="absolute z-50 top-full left-3 right-3 mt-1 bg-popover border border-border rounded-lg shadow-lg max-h-40 overflow-y-auto">
            {searchResults.map(result => (
              <button
                key={result.fullCode}
                onClick={() => handleAddStock(result)}
                className="w-full p-2 text-left text-xs hover:bg-muted flex items-center justify-between gap-2"
              >
                <span className="font-medium">{result.name}</span>
                <span className="text-muted-foreground">{result.code}</span>
              </button>
            ))}
          </div>
        )}
      </div>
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
                <div
                  key={stock.fullCode}
                  className={cn(
                    'relative group rounded-lg transition-all grid grid-cols-12 gap-2 items-center p-2',
                    'hover:bg-muted/50',
                    isSelected && 'bg-primary/10 ring-1 ring-primary/30'
                  )}
                >
                  <button
                    onClick={() => onSelectStock(stock)}
                    className="absolute inset-0 z-0"
                  />
                  {/* 删除按钮 */}
                  {onRemoveStock && (
                    <button
                      onClick={(e) => { e.stopPropagation(); onRemoveStock(stock.fullCode); }}
                      className="absolute -top-1 -right-1 z-10 w-4 h-4 rounded-full bg-destructive/80 text-destructive-foreground flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      title="移除股票"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                  {/* 股票信息 */}
                  <div className="col-span-4 min-w-0 relative z-0">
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
                </div>
              );
            })}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
