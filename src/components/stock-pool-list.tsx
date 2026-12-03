'use client';

import { useState } from 'react';
import { Activity, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { formatAmountShort } from '@/lib/monitor-api';
import { cn } from '@/lib/utils';
import type { SearchResult, StockPoolItem } from '@/types/stock';

interface Props {
  stocks: StockPoolItem[]; selectedStock: StockPoolItem | null;
  onSelectStock: (stock: StockPoolItem) => void; onRefresh: () => void; refreshing: boolean;
  currentPrices?: Record<string, number>; currentChanges?: Record<string, number>;
  onAddStock?: (stock: SearchResult) => void | Promise<void>;
  onRemoveStock?: (fullCode: string) => void | Promise<void>; onClearAll?: () => void;
}

export function StockPoolList({ stocks, selectedStock, onSelectStock, onRefresh, refreshing, currentPrices, currentChanges, onAddStock, onRemoveStock, onClearAll }: Props) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');

  const search = async (value: string) => {
    setQuery(value); setError('');
    if (!value.trim()) { setResults([]); return; }
    setSearching(true);
    try {
      const response = await fetch(`/api/stock/search?q=${encodeURIComponent(value)}`);
      const json = await response.json() as { success: boolean; data?: SearchResult[]; error?: string };
      if (!response.ok || !json.success) throw new Error(json.error || '搜索失败');
      setResults(json.data || []);
    } catch (reason) { setResults([]); setError(reason instanceof Error ? reason.message : '搜索失败'); }
    finally { setSearching(false); }
  };

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-2 flex flex-row items-center justify-between">
        <CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4 text-blue-500" />监控股票池 <Badge variant="outline">{stocks.length}</Badge></CardTitle>
        <div className="flex gap-1">
          {onClearAll && stocks.length > 0 ? <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onClearAll} title="清空股票池"><Trash2 className="h-4 w-4" /></Button> : null}
          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={onRefresh} disabled={refreshing} title="手动获取真实行情"><RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} /></Button>
        </div>
      </CardHeader>
      <div className="px-3 pb-2 relative">
        <Search className="absolute left-5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
        <Input value={query} onChange={(event) => void search(event.target.value)} placeholder="搜索主板股票或 51/15/58 ETF" className="h-8 pl-7 text-xs" />
        {searching && <span className="absolute right-5 top-2 text-[10px] text-muted-foreground">搜索中</span>}
        {results.length > 0 && <div className="absolute z-50 top-full left-3 right-3 mt-1 max-h-52 overflow-auto rounded-md border bg-popover shadow-lg">{results.map((stock) => <button key={stock.fullCode} className="w-full flex items-center justify-between p-2 text-xs hover:bg-accent" onClick={() => { void Promise.resolve(onAddStock?.(stock)).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : '添加失败')); setQuery(''); setResults([]); }}><span>{stock.name}<span className="ml-2 text-muted-foreground">{stock.code}</span></span><Plus className="h-3.5 w-3.5" /></button>)}</div>}
        {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
      </div>
      <CardContent className="p-0 flex-1 min-h-0">
        <ScrollArea className="h-full">
          {stocks.length === 0 ? <div className="p-8 text-center text-xs text-muted-foreground">股票池为空，请搜索添加</div> : <div className="p-1 space-y-0.5">{stocks.map((stock) => {
            const price = currentPrices?.[stock.fullCode] ?? stock.price;
            const change = currentChanges?.[stock.fullCode] ?? stock.changePercent;
            return <div key={stock.fullCode} className={cn('group relative grid grid-cols-12 items-center gap-1 rounded-md p-2 hover:bg-accent/50', selectedStock?.fullCode === stock.fullCode && 'bg-blue-500/10 ring-1 ring-blue-500/30')}>
              <button className="absolute inset-0" onClick={() => onSelectStock(stock)} aria-label={`查看${stock.name}`} />
              <div className="col-span-5 min-w-0"><div className="truncate text-sm font-medium">{stock.name}</div><div className="text-[10px] text-muted-foreground">{stock.fullCode}</div></div>
              <div className="col-span-3 text-right"><div className={cn('text-sm font-semibold tabular-nums', change >= 0 ? 'text-red-500' : 'text-green-500')}>{price > 0 ? price.toFixed(2) : '--'}</div><div className={cn('text-[10px] tabular-nums', change >= 0 ? 'text-red-500' : 'text-green-500')}>{price > 0 ? `${change >= 0 ? '+' : ''}${change.toFixed(2)}%` : '待开盘更新'}</div></div>
              <div className="col-span-4 text-right text-[11px]"><div>VWAP {stock.vwap > 0 ? stock.vwap.toFixed(2) : '--'}</div><div className="text-muted-foreground">成交额 {stock.todayAmount > 0 ? formatAmountShort(stock.todayAmount) : '--'}</div></div>
              {onRemoveStock && <button className="absolute right-1 top-1 z-10 hidden group-hover:block rounded bg-background p-0.5 text-muted-foreground hover:text-destructive" onClick={(event) => { event.stopPropagation(); void Promise.resolve(onRemoveStock(stock.fullCode)).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : '删除失败')); }}><X className="h-3 w-3" /></button>}
            </div>;
          })}</div>}
        </ScrollArea>
      </CardContent>
    </Card>
  );
}
