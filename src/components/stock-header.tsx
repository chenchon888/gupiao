'use client';

import { useState, useEffect, useRef } from 'react';
import { Search, TrendingUp, X, Activity, LineChart, BarChart3, Bell } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { useTheme } from '@/hooks/use-theme';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePathname, useRouter } from 'next/navigation';
import type { SearchResult } from '@/types/stock';
// 搜索通过 API 路由代理，避免前端直接调用腾讯接口的 CORS 限制
import { cn } from '@/lib/utils';

interface StockHeaderProps {
  onSelectStock: (stock: SearchResult) => void;
  currentStock?: SearchResult | null;
}

export function StockHeader({ onSelectStock, currentStock }: StockHeaderProps) {
  const { theme, toggleTheme } = useTheme();
  const pathname = usePathname();
  const router = useRouter();
  const [keyword, setKeyword] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeTab = pathname.startsWith('/quant') ? 'quant' : pathname.startsWith('/monitor') ? 'monitor' : pathname.startsWith('/notify') ? 'notify' : 'quote';

  const tabs = [
    { key: 'quote', label: '行情分析', path: '/', icon: <LineChart className="w-4 h-4" /> },
    { key: 'monitor', label: '波段监控', path: '/monitor', icon: <Activity className="w-4 h-4" /> },
    { key: 'quant', label: '量化分析', path: '/quant', icon: <BarChart3 className="w-4 h-4" /> },
    { key: 'notify', label: '通知设置', path: '/notify', icon: <Bell className="w-4 h-4" /> },
  ];

  useEffect(() => {
    const timer = setTimeout(async () => {
      if (!keyword.trim()) {
        setResults([]);
        return;
      }
      setLoading(true);
      try {
        const res = await fetch(`/api/stock/search?q=${encodeURIComponent(keyword)}`);
        const json = await res.json();
        if (json.success && json.data) {
          setResults(json.data);
        } else {
          setResults([]);
        }
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelect = (stock: SearchResult) => {
    onSelectStock(stock);
    setKeyword('');
    setShowDropdown(false);
  };

  const marketLabel: Record<string, string> = {
    SH: '沪',
    SZ: '深',
    HK: '港',
    US: '美',
  };

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between gap-4">
        {/* Logo + 模块切换 */}
        <div className="flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <span className="font-bold text-lg hidden sm:block">StockAI</span>
          </div>

          {/* 模块切换 Tab */}
          <div className="hidden md:flex items-center gap-1 bg-muted/50 p-1 rounded-lg">
            {tabs.map(tab => (
              <button
                key={tab.key}
                onClick={() => router.push(tab.path)}
                className={cn(
                  'flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors',
                  activeTab === tab.key
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* 搜索框 */}
        <div className="flex-1 max-w-md relative" ref={dropdownRef}>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="搜索股票代码/名称 (支持A股、港股、美股)"
              value={keyword}
              onChange={e => setKeyword(e.target.value)}
              onFocus={() => setShowDropdown(true)}
              className="pl-10 pr-10 h-10"
            />
            {keyword && (
              <button
                onClick={() => setKeyword('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* 搜索下拉 */}
          {showDropdown && (keyword || results.length > 0) && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-popover border border-border rounded-lg shadow-lg overflow-hidden z-50 max-h-80 overflow-y-auto">
              {loading && (
                <div className="px-4 py-3 text-sm text-muted-foreground">搜索中...</div>
              )}
              {!loading && results.length === 0 && keyword && (
                <div className="px-4 py-3 text-sm text-muted-foreground">未找到相关股票</div>
              )}
              {results.map(stock => (
                <button
                  key={stock.fullCode}
                  onClick={() => handleSelect(stock)}
                  className="w-full px-4 py-2.5 flex items-center justify-between hover:bg-accent transition-colors text-left"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded bg-primary/10 flex items-center justify-center text-xs font-medium text-primary">
                      {marketLabel[stock.market] || stock.market}
                    </span>
                    <div>
                      <div className="font-medium text-sm">{stock.name}</div>
                      <div className="text-xs text-muted-foreground">{stock.code}</div>
                    </div>
                  </div>
                  {currentStock?.fullCode === stock.fullCode && (
                    <span className="text-xs text-primary">当前</span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 主题切换 */}
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleTheme}
          className="shrink-0"
          title={theme === 'dark' ? '切换到浅色主题' : '切换到深色主题'}
        >
          {theme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
        </Button>
      </div>
    </header>
  );
}
