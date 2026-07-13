'use client';

import { useState, useEffect, useCallback } from 'react';
import type { WatchlistItem } from '@/types/stock';

const STORAGE_KEY = 'stock-analysis-watchlist';

export function useWatchlist() {
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  // 加载自选股
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        setWatchlist(JSON.parse(saved));
      }
    } catch {
      // ignore
    }
    setLoaded(true);
  }, []);

  // 保存到本地存储
  const saveWatchlist = useCallback((items: WatchlistItem[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // ignore
    }
  }, []);

  // 添加自选股
  const addToWatchlist = useCallback((stock: { code: string; name: string; market: string; fullCode: string }) => {
    setWatchlist(prev => {
      if (prev.some(item => item.fullCode === stock.fullCode)) {
        return prev;
      }
      const newItem: WatchlistItem = {
        ...stock,
        addedAt: Date.now(),
      };
      const newList = [...prev, newItem];
      saveWatchlist(newList);
      return newList;
    });
  }, [saveWatchlist]);

  // 删除自选股
  const removeFromWatchlist = useCallback((fullCode: string) => {
    setWatchlist(prev => {
      const newList = prev.filter(item => item.fullCode !== fullCode);
      saveWatchlist(newList);
      return newList;
    });
  }, [saveWatchlist]);

  // 检查是否在自选
  const isInWatchlist = useCallback((fullCode: string) => {
    return watchlist.some(item => item.fullCode === fullCode);
  }, [watchlist]);

  return {
    watchlist,
    loaded,
    addToWatchlist,
    removeFromWatchlist,
    isInWatchlist,
  };
}
