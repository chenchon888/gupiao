import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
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
