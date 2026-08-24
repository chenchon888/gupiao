import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { NextResponse } from 'next/server';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** 缓存时间（秒） */
const CACHE_DURATIONS = {
  quote: 10,
  kline: 60,
  search: 120,
  news: 1800,
  market: 300,
  default: 0,
} as const;

/** 返回带缓存头的 JSON 响应 */
export function cachedJson(data: unknown, type: keyof typeof CACHE_DURATIONS = 'default') {
  const maxAge = CACHE_DURATIONS[type];
  if (maxAge > 0) {
    return NextResponse.json(data, {
      headers: {
        'Cache-Control': `public, max-age=${maxAge}, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}`,
      },
    });
  }
  return NextResponse.json(data);
}

/** 数字格式化，加千分位 */
export function formatNumber(num: number, decimals = 0): string {
  if (num >= 100000000) return (num / 100000000).toFixed(2) + '亿';
  if (num >= 10000) return (num / 10000).toFixed(2) + '万';
  return num.toLocaleString('zh-CN', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });
}

/** 百分比格式化 */
export function formatPercent(num: number, decimals = 2): string {
  return num.toFixed(decimals) + '%';
}

/** 金额格式化（元 -> 亿/万） */
export function formatAmount(num: number): string {
  if (num >= 100000000) return (num / 100000000).toFixed(2) + '亿';
  if (num >= 10000) return (num / 10000).toFixed(2) + '万';
  return num.toFixed(2);
}