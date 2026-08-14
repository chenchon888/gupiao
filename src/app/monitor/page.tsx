'use client';

import { Activity, Bell, Volume2, VolumeX, Play, Pause, RefreshCw, TrendingUp, ShieldCheck } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { StockPoolList } from '@/components/stock-pool-list';
import { AlertPanel } from '@/components/alert-panel';
import { IntradayChart } from '@/components/intraday-chart';
import { StockHeader } from '@/components/stock-header';
import { useMonitor } from '@/hooks/use-monitor';
import { cn } from '@/lib/utils';
import type { SearchResult } from '@/types/stock';
import { useRouter } from 'next/navigation';

export default function MonitorPage() {
  const router = useRouter();
  const {
    stockPool,
    selectedStock,
    currentPrices,
    currentChanges,
    alerts,
    totalAlertCount,
    intradayData,
    intradayPreClose,
    lowBuyZone,
    highSellZone,
    marketOpen,
    monitoring,
    refreshing,
    notificationEnabled,
    soundEnabled,
    setSelectedStock,
    refreshStockPool,
    toggleMonitoring,
    toggleNotification,
    toggleSound,
    addStock,
    removeStock,
  } = useMonitor();

  const handleSelectStock = (stock: SearchResult) => {
    // 点击搜索结果跳转到行情分析页
    router.push(`/?code=${stock.fullCode}`);
  };

  const handleAddStock = (stock: SearchResult) => {
    addStock(stock.code, stock.name, stock.market);
  };

  const handleRemoveStock = (fullCode: string) => {
    removeStock(fullCode);
  };

  const handleClearAll = async () => {
    try {
      await fetch('/api/monitor/stocks?fullCode=all', { method: 'DELETE' });
      refreshStockPool();
    } catch {}
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <StockHeader onSelectStock={handleSelectStock} />
      <div className="flex-1 flex flex-col gap-3 p-3 overflow-hidden">
      {/* 顶部状态栏 */}
      <Card className="shrink-0">
        <CardContent className="p-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            {/* 左侧：状态信息 */}
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-blue-500" />
                <span className="text-sm font-semibold">波段监控系统</span>
              </div>

              <div className="h-5 w-px bg-border" />

              {/* 市场状态 */}
              <div className="flex items-center gap-1.5">
                <span className={cn('w-2 h-2 rounded-full', marketOpen ? 'bg-green-500 animate-pulse' : 'bg-gray-500')} />
                <span className="text-xs text-muted-foreground">
                  {marketOpen ? '交易中' : '休市'}
                </span>
              </div>

              {/* 监控股票数 */}
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-500" />
                <span className="text-xs">
                  监控 <span className="font-semibold text-foreground">{stockPool.length}</span> 只
                </span>
              </div>

              {/* 今日预警数 */}
              <div className="flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-orange-500" />
                <span className="text-xs">
                  预警 <span className="font-semibold text-red-500">{totalAlertCount}</span> 次
                </span>
              </div>

              {/* 上涨/下跌数 */}
              <div className="flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-red-500" />
                <span className="text-xs">
                  <span className="text-red-500 font-medium">
                    {Object.values(currentChanges).filter(c => c >= 0).length}
                  </span>
                  <span className="text-muted-foreground mx-1">/</span>
                  <span className="text-green-500 font-medium">
                    {Object.values(currentChanges).filter(c => c < 0).length}
                  </span>
                </span>
              </div>
            </div>

            {/* 右侧：控制按钮 */}
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className={cn(
                  'gap-1 cursor-pointer select-none',
                  monitoring ? 'bg-green-500/10 text-green-500 border-green-500/30' : 'bg-gray-500/10 text-gray-500'
                )}
                onClick={toggleMonitoring}
              >
                {monitoring ? <Play className="w-3 h-3 fill-current" /> : <Pause className="w-3 h-3 fill-current" />}
                {monitoring ? '监控中' : '已暂停'}
              </Badge>

              <Button
                variant="ghost"
                size="icon"
                onClick={toggleSound}
                className="h-8 w-8"
                title={soundEnabled ? '关闭声音' : '开启声音'}
              >
                {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-muted-foreground" />}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={toggleNotification}
                className="h-8 w-8"
                title={notificationEnabled ? '关闭通知' : '开启通知'}
              >
                <Bell className={cn('w-4 h-4', notificationEnabled ? 'text-orange-500' : 'text-muted-foreground')} />
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={refreshStockPool}
                disabled={refreshing}
                className="h-8 w-8"
                title="刷新股票池"
              >
                <RefreshCw className={cn('w-4 h-4', refreshing && 'animate-spin')} />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 主体内容 */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
        {/* 左侧：股票池 */}
        <div className="w-full lg:w-80 xl:w-96 shrink-0 h-[300px] lg:h-full">
          <StockPoolList
            stocks={stockPool}
            selectedStock={selectedStock}
            onSelectStock={setSelectedStock}
            onRefresh={refreshStockPool}
            refreshing={refreshing}
            currentPrices={currentPrices}
            currentChanges={currentChanges}
            onAddStock={handleAddStock}
            onRemoveStock={(fullCode) => removeStock(fullCode)}
            onClearAll={handleClearAll}
          />
        </div>

        {/* 中间右侧区域 */}
        <div className="flex-1 min-w-0 flex flex-col gap-3">
          {/* 预警面板 + 股票详情 */}
          <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-3">
            {/* 股票信息卡片 */}
            {selectedStock && (
              <Card className="flex-1 min-w-0 shrink-0 md:w-auto md:max-w-[320px]">
                <CardContent className="p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-lg font-bold">{selectedStock.name}</div>
                      <div className="text-sm text-muted-foreground">{selectedStock.code}</div>
                    </div>
                    <Badge variant="outline" className="text-xs">
                      {selectedStock.market === 'SH' ? '沪市' : selectedStock.market === 'SZ' ? '深市' : selectedStock.market}
                    </Badge>
                  </div>

                  <div className="mt-4">
                    <div className={cn(
                      'text-3xl font-bold tabular-nums',
                      (currentChanges[selectedStock.fullCode] ?? selectedStock.changePercent) >= 0
                        ? 'text-red-500'
                        : 'text-green-500'
                    )}>
                      {(currentPrices[selectedStock.fullCode] ?? selectedStock.price).toFixed(2)}
                    </div>
                    <div className={cn(
                      'text-sm mt-1',
                      (currentChanges[selectedStock.fullCode] ?? selectedStock.changePercent) >= 0
                        ? 'text-red-500'
                        : 'text-green-500'
                    )}>
                      {(currentChanges[selectedStock.fullCode] ?? selectedStock.changePercent) >= 0 ? '+' : ''}
                      {(currentChanges[selectedStock.fullCode] ?? selectedStock.changePercent).toFixed(2)}%
                    </div>
                  </div>

                  {/* 波段区间 */}
                  <div className="mt-4 space-y-2">
                    <div className="text-xs text-muted-foreground mb-2">波段区间</div>
                    {/* 高抛区 */}
                    <div className="relative">
                      <div className="h-6 bg-green-500/10 rounded border border-green-500/30 flex items-center justify-between px-2">
                        <span className="text-[10px] text-green-500 font-medium">高抛区</span>
                        <span className="text-[11px] text-green-500 tabular-nums">
                          {selectedStock.highSellZone[0].toFixed(2)} - {selectedStock.highSellZone[1].toFixed(2)}
                        </span>
                      </div>
                    </div>
                    {/* 中间缓冲 */}
                    <div className="relative">
                      <div className="h-5 bg-gray-500/5 rounded border border-gray-500/20 flex items-center justify-center">
                        <span className="text-[9px] text-muted-foreground">震荡区</span>
                      </div>
                    </div>
                    {/* 低吸区 */}
                    <div className="relative">
                      <div className="h-6 bg-yellow-500/10 rounded border border-yellow-500/30 flex items-center justify-between px-2">
                        <span className="text-[10px] text-yellow-500 font-medium">低吸区</span>
                        <span className="text-[11px] text-yellow-500 tabular-nums">
                          {selectedStock.lowBuyZone[0].toFixed(2)} - {selectedStock.lowBuyZone[1].toFixed(2)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 关键数据 */}
                  <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
                    <div className="bg-muted/30 rounded p-2">
                      <div className="text-muted-foreground text-[10px]">5日平均振幅</div>
                      <div className="font-medium text-amber-500 tabular-nums">{selectedStock.avgAmplitude5d.toFixed(2)}%</div>
                    </div>
                    <div className="bg-muted/30 rounded p-2">
                      <div className="text-muted-foreground text-[10px]">5日均成交额</div>
                      <div className="font-medium tabular-nums">{(selectedStock.avgAmount5d / 1e8).toFixed(2)}亿</div>
                    </div>
                    <div className="bg-muted/30 rounded p-2">
                      <div className="text-muted-foreground text-[10px]">52周最高</div>
                      <div className="font-medium text-red-500 tabular-nums">{selectedStock.high52w.toFixed(2)}</div>
                    </div>
                    <div className="bg-muted/30 rounded p-2">
                      <div className="text-muted-foreground text-[10px]">52周最低</div>
                      <div className="font-medium text-green-500 tabular-nums">{selectedStock.low52w.toFixed(2)}</div>
                    </div>
                  </div>

                  {/* 题材标签 */}
                  <div className="mt-4">
                    <div className="text-xs text-muted-foreground mb-2">题材概念</div>
                    <div className="flex flex-wrap gap-1">
                      {selectedStock.themes.map(tag => (
                        <Badge key={tag.id} variant="secondary" className="text-[10px] font-normal">
                          {tag.name}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* 预警面板 */}
            <div className="flex-1 min-h-[200px] md:min-h-0">
              <AlertPanel alerts={alerts} totalAlerts={totalAlertCount} />
            </div>
          </div>

          {/* 底部：分时图 */}
          <Card className="h-[280px] lg:h-[320px] shrink-0">
            <CardContent className="p-0 h-full">
              {selectedStock && intradayData.length > 0 && (
                <IntradayChart
                  data={intradayData}
                  preClose={intradayPreClose}
                  lowBuyZone={lowBuyZone}
                  highSellZone={highSellZone}
                  stockName={selectedStock.name}
                  currentPrice={currentPrices[selectedStock.fullCode]}
                />
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
    </div>
  );
}
