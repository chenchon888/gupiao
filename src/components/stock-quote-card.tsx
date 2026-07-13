'use client';

import { Star, TrendingUp, TrendingDown, Activity, BarChart3 } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import type { StockQuote } from '@/types/stock';
import { formatNumber, formatVolume, formatAmount } from '@/lib/stock-indicators';
import { useWatchlist } from '@/hooks/use-watchlist';
import { Button } from '@/components/ui/button';

interface StockQuoteCardProps {
  quote: StockQuote;
  fullCode: string;
}

export function StockQuoteCard({ quote, fullCode }: StockQuoteCardProps) {
  const { addToWatchlist, removeFromWatchlist, isInWatchlist } = useWatchlist();
  const isUp = quote.change >= 0;
  const inWatchlist = isInWatchlist(fullCode);

  const handleToggleWatch = () => {
    if (inWatchlist) {
      removeFromWatchlist(fullCode);
    } else {
      addToWatchlist({
        code: quote.code,
        name: quote.name,
        market: quote.market,
        fullCode,
      });
    }
  };

  const marketLabels: Record<string, string> = {
    SH: '上海',
    SZ: '深圳',
    HK: '港股',
    US: '美股',
  };

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-6">
        {/* 头部 */}
        <div className="flex items-start justify-between mb-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-xl font-bold">{quote.name}</h2>
              <Badge variant="outline" className="text-xs">
                {marketLabels[quote.market] || quote.market}
              </Badge>
            </div>
            <div className="text-sm text-muted-foreground">{quote.code}</div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={handleToggleWatch}
            className={inWatchlist ? 'text-yellow-500' : 'text-muted-foreground'}
            title={inWatchlist ? '移除自选' : '添加自选'}
          >
            <Star className={`w-5 h-5 ${inWatchlist ? 'fill-current' : ''}`} />
          </Button>
        </div>

        {/* 价格 */}
        <div className="flex items-end gap-4 mb-6">
          <div className={`text-4xl font-bold tabular-nums ${isUp ? 'text-red-500' : 'text-green-500'}`}>
            {quote.price.toFixed(2)}
          </div>
          <div className={`flex items-center gap-1 ${isUp ? 'text-red-500' : 'text-green-500'}`}>
            {isUp ? <TrendingUp className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
            <span className="text-sm font-medium">
              {isUp ? '+' : ''}{quote.change.toFixed(2)} ({isUp ? '+' : ''}{quote.changePercent.toFixed(2)}%)
            </span>
          </div>
        </div>

        {/* 数据网格 */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <div className="text-muted-foreground mb-1 flex items-center gap-1">
              <BarChart3 className="w-3.5 h-3.5" /> 今开
            </div>
            <div className="font-medium tabular-nums">{quote.open.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1 flex items-center gap-1">
              <TrendingUp className="w-3.5 h-3.5" /> 最高
            </div>
            <div className="font-medium tabular-nums text-red-500">{quote.high.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1 flex items-center gap-1">
              <TrendingDown className="w-3.5 h-3.5" /> 最低
            </div>
            <div className="font-medium tabular-nums text-green-500">{quote.low.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1">昨收</div>
            <div className="font-medium tabular-nums">{quote.preClose.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1 flex items-center gap-1">
              <Activity className="w-3.5 h-3.5" /> 成交量
            </div>
            <div className="font-medium tabular-nums">{formatVolume(quote.volume)}</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1">成交额</div>
            <div className="font-medium tabular-nums">{formatAmount(quote.amount)}</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1">换手率</div>
            <div className="font-medium tabular-nums">{quote.turnoverRate?.toFixed(2)}%</div>
          </div>
          <div>
            <div className="text-muted-foreground mb-1">市值</div>
            <div className="font-medium tabular-nums">{formatNumber(quote.marketCap || 0)}</div>
          </div>
        </div>

        {/* 底部信息 */}
        <div className="mt-4 pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground">
          <span>市盈率(PE): {quote.pe?.toFixed(2)}</span>
          <span>市净率(PB): {quote.pb?.toFixed(2)}</span>
          <span>更新: {quote.updateTime}</span>
        </div>
      </CardContent>
    </Card>
  );
}
