'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { RefreshCw, Newspaper, ExternalLink, Clock, Calendar, ChevronDown, ChevronUp, Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

interface NewsItem {
  title: string;
  snippet: string;
  url?: string;
}

interface NewsCategory {
  category: string;
  icon: string;
  items: NewsItem[];
  count: number;
}

interface NewsData {
  date: string;
  yesterday: string;
  updateTime: string;
  categories: NewsCategory[];
  totalItems: number;
  rawItems: NewsItem[];
}

export default function NewsPage() {
  const [newsData, setNewsData] = useState<NewsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchKeyword, setSearchKeyword] = useState('');
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');

  const fetchNews = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/news/summary');
      const json = await res.json();
      if (json.success && json.data) {
        setNewsData(json.data);
        // 默认展开前3个分类
        const expand: Record<string, boolean> = {};
        json.data.categories.forEach((_: any, i: number) => {
          expand[_.category] = i < 3;
        });
        setExpandedCategories(expand);
      } else {
        setError(json.error || '获取新闻失败');
      }
    } catch (err: any) {
      setError(err.message || '网络错误');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchNews();
  }, [fetchNews]);

  // 过滤新闻
  const filteredCategories = newsData?.categories.map(cat => ({
    ...cat,
    items: cat.items.filter(item =>
      !searchKeyword ||
      item.title.toLowerCase().includes(searchKeyword.toLowerCase()) ||
      item.snippet.toLowerCase().includes(searchKeyword.toLowerCase())
    ),
  })).filter(cat => cat.items.length > 0) || [];

  const toggleCategory = (key: string) => {
    setExpandedCategories(prev => ({ ...prev, [key]: !prev[key] }));
  };

  if (loading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-3 mb-6">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-10 w-32" />
        </div>
        {[1, 2, 3, 4].map(i => (
          <Card key={i}>
            <CardHeader><Skeleton className="h-6 w-48" /></CardHeader>
            <CardContent className="space-y-3">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-5/6" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 space-y-6">
      {/* 头部 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Newspaper className="w-6 h-6 text-primary" />
            新闻联播·自动总结
          </h1>
          {newsData && (
            <p className="text-sm text-muted-foreground mt-1 flex items-center gap-2">
              <Calendar className="w-4 h-4" />
              {newsData.date} · 共 {newsData.totalItems} 条新闻
              <span className="text-xs opacity-60">（更新于 {newsData.updateTime}）</span>
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="搜索新闻..."
              value={searchKeyword}
              onChange={e => setSearchKeyword(e.target.value)}
              className="pl-9 w-48 md:w-64"
            />
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchNews(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`w-4 h-4 mr-1 ${refreshing ? 'animate-spin' : ''}`} />
            刷新
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-destructive/50">
          <CardContent className="p-4 text-destructive text-sm">{error}</CardContent>
        </Card>
      )}

      {/* 新闻分类列表 */}
      <div className="space-y-4">
        {filteredCategories.map((cat, index) => (
          <Card key={cat.category} className="overflow-hidden">
            <CardHeader
              className="py-3 px-4 cursor-pointer hover:bg-muted/50 transition-colors flex flex-row items-center justify-between"
              onClick={() => toggleCategory(cat.category)}
            >
              <div className="flex items-center gap-2">
                <span className="text-lg">{cat.icon}</span>
                <CardTitle className="text-base font-semibold">
                  {cat.category}
                </CardTitle>
                <Badge variant="secondary" className="ml-1 text-xs">
                  {cat.count}
                </Badge>
              </div>
              {expandedCategories[cat.category] ? (
                <ChevronUp className="w-4 h-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground" />
              )}
            </CardHeader>
            {expandedCategories[cat.category] && (
              <CardContent className="px-4 pb-4 pt-0">
                <div className="space-y-2">
                  {cat.items.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-2">暂无匹配新闻</p>
                  ) : (
                    cat.items.map((item, i) => (
                      <div
                        key={i}
                        className="p-3 rounded-lg bg-muted/30 hover:bg-muted/50 transition-colors group"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium leading-snug">{item.title}</p>
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                              {item.snippet}
                            </p>
                          </div>
                          {item.url && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="shrink-0 opacity-0 group-hover:opacity-100 transition-opacity mt-1"
                              onClick={e => e.stopPropagation()}
                            >
                              <ExternalLink className="w-4 h-4 text-primary hover:text-primary/80" />
                            </a>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            )}
          </Card>
        ))}
      </div>

      {/* 底部信息 */}
      <div className="text-center text-xs text-muted-foreground py-4 border-t">
        <p>数据来源于网络搜索，自动分类整理，仅供参考，不构成投资建议</p>
        <p className="mt-1">每次刷新后缓存30分钟，避免频繁请求</p>
      </div>
    </div>
  );
}