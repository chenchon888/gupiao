'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { StockHeader } from '@/components/stock-header';
import { StockQuoteCard } from '@/components/stock-quote-card';
import { FundamentalsPanel } from '@/components/fundamentals-panel';
import { MarketOverviewPanel } from '@/components/market-overview-panel';
import { WatchlistSidebar } from '@/components/watchlist-sidebar';
import AppLayout from '@/components/app-layout';
import type { SearchResult, StockQuote, KLineData, KLinePeriod, Fundamentals } from '@/types/stock';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';

// 图表依赖较重，按需加载以缩短首屏编译与初始包体积
const KLineChart = dynamic(
  () => import('@/components/kline-chart').then((mod) => mod.KLineChart),
  {
    ssr: false,
    loading: () => <div className="h-[420px] animate-pulse rounded-lg bg-muted/40" />,
  }
);
const TechnicalIndicators = dynamic(
  () => import('@/components/technical-indicators').then((mod) => mod.TechnicalIndicators),
  {
    ssr: false,
    loading: () => <div className="h-[360px] animate-pulse rounded-lg bg-muted/40" />,
  }
);
const MoneyFlowPanel = dynamic(
  () => import('@/components/money-flow-panel').then((mod) => mod.MoneyFlowPanel),
  {
    ssr: false,
    loading: () => <div className="h-[260px] animate-pulse rounded-lg bg-muted/40" />,
  }
);

// 默认初始股票
const DEFAULT_STOCK: SearchResult = {
  code: '600519',
  name: '贵州茅台',
  market: 'SH',
  fullCode: 'SH600519',
};

function StockApp() {
  const [currentStock, setCurrentStock] = useState<SearchResult | null>(null);
  const [quote, setQuote] = useState<StockQuote | null>(null);
  const [klineData, setKlineData] = useState<KLineData[]>([]);
  const [klinePeriod, setKlinePeriod] = useState<KLinePeriod>('day');
  const [fundamentals, setFundamentals] = useState<Fundamentals | null>(null);
  const [loading, setLoading] = useState(false);

  // 默认选中贵州茅台
  useEffect(() => {
    if (!currentStock) {
      setCurrentStock(DEFAULT_STOCK);
    }
  }, [currentStock]);

  // 加载股票数据 - 通过 API 路由获取真实数据
  useEffect(() => {
    if (!currentStock) return;
    const fullCode = currentStock.fullCode;

    let cancelled = false;

    async function fetchData() {
      if (!cancelled) setLoading(true);
      const stock = currentStock!; // 此时 currentStock 已非 null（前面已 return）

      // 并行加载行情和K线
      const [quoteRes, klineRes] = await Promise.all([
        fetch(`/api/stock/quote?code=${encodeURIComponent(fullCode)}`),
        fetch(`/api/stock/kline?code=${encodeURIComponent(fullCode)}&period=${klinePeriod}`),
      ]);

      if (cancelled) return;

      // 解析行情
      const quoteJson = await quoteRes.json();
      if (quoteJson.success && quoteJson.data) {
        const rq = quoteJson.data;
        // 优先使用搜索得到的名称（如"京东方A"），腾讯API返回的名称可能含全角字符
        const name = stock.name || rq.name || fullCode;
        console.log('[StockApp] 设置行情:', { stockName: stock.name, apiName: rq.name, finalName: name });
        setQuote({
          code: rq.code || stock.code,
          name: name,
          price: rq.price,
          change: rq.change,
          changePercent: rq.changePercent,
          open: rq.open,
          high: rq.high,
          low: rq.low,
          preClose: rq.preClose,
          volume: rq.volume,
          amount: rq.amount,
          turnoverRate: rq.turnoverRate,
          pe: rq.pe,
          pb: rq.pb,
          marketCap: rq.marketCap,
          updateTime: rq.updateTime,
          market: stock.market || rq.market,
        });
      } else {
        setQuote(null);
      }

      // 解析K线
      const klineJson = await klineRes.json();
      if (klineJson.success && klineJson.data) {
        setKlineData(klineJson.data);
      } else {
        setKlineData([]);
      }

      // 基本面（真实公司资料与行情估值）
      try {
        const fundRes = await fetch(`/api/stock/fundamentals?code=${encodeURIComponent(fullCode)}&name=${encodeURIComponent(stock.name)}`);
        const fundJson = await fundRes.json();
        if (fundJson.success && fundJson.data) {
          setFundamentals(fundJson.data);
        }
      } catch {
        // 基本面数据不可用时不阻塞
      }

      if (!cancelled) setLoading(false);
    }

    fetchData();
    return () => { cancelled = true; };
  }, [currentStock, klinePeriod]);

  const handleSelectStock = useCallback((stock: SearchResult) => {
    setCurrentStock(stock);
  }, []);

  const handlePeriodChange = useCallback((period: KLinePeriod) => {
    setKlinePeriod(period);
  }, []);

  return (
    <div className="min-h-screen">
      <StockHeader onSelectStock={handleSelectStock} currentStock={currentStock} />

      <div className="container mx-auto px-4 py-6">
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
            {/* 行情卡片 */}
            {quote && currentStock && (
              <StockQuoteCard quote={quote} fullCode={currentStock.fullCode} stockName={currentStock.name} />
            )}

            {/* K线图 */}
            {currentStock && (
              <KLineChart
                data={klineData}
                period={klinePeriod}
                onPeriodChange={handlePeriodChange}
                loading={loading}
              />
            )}

            {/* 技术指标和基本面 Tab */}
            {currentStock && (
              <Tabs defaultValue="technical">
                <TabsList className="mb-4">
                  <TabsTrigger value="technical" className="text-sm">技术分析</TabsTrigger>
                  <TabsTrigger value="fundamentals" className="text-sm">基本面</TabsTrigger>
                </TabsList>
                <TabsContent value="technical" className="mt-0 space-y-4">
                  <TechnicalIndicators data={klineData} loading={loading} />
                  {currentStock && <MoneyFlowPanel stockCode={currentStock.fullCode} />}
                </TabsContent>
                <TabsContent value="fundamentals" className="mt-0">
                  {fundamentals && (
                    <FundamentalsPanel data={fundamentals} loading={loading} />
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
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <AppLayout>
      <StockApp />
    </AppLayout>
  );
}