'use client';

import { useState, useEffect } from 'react';
import { StockHeader } from '@/components/stock-header';
import { StockQuoteCard } from '@/components/stock-quote-card';
import { KLineChart } from '@/components/kline-chart';
import { TechnicalIndicators } from '@/components/technical-indicators';
import { FundamentalsPanel } from '@/components/fundamentals-panel';
import { MarketOverviewPanel } from '@/components/market-overview-panel';
import { WatchlistSidebar } from '@/components/watchlist-sidebar';
import { ThemeProvider } from '@/hooks/use-theme';
import type { SearchResult, StockQuote, KLineData, KLinePeriod, Fundamentals } from '@/types/stock';
import { getStockQuote, getKLine, getFundamentals, HOT_STOCKS } from '@/lib/stock-api';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

function StockApp() {
  const [currentStock, setCurrentStock] = useState<SearchResult | null>(null);
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [klineData, setKlineData] = useState<KLineData[]>([]);
  const [klinePeriod, setKlinePeriod] = useState<KLinePeriod>('day');
  const [fundamentals, setFundamentals] = useState<Fundamentals | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [loadingKline, setLoadingKline] = useState(false);
  const [loadingFundamentals, setLoadingFundamentals] = useState(false);

  // 默认选中第一个股票
  useEffect(() => {
    if (!currentStock && HOT_STOCKS.length > 0) {
      setCurrentStock(HOT_STOCKS[0]);
    }
  }, [currentStock]);

  // 加载股票数据
  useEffect(() => {
    if (!currentStock) return;
    const fullCode = currentStock.fullCode;

    let cancelled = false;

    async function fetchData() {
      // 加载行情
      setLoadingQuote(true);
      try {
        const q = await getStockQuote(fullCode);
        if (!cancelled) setQuote(q);
      } finally {
        if (!cancelled) setLoadingQuote(false);
      }

      // 加载K线
      setLoadingKline(true);
      try {
        const k = await getKLine(fullCode, klinePeriod);
        if (!cancelled) setKlineData(k);
      } finally {
        if (!cancelled) setLoadingKline(false);
      }

      // 加载基本面
      setLoadingFundamentals(true);
      try {
        const f = await getFundamentals(fullCode);
        if (!cancelled) setFundamentals(f);
      } finally {
        if (!cancelled) setLoadingFundamentals(false);
      }
    }

    fetchData();
    return () => { cancelled = true; };
  }, [currentStock, klinePeriod]);

  const handleSelectStock = (stock: SearchResult) => {
    setCurrentStock(stock);
  };

  const handlePeriodChange = (period: KLinePeriod) => {
    setKlinePeriod(period);
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <StockHeader onSelectStock={handleSelectStock} currentStock={currentStock} />

      <main className="container mx-auto px-4 py-6">
        <div className="flex flex-col lg:flex-row gap-6">
          {/* 左侧：自选股侧边栏 */}
          <aside className="w-full lg:w-72 shrink-0 order-2 lg:order-1">
            <WatchlistSidebar
              onSelectStock={handleSelectStock}
              currentStock={currentStock}
            />
          </aside>

          {/* 中间：主内容区 */}
          <div className="flex-1 space-y-6 order-1 lg:order-2">
            {/* 市场概览（在没有选中股票时显示） */}
            {!currentStock && <MarketOverviewPanel />}

            {/* 行情卡片 */}
            {quote && currentStock && (
              <StockQuoteCard quote={quote} fullCode={currentStock.fullCode} />
            )}

            {/* K线图 */}
            {currentStock && (
              <KLineChart
                data={klineData}
                period={klinePeriod}
                onPeriodChange={handlePeriodChange}
                loading={loadingKline}
              />
            )}

            {/* 技术指标和基本面 Tab */}
            {currentStock && (
              <Tabs defaultValue="technical">
                <TabsList className="mb-4">
                  <TabsTrigger value="technical" className="text-sm">技术分析</TabsTrigger>
                  <TabsTrigger value="fundamentals" className="text-sm">基本面</TabsTrigger>
                </TabsList>
                <TabsContent value="technical" className="mt-0">
                  <TechnicalIndicators data={klineData} loading={loadingKline} />
                </TabsContent>
                <TabsContent value="fundamentals" className="mt-0">
                  {fundamentals && (
                    <FundamentalsPanel data={fundamentals} loading={loadingFundamentals} />
                  )}
                </TabsContent>
              </Tabs>
            )}
          </div>

          {/* 右侧：市场概览 */}
          <aside className="w-full lg:w-80 shrink-0 order-3 hidden xl:block">
            <MarketOverviewPanel />
          </aside>
        </div>
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <ThemeProvider>
      <StockApp />
    </ThemeProvider>
  );
}
