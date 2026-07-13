// 股票基本信息
export interface StockInfo {
  code: string;
  name: string;
  market: 'SH' | 'SZ' | 'HK' | 'US';
  fullCode: string;
}

// 实时行情数据
export interface StockQuote {
  code: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  open: number;
  high: number;
  low: number;
  preClose: number;
  volume: number;
  amount: number;
  turnoverRate?: number;
  pe?: number;
  pb?: number;
  marketCap?: number;
  updateTime: string;
  market: string;
}

// K线数据点
export interface KLineData {
  date: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
  amount?: number;
}

// K线周期
export type KLinePeriod = 'day' | 'week' | 'month';

// 技术指标类型
export type IndicatorType = 'MACD' | 'KDJ' | 'RSI' | 'BOLL';

// MACD指标
export interface MACDData {
  date: string;
  dif: number;
  dea: number;
  macd: number;
}

// KDJ指标
export interface KDJData {
  date: string;
  k: number;
  d: number;
  j: number;
}

// RSI指标
export interface RSIData {
  date: string;
  rsi6: number;
  rsi12: number;
  rsi24: number;
}

// 布林带指标
export interface BOLLData {
  date: string;
  upper: number;
  middle: number;
  lower: number;
}

// 财务数据
export interface FinancialData {
  totalRevenue?: number; // 营业收入
  netProfit?: number; // 净利润
  eps?: number; // 每股收益
  roe?: number; // 净资产收益率
  grossMargin?: number; // 毛利率
  netMargin?: number; // 净利率
  revenueGrowth?: number; // 营收增长率
  profitGrowth?: number; // 利润增长率
  reportDate?: string; // 报告期
}

// 基本面数据
export interface Fundamentals {
  companyName: string;
  industry?: string;
  businessScope?: string;
  registrationDate?: string;
  totalShares?: number;
  floatShares?: number;
  pe: number;
  pb: number;
  marketCap: number;
  financial: FinancialData[];
}

// 大盘指数
export interface MarketIndex {
  code: string;
  name: string;
  price: number;
  change: number;
  changePercent: number;
  volume?: number;
  amount?: number;
  market: string;
}

// 市场概览
export interface MarketOverview {
  indices: MarketIndex[];
  upCount: number;
  downCount: number;
  flatCount: number;
  limitUpCount?: number;
  limitDownCount?: number;
  totalAmount?: number;
  marketHeat?: number;
}

// 搜索结果
export interface SearchResult {
  code: string;
  name: string;
  market: string;
  fullCode: string;
}

// 自选股
export interface WatchlistItem {
  code: string;
  name: string;
  market: string;
  fullCode: string;
  addedAt: number;
}
