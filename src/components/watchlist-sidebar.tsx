'use client';

import { useState, useEffect } from 'react';
import { Star, Trash2, TrendingUp, TrendingDown } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useWatchlist } from '@/hooks/use-watchlist';
import { HOT_STOCKS } from '@/lib/stock-api';
import type { SearchResult } from '@/types/stock';

interface WatchlistSidebarProps {
  onSelectStock: (stock: SearchResult) => void;
  currentStock: SearchResult | null;
}

interface QuoteMap {
  [key: string]: {
    price: number;
    changePercent: number;
    change: number;
  };
}

export function WatchlistSidebar({ onSelectStock, currentStock }: WatchlistSidebarProps) {
  const { watchlist, removeFromWatchlist } = useWatchlist();
  const [quotes, setQuotes] = useState<QuoteMap>({});
  const [loading, setLoading] = useState(false);

  // 加载自选股行情
  useEffect(() => {
    if (watchlist.length === 0) {
      setQuotes({});
      return;
    }

    let cancelled = false;
    async function fetchQuotes() {
      setLoading(true);
      try {
        const codes = watchlist.map(item => item.fullCode).join(',');
        const res = await fetch(`/api/stock/quotes?codes=${encodeURIComponent(codes)}`);
        const json = await res.json();
        if (cancelled) return;
        if (json.success) {
          const map: QuoteMap = {};
          Object.values(json.data).forEach((q: any) => {
            const fullCode = q.fullCode || q.code;
            const market = q.market || '';
            const full = (market === 'SH' || market === 'SZ' ? market : '') + q.code;
            map[fullCode || full] = { price: q.price, changePercent: q.changePercent, change: q.change };
          });
          setQuotes(map);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchQuotes();
    return () => { cancelled = true; };
  }, [watchlist]);

  const marketLabels: Record<string, string> = {
    SH: '沪',
    SZ: '深',
    HK: '港',
    US: '美',
  };

  return (
    <Card className="overflow-hidden h-full flex flex-col">
      <CardHeader className="pb-3 flex flex-row items-center justify-between">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Star className="w-4 h-4 text-yellow-500" /> 自选股
        </CardTitle>
        <div className="flex items-center gap-2">
          {watchlist.length > 0 && (
            <button
              className="text-xs text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
              title="排序"
            >
              <TrendingUp className="w-3 h-3" />
              涨跌
            </button>
          )}
          <span className="text-xs text-muted-foreground">{watchlist.length} 只</span>
        </div>
      </CardHeader>
      <CardContent className="pt-0 flex-1 overflow-hidden flex flex-col">
        {watchlist.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-sm text-muted-foreground py-8">
            <Star className="w-8 h-8 mb-2 opacity-30" />
            <p>暂无自选股</p>
            <p className="text-xs mt-1">搜索股票后点击星标添加</p>
          </div>
        ) : (
          <ScrollArea className="flex-1 -mx-2 px-2">
            <div className="space-y-1">
              {watchlist.map(item => {
                const quote = quotes[item.fullCode];
                const isUp = quote ? quote.changePercent >= 0 : false;
                const isActive = currentStock?.fullCode === item.fullCode;

                return (
                  <div
                    key={item.fullCode}
                    className={`group flex items-center justify-between p-2.5 rounded-lg cursor-pointer transition-colors ${
                      isActive ? 'bg-primary/10' : 'hover:bg-muted/50'
                    }`}
                    onClick={() => onSelectStock(item)}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-5 h-5 rounded bg-primary/10 flex items-center justify-center text-[10px] font-medium text-primary shrink-0">
                        {marketLabels[item.market] || item.market}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-sm truncate">{item.name}</div>
                        <div className="text-xs text-muted-foreground truncate">{item.code}</div>
                      </div>
                    </div>
                    {quote ? (
                      <div className="text-right shrink-0 ml-2">
                        <div className={`text-sm font-semibold tabular-nums ${isUp ? 'text-red-500' : 'text-green-500'}`}>
                          {quote.price.toFixed(2)}
                        </div>
                        <div className={`text-xs flex items-center justify-end gap-0.5 ${isUp ? 'text-red-500' : 'text-green-500'}`}>
                          {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {isUp ? '+' : ''}{quote.changePercent.toFixed(2)}%
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">--</div>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFromWatchlist(item.fullCode);
                      }}
                      className="opacity-0 group-hover:opacity-100 ml-1 p-1 text-muted-foreground hover:text-destructive transition-opacity shrink-0"
                      title="移除"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}

        {/* 热门股票快速添加 */}
        {watchlist.length < 3 && (
          <div className="mt-4 pt-4 border-t border-border">
            <p className="text-xs text-muted-foreground mb-2">热门推荐</p>
            <div className="space-y-1">
              {HOT_STOCKS.slice(0, 5).filter(s => !watchlist.some(w => w.fullCode === s.fullCode)).slice(0, 3).map(stock => (
                <Button
                  key={stock.fullCode}
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start text-xs h-8"
                  onClick={() => onSelectStock(stock)}
                >
                  <span className="w-5 h-5 rounded bg-primary/10 flex items-center justify-center text-[10px] font-medium text-primary mr-2">
                    {marketLabels[stock.market] || stock.market}
                  </span>
                  {stock.name}
                </Button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
