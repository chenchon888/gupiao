"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  TrendingUp, TrendingDown, RefreshCw, Search, Globe,
  DollarSign, LineChart, Newspaper, AlertCircle, Activity,
  BarChart3, Building2, Cpu, FlaskConical, Zap, Shield,
  Banknote, Coins, Factory, ChevronRight, ExternalLink,
  Clock, Info
} from "lucide-react";

interface IndexData {
  name: string;
  symbol: string;
  price: number;
  change: number;
  changePercent: number;
  trend: "up" | "down" | "flat";
}

interface SectorData {
  name: string;
  changePercent: number;
  trend: "up" | "down";
}

interface NewsItem {
  title: string;
  snippet: string;
  url: string;
  source: string;
  category: string;
}

interface HotStock {
  symbol: string;
  name: string;
  price: number;
  changePercent: number;
  trend: "up" | "down";
}

interface UsMarketData {
  date: string;
  updateTime: string;
  indices: IndexData[];
  sectors: SectorData[];
  news: NewsItem[];
  summary: string;
  hotStocks: HotStock[];
}

// 行业图标映射
const sectorIcons: Record<string, React.ReactNode> = {
  "科技": <Cpu className="w-4 h-4" />,
  "半导体": <Zap className="w-4 h-4" />,
  "金融": <Banknote className="w-4 h-4" />,
  "医疗健康": <FlaskConical className="w-4 h-4" />,
  "能源": <Zap className="w-4 h-4" />,
  "消费": <ShoppingBag className="w-4 h-4" />,
  "工业": <Factory className="w-4 h-4" />,
  "公用事业": <Shield className="w-4 h-4" />,
};

function ShoppingBag(props: any) { return <svg {...props} xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>; }

export default function UsMarketPage() {
  const [data, setData] = useState<UsMarketData | null>(null);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedNews, setExpandedNews] = useState<Set<number>>(new Set());

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/us-market/summary");
      const json = await res.json();
      if (json.success) {
        setData(json.data);
      }
    } catch (err) {
      console.error("Failed to fetch US market data:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30 * 60 * 1000); // 30分钟刷新
    return () => clearInterval(interval);
  }, [fetchData]);

  const toggleNews = (idx: number) => {
    setExpandedNews(prev => {
      const next = new Set(prev);
      if (next.has(idx)) next.delete(idx);
      else next.add(idx);
      return next;
    });
  };

  // 过滤新闻
  const filteredNews = data?.news.filter(item =>
    !searchQuery || item.title.toLowerCase().includes(searchQuery.toLowerCase()) || item.snippet.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  // 按分类分组
  const newsByCategory = filteredNews.reduce<Record<string, NewsItem[]>>((acc, item) => {
    if (!acc[item.category]) acc[item.category] = [];
    acc[item.category].push(item);
    return acc;
  }, {});

  if (loading && !data) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-500" />
          <span className="text-sm text-muted-foreground">加载美股数据...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-4 max-w-7xl mx-auto">
      {/* 头部 */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Globe className="w-6 h-6 text-blue-500" />
            美股大盘
          </h1>
          <p className="text-xs text-muted-foreground flex items-center gap-1 mt-1">
            <Clock className="w-3 h-3" />
            更新时间：{data?.updateTime || "加载中..."} ｜ {data?.date || ""}
          </p>
        </div>
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-48">
            <Search className="absolute left-2.5 top-2.5 w-3.5 h-3.5 text-muted-foreground" />
            <Input
              placeholder="搜索新闻..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-8 h-8 text-xs"
            />
          </div>
          <Button variant="outline" size="sm" onClick={fetchData} disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        </div>
      </div>

      {/* 市场总结 */}
      {data?.summary && (
        <Card className="border-blue-500/20 bg-blue-500/5">
          <CardContent className="p-4">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-blue-500 mt-0.5 shrink-0" />
              <p className="text-xs leading-relaxed text-muted-foreground">{data.summary}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 主要指数 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {data?.indices.map((index, i) => (
          <Card key={i}>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground mb-1">{index.name}</div>
              <div className="text-xl font-bold tabular-nums">{index.price.toFixed(2)}</div>
              <div className={`flex items-center gap-1 text-xs mt-1 ${
                index.trend === "up" ? "text-green-500" : "text-red-500"
              }`}>
                {index.trend === "up" ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                <span className="tabular-nums">{index.change > 0 ? "+" : ""}{index.change.toFixed(2)}</span>
                <span className="tabular-nums">({index.changePercent > 0 ? "+" : ""}{index.changePercent.toFixed(2)}%)</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* 热门个股 + 板块表现 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 热门个股 */}
        <Card>
          <CardHeader className="py-2.5 px-4 border-b">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Activity className="w-4 h-4 text-blue-500" />
              热门个股
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {data?.hotStocks.map((stock, i) => (
                <div key={i} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono text-muted-foreground w-14">{stock.symbol}</span>
                    <span className="text-xs font-medium">{stock.name}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs tabular-nums font-medium">${stock.price.toFixed(2)}</span>
                    <span className={`text-xs tabular-nums font-medium ${
                      stock.trend === "up" ? "text-green-500" : "text-red-500"
                    }`}>
                      {stock.changePercent > 0 ? "+" : ""}{stock.changePercent.toFixed(2)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* 板块表现 */}
        <Card>
          <CardHeader className="py-2.5 px-4 border-b">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-blue-500" />
              板块表现
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="divide-y">
              {data?.sectors.map((sector, i) => (
                <div key={i} className="flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-2">
                    {sectorIcons[sector.name] || <Building2 className="w-4 h-4 text-muted-foreground" />}
                    <span className="text-xs font-medium">{sector.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-24 h-1.5 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          sector.trend === "up" ? "bg-green-500" : "bg-red-500"
                        }`}
                        style={{ width: `${Math.abs(sector.changePercent) * 50}%` }}
                      />
                    </div>
                    <span className={`text-xs tabular-nums font-medium w-14 text-right ${
                      sector.trend === "up" ? "text-green-500" : "text-red-500"
                    }`}>
                      {sector.changePercent > 0 ? "+" : ""}{sector.changePercent.toFixed(2)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 新闻分类 */}
      <Card>
        <CardHeader className="py-2.5 px-4 border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Newspaper className="w-4 h-4 text-blue-500" />
              市场资讯
            </CardTitle>
            <Badge variant="outline" className="text-[10px]">
              {filteredNews.length} 条
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="p-4">
          {Object.entries(newsByCategory).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-xs">未找到匹配的新闻</p>
            </div>
          ) : (
            <div className="space-y-3">
              {Object.entries(newsByCategory).map(([category, items]) => (
                <div key={category}>
                  <h3 className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-1.5">
                    <ChevronRight className="w-3 h-3" />
                    {category}
                    <Badge variant="secondary" className="text-[10px] ml-1">{items.length}</Badge>
                  </h3>
                  <div className="space-y-1.5">
                    {items.map((item, idx) => {
                      const globalIdx = data!.news.indexOf(item);
                      const isExpanded = expandedNews.has(globalIdx);
                      return (
                        <div
                          key={globalIdx}
                          className="group cursor-pointer rounded-lg border border-border/50 hover:border-border p-3 transition-colors"
                          onClick={() => toggleNews(globalIdx)}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <h4 className="text-xs font-medium leading-relaxed">{item.title}</h4>
                              {isExpanded && (
                                <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">{item.snippet}</p>
                              )}
                              <div className="flex items-center gap-2 mt-1.5">
                                <span className="text-[10px] text-muted-foreground">{item.source}</span>
                                {item.url && (
                                  <a href={item.url} target="_blank" rel="noopener noreferrer"
                                    className="text-[10px] text-blue-500 hover:underline inline-flex items-center gap-0.5"
                                    onClick={e => e.stopPropagation()}
                                  >
                                    <ExternalLink className="w-2.5 h-2.5" />
                                    原文
                                  </a>
                                )}
                              </div>
                            </div>
                            <ChevronRight className={`w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5 transition-transform ${
                              isExpanded ? 'rotate-90' : ''
                            }`} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}