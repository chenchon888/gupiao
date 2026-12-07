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

// ==================== 波段监控相关类型 ====================

// 题材标签
export interface ThemeTag {
  id: string;
  name: string;
}

export interface WaveMonitorConfig {
  enabled: boolean;
  costPrice?: number;
  highestPrice?: number;
  highestAt?: string;
  todayBoughtT?: boolean;
  tBuyPrice?: number;
  tBuyDate?: string;
}

// 股票池项（所有行情数值均来自真实接口）
export interface StockPoolItem {
  code: string;
  name: string;
  market: string;
  fullCode: string;
  price: number;
  change: number;
  changePercent: number;
  preClose: number;
  todayHigh: number;
  todayLow: number;
  todayOpen: number;
  todayAmount: number;
  turnoverRate: number;
  vwap: number;
  updateTime: string;
  themes: ThemeTag[];
  wave?: WaveMonitorConfig;
  tTrade?: { date: string; executed: boolean; buyPrice?: number };
}

// 预警类型
export type AlertType = 'volume_surge' | 'vwap_low' | 'vwap_high' | 'wave_support' | 'wave_trailing' | 'wave_breakdown' | 'wave_churn' | 't_failure';

// ====== 市场事件日历 ======

// 事件关联的板块/个股
export interface EventStock {
  sector: string;       // 板块名称，如"铜矿开采"
  stocks: string[];     // 相关个股，如["紫金矿业", "江西铜业"]
}

// 单个事件
export interface MarketEvent {
  id: string;
  date: string;         // 日期，如"8月1日"
  title: string;        // 事件标题
  related: EventStock[]; // 关联板块及个股
  tags?: string[];      // 标签，如["重要", "政策"]
}

// 按日期分组的事件
export interface DayEvents {
  date: string;         // 如"8月1日"
  events: MarketEvent[];
}

// 预警项
export interface AlertItem {
  id: string;
  code: string;
  name: string;
  fullCode: string;
  type: AlertType;
  typeLabel: string;
  price: number;
  changePercent: number;
  targetRange: string; // 目标区间描述
  timestamp: number;
  timestampStr: string;
  vwap: number;
  deviation: number;
  volumeMultiple: number;
  aboveVwap: boolean;
}

// 分时数据点
export interface MinuteDataPoint {
  time: string; // HH:mm
  price: number;
  volume: number;
  avgPrice: number; // 均价
  amount?: number;
}

// 市场状态
export type MarketStatus = 'pre_open' | 'trading' | 'mid_break' | 'closed';

// ===== 量化分析相关类型 =====

// 因子类型
export type FactorType =
  | 'pe'          // 市盈率（价值因子）
  | 'pb'          // 市净率（价值因子）
  | 'roe'         // 净资产收益率（质量因子）
  | 'revenueGrowth' // 营收增长率（成长因子）
  | 'profitGrowth'  // 净利润增长率（成长因子）
  | 'grossMargin'   // 毛利率（质量因子）
  | 'turnoverRate'  // 换手率（情绪因子）
  | 'amplitude'     // 振幅（波动因子）
  | 'amountAvg5'    // 5日成交额均值（流动性因子）
  | 'rsi6'          // RSI6（动量因子）
  | 'macdDif'       // MACD DIF（动量因子）
  | 'ma5_ma20'      // MA5/MA20（趋势因子）
  | 'bollPosition'; // 布林带位置（位置因子）

// 因子定义
export interface FactorDef {
  key: FactorType;
  name: string;
  category: 'value' | 'quality' | 'growth' | 'momentum' | 'volatility' | 'liquidity' | 'sentiment';
  categoryName: string;
  direction: 'positive' | 'negative'; // 正向因子=越高越好，负向因子=越低越好
  weight: number; // 默认权重
  description: string;
}

// 单只股票的因子值
export interface StockFactorData {
  code: string;
  name: string;
  market: string;
  price: number;
  changePercent: number;
  factors: Record<FactorType, number>;
  factorScores: Record<FactorType, number>; // 每个因子的标准化得分 0-100
  totalScore: number; // 综合得分 0-100
  rank: number; // 排名
}

// 多因子选股结果
export interface FactorScreenResult {
  stocks: StockFactorData[];
  totalCount: number;
  factors: FactorDef[];
  updateTime: string;
}

// ===== 策略回测相关类型 =====

// 策略类型
export type StrategyType =
  | 'ma_cross'       // 双均线金叉死叉
  | 'macd_cross'     // MACD金叉死叉
  | 'boll_break'     // 布林带突破
  | 'rsi_reverse'    // RSI 超买超卖反转
  | 'turtle'         // 海龟交易法则
  | 'grid';          // 网格交易

// 策略定义
export interface StrategyDef {
  key: StrategyType;
  name: string;
  category: 'trend' | 'reversal' | 'arbitrage';
  categoryName: string;
  description: string;
  params: StrategyParam[];
}

// 策略参数
export interface StrategyParam {
  key: string;
  name: string;
  type: 'number' | 'select';
  defaultValue: number | string;
  options?: { label: string; value: number | string }[];
  min?: number;
  max?: number;
  step?: number;
  description: string;
}

// 回测参数
export interface BacktestParams {
  strategy: StrategyType;
  code: string;
  name: string;
  startDate: string;
  endDate: string;
  initialCapital: number; // 初始资金
  positionRatio: number;  // 单次持仓比例 0-1
  params: Record<string, number | string>;
}

// 交易记录
export interface TradeRecord {
  date: string;
  type: 'buy' | 'sell';
  price: number;
  shares: number;
  amount: number;
  reason: string; // 买入/卖出原因
}

// 每日持仓
export interface DailyPosition {
  date: string;
  price: number;
  shares: number;
  marketValue: number;  // 持仓市值
  cash: number;         // 现金
  totalAsset: number;   // 总资产
  profit: number;       // 当日盈亏
  profitPercent: number; // 当日盈亏比例
  totalProfit: number;  // 累计盈亏
  totalProfitPercent: number; // 累计收益率
}

// 回测结果
export interface BacktestResult {
  code: string;
  name: string;
  strategy: StrategyType;
  strategyName: string;
  startDate: string;
  endDate: string;
  initialCapital: number;
  finalAsset: number;
  totalReturn: number;       // 总收益率 %
  annualReturn: number;      // 年化收益率 %
  maxDrawdown: number;       // 最大回撤 %
  sharpeRatio: number;       // 夏普比率
  winRate: number;           // 胜率 %
  profitFactor: number;      // 盈亏比
  totalTrades: number;       // 总交易次数
  winTrades: number;         // 盈利次数
  lossTrades: number;        // 亏损次数
  avgWinPercent: number;     // 平均单次盈利 %
  avgLossPercent: number;    // 平均单次亏损 %
  maxWinPercent: number;     // 最大单次盈利 %
  maxLossPercent: number;    // 最大单次亏损 %
  holdDays: number;          // 平均持仓天数
  equityCurve: { date: string; value: number; benchmark: number }[]; // 净值曲线 + 基准
  drawdownCurve: { date: string; value: number }[]; // 回撤曲线
  trades: TradeRecord[];     // 交易记录
  positions: DailyPosition[]; // 每日持仓
}

// 策略回测列表项
export interface StrategyItem {
  def: StrategyDef;
  performance: {
    annualReturn: number;
    maxDrawdown: number;
    sharpeRatio: number;
    winRate: number;
  } | null;
}

// === 模拟盘交易系统 ===

// 持仓项
export interface PositionItem {
  code: string;
  name: string;
  shares: number;
  avgCost: number;
  currentPrice: number;
  marketValue: number;
  profit: number;
  profitPercent: number;
  availableShares: number;
}

// 委托单
export interface Order {
  id: string;
  code: string;
  name: string;
  type: 'buy' | 'sell';
  price: number;
  shares: number;
  filledShares: number;
  status: 'pending' | 'partial' | 'filled' | 'cancelled';
  orderTime: string;
  filledTime?: string;
  amount: number;
}

// 成交记录
export interface FillRecord {
  id: string;
  orderId: string;
  code: string;
  name: string;
  type: 'buy' | 'sell';
  price: number;
  shares: number;
  amount: number;
  fee: number;
  time: string;
}

// 账户信息
export interface SimAccount {
  totalAsset: number;
  availableCash: number;
  frozenCash: number;
  marketValue: number;
  totalProfit: number;
  totalProfitPercent: number;
  todayProfit: number;
  todayProfitPercent: number;
  initialCapital: number;
}

// 模拟盘状态
export interface SimTradingState {
  account: SimAccount;
  positions: PositionItem[];
  orders: Order[];
  fills: FillRecord[];
  equityCurve: { date: string; value: number }[];
  isRunning: boolean;
  lastUpdateTime: string;
}
