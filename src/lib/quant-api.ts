import type {
  FactorType,
  FactorDef,
  StockFactorData,
  FactorScreenResult,
  StrategyType,
  StrategyDef,
  BacktestParams,
  BacktestResult,
  TradeRecord,
  DailyPosition,
  KLineData,
} from '@/types/stock';
import {
  generateMockKLine,
  HOT_STOCKS,
} from './stock-api';
import { calculateMA, calculateMACD, calculateRSI, calculateBOLL } from './stock-indicators';

// 因子定义
export const FACTOR_DEFS: FactorDef[] = [
  // 价值因子
  { key: 'pe', name: '市盈率PE', category: 'value', categoryName: '价值', direction: 'negative', weight: 0.1, description: '市盈率越低估值越便宜' },
  { key: 'pb', name: '市净率PB', category: 'value', categoryName: '价值', direction: 'negative', weight: 0.08, description: '市净率越低估值越便宜' },
  // 质量因子
  { key: 'roe', name: '净资产收益率ROE', category: 'quality', categoryName: '质量', direction: 'positive', weight: 0.12, description: 'ROE越高盈利能力越强' },
  { key: 'grossMargin', name: '毛利率', category: 'quality', categoryName: '质量', direction: 'positive', weight: 0.08, description: '毛利率越高议价能力越强' },
  // 成长因子
  { key: 'revenueGrowth', name: '营收增长率', category: 'growth', categoryName: '成长', direction: 'positive', weight: 0.1, description: '营收增长越快成长性越好' },
  { key: 'profitGrowth', name: '净利润增长率', category: 'growth', categoryName: '成长', direction: 'positive', weight: 0.12, description: '利润增长越快成长性越好' },
  // 动量因子
  { key: 'ma5_ma20', name: 'MA5/MA20', category: 'momentum', categoryName: '动量', direction: 'positive', weight: 0.08, description: '短期均线上穿长期均线为动量信号' },
  { key: 'macdDif', name: 'MACD DIF', category: 'momentum', categoryName: '动量', direction: 'positive', weight: 0.08, description: 'DIF值越高短期动量越强' },
  // 波动因子
  { key: 'amplitude', name: '5日振幅均值', category: 'volatility', categoryName: '波动', direction: 'positive', weight: 0.06, description: '振幅越大潜在空间越大' },
  // 流动性因子
  { key: 'amountAvg5', name: '5日成交额均值', category: 'liquidity', categoryName: '流动性', direction: 'positive', weight: 0.08, description: '成交额越高流动性越好' },
  // 情绪因子
  { key: 'turnoverRate', name: '换手率', category: 'sentiment', categoryName: '情绪', direction: 'positive', weight: 0.05, description: '换手率反映市场活跃度' },
  { key: 'rsi6', name: 'RSI6', category: 'sentiment', categoryName: '情绪', direction: 'negative', weight: 0.05, description: 'RSI越低越可能超跌反弹' },
];

// 基于种子的确定性伪随机
function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function seedFromString(s: string): number {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    const char = s.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return Math.abs(hash);
}

// 生成单只股票的因子数据
function generateStockFactors(stock: { code: string; name: string; market: string; fullCode: string }, seedOffset: number): StockFactorData {
  const seed = seedFromString(stock.code) + seedOffset;
  const rand = (offset: number) => seededRandom(seed + offset);

  // 生成合理的因子值
  const price = Math.round((20 + rand(1) * 200) * 100) / 100;
  const changePercent = Math.round((rand(2) - 0.5) * 6 * 100) / 100;

  // 价值因子
  const pe = Math.round((5 + rand(3) * 60) * 100) / 100;
  const pb = Math.round((0.5 + rand(4) * 10) * 100) / 100;

  // 质量因子
  const roe = Math.round((rand(5) * 25) * 100) / 100;
  const grossMargin = Math.round((15 + rand(6) * 50) * 100) / 100;

  // 成长因子
  const revenueGrowth = Math.round((rand(7) - 0.2) * 60 * 100) / 100;
  const profitGrowth = Math.round((rand(8) - 0.3) * 80 * 100) / 100;

  // 动量因子
  const ma5_ma20 = Math.round(((0.92 + rand(9) * 0.16)) * 10000) / 10000;
  const macdDif = Math.round((rand(10) - 0.4) * 3 * 100) / 100;

  // 波动因子
  const amplitude = Math.round((3 + rand(11) * 8) * 100) / 100;

  // 流动性因子（亿）
  const amountAvg5 = Math.round((1 + rand(12) * 30) * 100) / 100;

  // 情绪因子
  const turnoverRate = Math.round((0.5 + rand(13) * 10) * 100) / 100;
  const rsi6 = Math.round((20 + rand(14) * 60) * 100) / 100;

  const factors = {
    pe, pb, roe, grossMargin, revenueGrowth, profitGrowth,
    ma5_ma20, macdDif, amplitude, amountAvg5, turnoverRate, rsi6,
  } as Record<FactorType, number>;

  return {
    code: stock.code,
    name: stock.name,
    market: stock.market,
    price,
    changePercent,
    factors,
    factorScores: {} as Record<FactorType, number>,
    totalScore: 0,
    rank: 0,
  };
}

// 多因子选股（前端计算，模拟API）
export function factorScreen(
  selectedFactors: FactorType[] = FACTOR_DEFS.map(f => f.key),
  customWeights?: Partial<Record<FactorType, number>>,
): FactorScreenResult {
  const seedOffset = Math.floor(Date.now() / (1000 * 60 * 60 * 24)); // 每日刷新

  // 生成所有A股股票的因子数据
  const aShareStocks = HOT_STOCKS.filter(s => s.market === 'SH' || s.market === 'SZ');
  let stocks: StockFactorData[] = aShareStocks.map(s => generateStockFactors(s, seedOffset));

  // 筛选有效因子
  const activeFactors = FACTOR_DEFS.filter(f => selectedFactors.includes(f.key));

  // 计算每个因子的标准化得分（0-100分，基于排名百分位）
  for (const factor of activeFactors) {
    const sorted = [...stocks].sort((a, b) => {
      const av = a.factors[factor.key];
      const bv = b.factors[factor.key];
      return factor.direction === 'positive' ? bv - av : av - bv;
    });

    const total = sorted.length;
    sorted.forEach((stock, idx) => {
      const score = Math.round(((total - idx) / total) * 10000) / 100;
      stock.factorScores[factor.key] = score;
    });
  }

  // 计算综合得分
  const totalWeight = activeFactors.reduce(
    (sum, f) => sum + (customWeights?.[f.key] ?? f.weight),
    0,
  );

  stocks = stocks.map(stock => {
    let totalScore = 0;
    for (const factor of activeFactors) {
      const weight = (customWeights?.[factor.key] ?? factor.weight) / totalWeight;
      totalScore += (stock.factorScores[factor.key] ?? 0) * weight;
    }
    return { ...stock, totalScore: Math.round(totalScore * 100) / 100 };
  });

  // 排序
  stocks.sort((a, b) => b.totalScore - a.totalScore);
  stocks = stocks.map((s, i) => ({ ...s, rank: i + 1 }));

  const now = new Date();
  const updateTime = `${now.getFullYear()}/${now.getMonth() + 1}/${now.getDate()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

  return {
    stocks,
    totalCount: stocks.length,
    factors: activeFactors,
    updateTime,
  };
}

// ===== 策略回测 =====

// 策略定义
export const STRATEGY_DEFS: StrategyDef[] = [
  {
    key: 'ma_cross',
    name: '双均线策略',
    category: 'trend',
    categoryName: '趋势跟踪',
    description: '短期均线上穿长期均线买入，下穿卖出。经典趋势跟踪策略，适合单边行情。',
    params: [
      { key: 'shortPeriod', name: '短期均线周期', type: 'number', defaultValue: 5, min: 2, max: 20, step: 1, description: '短期均线计算天数' },
      { key: 'longPeriod', name: '长期均线周期', type: 'number', defaultValue: 20, min: 10, max: 60, step: 1, description: '长期均线计算天数' },
    ],
  },
  {
    key: 'macd_cross',
    name: 'MACD金叉策略',
    category: 'trend',
    categoryName: '趋势跟踪',
    description: 'DIF上穿DEA买入，下穿卖出。结合均线和动量，信号相对可靠。',
    params: [
      { key: 'fastPeriod', name: '快速EMA周期', type: 'number', defaultValue: 12, min: 5, max: 20, step: 1, description: '快速指数均线' },
      { key: 'slowPeriod', name: '慢速EMA周期', type: 'number', defaultValue: 26, min: 15, max: 40, step: 1, description: '慢速指数均线' },
      { key: 'signalPeriod', name: 'DEA周期', type: 'number', defaultValue: 9, min: 5, max: 15, step: 1, description: 'DIF的DEA计算周期' },
    ],
  },
  {
    key: 'boll_break',
    name: '布林带突破',
    category: 'trend',
    categoryName: '趋势跟踪',
    description: '价格突破上轨买入，跌破中轨卖出。突破交易策略，捕捉趋势启动。',
    params: [
      { key: 'period', name: '中轨周期', type: 'number', defaultValue: 20, min: 10, max: 40, step: 1, description: '布林带中轨MA周期' },
      { key: 'stdDev', name: '标准差倍数', type: 'number', defaultValue: 2, min: 1, max: 3, step: 0.1, description: '上下轨的标准差倍数' },
    ],
  },
  {
    key: 'rsi_reverse',
    name: 'RSI反转策略',
    category: 'reversal',
    categoryName: '反转交易',
    description: 'RSI低于超卖线买入，高于超买线卖出。逆向交易，适合震荡行情。',
    params: [
      { key: 'period', name: 'RSI周期', type: 'number', defaultValue: 6, min: 4, max: 24, step: 1, description: 'RSI计算周期' },
      { key: 'oversold', name: '超卖阈值', type: 'number', defaultValue: 30, min: 20, max: 40, step: 1, description: '低于此值视为超卖买入' },
      { key: 'overbought', name: '超买阈值', type: 'number', defaultValue: 70, min: 60, max: 80, step: 1, description: '高于此值视为超买卖出' },
    ],
  },
  {
    key: 'turtle',
    name: '海龟交易法则',
    category: 'trend',
    categoryName: '趋势跟踪',
    description: '突破N日高点买入，跌破M日低点卖出。经典趋势跟踪系统。',
    params: [
      { key: 'entryPeriod', name: '入场周期', type: 'number', defaultValue: 20, min: 10, max: 60, step: 1, description: '突破N日高点买入' },
      { key: 'exitPeriod', name: '出场周期', type: 'number', defaultValue: 10, min: 5, max: 30, step: 1, description: '跌破M日低点卖出' },
    ],
  },
  {
    key: 'grid',
    name: '网格交易',
    category: 'arbitrage',
    categoryName: '套利类',
    description: '在设定价格区间内按固定间距挂单，高抛低吸。适合震荡行情。',
    params: [
      { key: 'gridCount', name: '网格数量', type: 'number', defaultValue: 10, min: 3, max: 30, step: 1, description: '区间内网格数量' },
      { key: 'gridRange', name: '价格区间(%)', type: 'number', defaultValue: 20, min: 5, max: 50, step: 1, description: '网格上下范围占初始价百分比' },
    ],
  },
];

// 执行策略回测
export function runBacktest(params: BacktestParams): BacktestResult {
  const { strategy, code, name, startDate, endDate, initialCapital, positionRatio, params: strategyParams } = params;

  // 生成K线数据（用种子保证确定性）
  const seed = seedFromString(code + strategy + JSON.stringify(strategyParams));
  const kline = generateMockKLine(code, 'day', 250);

  // 截取日期范围
  let data = kline;
  if (startDate) data = data.filter(d => d.date >= startDate);
  if (endDate) data = data.filter(d => d.date <= endDate);
  if (data.length < 30) data = kline.slice(-120); // 数据不足时使用最近120天

  // 计算指标（全部传入K线数组）
  const maResult = calculateMA(data, [
    Number(strategyParams.shortPeriod ?? 5),
    Number(strategyParams.longPeriod ?? 20),
  ]);
  const maShortArr = maResult[String(strategyParams.shortPeriod ?? 5)] || [];
  const maLongArr = maResult[String(strategyParams.longPeriod ?? 20)] || [];
  const macdResult = calculateMACD(
    data,
    Number(strategyParams.fastPeriod ?? 12),
    Number(strategyParams.slowPeriod ?? 26),
    Number(strategyParams.signalPeriod ?? 9),
  );
  const rsiResult = calculateRSI(data, [
    Number(strategyParams.period ?? 6),
    12,
    24,
  ]);
  const bollResult = calculateBOLL(
    data,
    Number(strategyParams.period ?? 20),
    Number(strategyParams.stdDev ?? 2),
  );

  // 生成买卖信号
  const signals: ('buy' | 'sell' | 'hold')[] = new Array(data.length).fill('hold');

  switch (strategy) {
    case 'ma_cross': {
      for (let i = 1; i < data.length; i++) {
        if (
          maShortArr[i] == null || maLongArr[i] == null ||
          maShortArr[i - 1] == null || maLongArr[i - 1] == null
        ) continue;
        if (maShortArr[i - 1] <= maLongArr[i - 1] && maShortArr[i] > maLongArr[i]) signals[i] = 'buy';
        if (maShortArr[i - 1] >= maLongArr[i - 1] && maShortArr[i] < maLongArr[i]) signals[i] = 'sell';
      }
      break;
    }
    case 'macd_cross': {
      for (let i = 1; i < data.length; i++) {
        const prev = macdResult[i - 1];
        const curr = macdResult[i];
        if (!prev || !curr) continue;
        if (prev.dif <= prev.dea && curr.dif > curr.dea) signals[i] = 'buy';
        if (prev.dif >= prev.dea && curr.dif < curr.dea) signals[i] = 'sell';
      }
      break;
    }
    case 'boll_break': {
      for (let i = 1; i < data.length; i++) {
        const b = bollResult[i];
        const pb = bollResult[i - 1];
        const close = data[i].close;
        const prevClose = data[i - 1].close;
        if (!b) continue;
        // 突破上轨买入
        if (close > b.upper && pb && prevClose <= pb.upper) signals[i] = 'buy';
        // 跌破中轨卖出
        if (close < b.middle && pb && prevClose >= pb.middle) signals[i] = 'sell';
      }
      break;
    }
    case 'rsi_reverse': {
      const oversold = Number(strategyParams.oversold ?? 30);
      const overbought = Number(strategyParams.overbought ?? 70);
      for (let i = 1; i < data.length; i++) {
        const r = rsiResult[i];
        const pr = rsiResult[i - 1];
        if (!r || !pr) continue;
        // 使用 rsi6 字段（对应第一个周期）
        if (r.rsi6 < oversold && pr.rsi6 >= oversold) signals[i] = 'buy';
        if (r.rsi6 > overbought && pr.rsi6 <= overbought) signals[i] = 'sell';
      }
      break;
    }
    case 'turtle': {
      const entryN = Number(strategyParams.entryPeriod ?? 20);
      const exitN = Number(strategyParams.exitPeriod ?? 10);
      for (let i = Math.max(entryN, exitN); i < data.length; i++) {
        const hi = Math.max(...data.slice(i - entryN, i).map(d => d.high));
        const lo = Math.min(...data.slice(i - exitN, i).map(d => d.low));
        if (data[i].high > hi) signals[i] = 'buy';
        if (data[i].low < lo) signals[i] = 'sell';
      }
      break;
    }
    case 'grid': {
      // 简化网格：使用中轨附近震荡买卖
      const gridCount = Number(strategyParams.gridCount ?? 10);
      const gridRange = Number(strategyParams.gridRange ?? 20) / 100;
      const basePrice = data[Math.floor(data.length / 4)].close;
      const upper = basePrice * (1 + gridRange);
      const lower = basePrice * (1 - gridRange);
      const step = (upper - lower) / gridCount;
      let prevGridLevel = Math.round((data[0].close - lower) / step);
      for (let i = 1; i < data.length; i++) {
        const currLevel = Math.round((data[i].close - lower) / step);
        if (currLevel < 0 || currLevel > gridCount) continue;
        // 向下穿越一格 = 买
        if (currLevel < prevGridLevel) signals[i] = 'buy';
        // 向上穿越一格 = 卖
        if (currLevel > prevGridLevel) signals[i] = 'sell';
        prevGridLevel = currLevel;
      }
      break;
    }
  }

  // 模拟交易执行
  let cash = initialCapital;
  let shares = 0;
  const trades: TradeRecord[] = [];
  const positions: DailyPosition[] = [];
  let entryPrice = 0;
  let totalWinAmount = 0;
  let totalLossAmount = 0;
  let winCount = 0;
  let lossCount = 0;
  let maxWin = 0;
  let maxLoss = 0;
  let totalHoldDays = 0;
  let holdStartIdx = -1;

  for (let i = 0; i < data.length; i++) {
    const day = data[i];
    const signal = signals[i];

    // 执行交易（用收盘价成交）
    if (signal === 'buy' && cash > 0) {
      const buyAmount = cash * positionRatio;
      const buyShares = Math.floor(buyAmount / day.close / 100) * 100; // 整手
      const cost = buyShares * day.close;
      if (buyShares > 0 && cost <= cash) {
        shares += buyShares;
        cash -= cost;
        entryPrice = day.close;
        holdStartIdx = i;
        trades.push({
          date: day.date,
          type: 'buy',
          price: day.close,
          shares: buyShares,
          amount: cost,
          reason: getSignalReason(strategy, 'buy', strategyParams),
        });
      }
    } else if (signal === 'sell' && shares > 0) {
      const sellAmount = shares * day.close;
      const profitPerShare = day.close - entryPrice;
      const profitPercent = (profitPerShare / entryPrice) * 100;

      if (profitPercent > 0) {
        winCount++;
        totalWinAmount += profitPerShare * shares;
        maxWin = Math.max(maxWin, profitPercent);
      } else {
        lossCount++;
        totalLossAmount += Math.abs(profitPerShare * shares);
        maxLoss = Math.min(maxLoss, profitPercent);
      }
      if (holdStartIdx >= 0) totalHoldDays += i - holdStartIdx;

      cash += sellAmount;
      trades.push({
        date: day.date,
        type: 'sell',
        price: day.close,
        shares,
        amount: sellAmount,
        reason: getSignalReason(strategy, 'sell', strategyParams),
      });
      shares = 0;
      holdStartIdx = -1;
    }

    // 记录每日持仓
    const marketValue = shares * day.close;
    const totalAsset = cash + marketValue;
    const prevAsset = positions.length > 0 ? positions[positions.length - 1].totalAsset : initialCapital;
    const dailyProfit = totalAsset - prevAsset;
    const dailyProfitPercent = (dailyProfit / prevAsset) * 100;
    const totalProfit = totalAsset - initialCapital;
    const totalProfitPercent = (totalProfit / initialCapital) * 100;

    positions.push({
      date: day.date,
      price: day.close,
      shares,
      marketValue,
      cash,
      totalAsset,
      profit: dailyProfit,
      profitPercent: dailyProfitPercent,
      totalProfit,
      totalProfitPercent,
    });
  }

  // 计算净值曲线（标准化为1开始）
  const equityCurve = positions.map((p, i) => ({
    date: p.date,
    value: p.totalAsset / initialCapital,
    benchmark: data[i].close / data[0].close,
  }));

  // 计算回撤曲线
  let peak = 1;
  const drawdownCurve = equityCurve.map(p => {
    peak = Math.max(peak, p.value);
    return { date: p.date, value: ((p.value - peak) / peak) * 100 };
  });

  // 计算绩效指标
  const finalAsset = positions[positions.length - 1].totalAsset;
  const totalReturn = ((finalAsset - initialCapital) / initialCapital) * 100;
  const days = positions.length;
  const annualReturn = (Math.pow(finalAsset / initialCapital, 252 / days) - 1) * 100;
  const maxDrawdown = Math.min(...drawdownCurve.map(d => d.value));

  // 夏普比率（简化版，日收益率计算）
  const dailyReturns = positions.slice(1).map((p, i) =>
    (p.totalAsset - positions[i].totalAsset) / positions[i].totalAsset,
  );
  const avgReturn = dailyReturns.reduce((a, b) => a + b, 0) / dailyReturns.length;
  const stdReturn = Math.sqrt(dailyReturns.reduce((sum, r) => sum + (r - avgReturn) ** 2, 0) / dailyReturns.length);
  const sharpeRatio = stdReturn > 0 ? (avgReturn / stdReturn) * Math.sqrt(252) : 0;

  const totalTrades = winCount + lossCount;
  const winRate = totalTrades > 0 ? (winCount / totalTrades) * 100 : 0;
  const profitFactor = totalLossAmount > 0 ? totalWinAmount / totalLossAmount : totalTrades > 0 ? 99 : 0;
  const avgWin = winCount > 0 ? totalWinAmount / winCount / (initialCapital * positionRatio) * 100 : 0;
  const avgLoss = lossCount > 0 ? totalLossAmount / lossCount / (initialCapital * positionRatio) * 100 : 0;
  const avgHoldDays = totalTrades > 0 ? totalHoldDays / totalTrades : 0;

  const strategyDef = STRATEGY_DEFS.find(s => s.key === strategy);

  return {
    code,
    name,
    strategy,
    strategyName: strategyDef?.name ?? strategy,
    startDate: data[0].date,
    endDate: data[data.length - 1].date,
    initialCapital,
    finalAsset: Math.round(finalAsset * 100) / 100,
    totalReturn: Math.round(totalReturn * 100) / 100,
    annualReturn: Math.round(annualReturn * 100) / 100,
    maxDrawdown: Math.round(maxDrawdown * 100) / 100,
    sharpeRatio: Math.round(sharpeRatio * 100) / 100,
    winRate: Math.round(winRate * 100) / 100,
    profitFactor: Math.round(profitFactor * 100) / 100,
    totalTrades,
    winTrades: winCount,
    lossTrades: lossCount,
    avgWinPercent: Math.round(avgWin * 100) / 100,
    avgLossPercent: Math.round(avgLoss * 100) / 100,
    maxWinPercent: Math.round(maxWin * 100) / 100,
    maxLossPercent: Math.round(maxLoss * 100) / 100,
    holdDays: Math.round(avgHoldDays * 10) / 10,
    equityCurve,
    drawdownCurve,
    trades,
    positions,
  };
}

function getSignalReason(strategy: StrategyType, type: 'buy' | 'sell', params: Record<string, number | string>): string {
  switch (strategy) {
    case 'ma_cross':
      return type === 'buy'
        ? `MA${params.shortPeriod ?? 5}上穿MA${params.longPeriod ?? 20}金叉买入`
        : `MA${params.shortPeriod ?? 5}下穿MA${params.longPeriod ?? 20}死叉卖出`;
    case 'macd_cross':
      return type === 'buy' ? 'DIF上穿DEA金叉买入' : 'DIF下穿DEA死叉卖出';
    case 'boll_break':
      return type === 'buy' ? '突破布林带上轨买入' : '跌破布林带中轨卖出';
    case 'rsi_reverse':
      return type === 'buy' ? `RSI低于${params.oversold ?? 30}超卖反弹` : `RSI高于${params.overbought ?? 70}超买回调`;
    case 'turtle':
      return type === 'buy' ? `突破${params.entryPeriod ?? 20}日高点` : `跌破${params.exitPeriod ?? 10}日低点`;
    case 'grid':
      return type === 'buy' ? '网格下沿买入' : '网格上沿卖出';
    default:
      return type === 'buy' ? '买入信号' : '卖出信号';
  }
}

// 获取所有策略的默认表现（基于标杆股快速回测）
export function getStrategyOverview(code: string, name: string) {
  const result: { strategy: StrategyDef; performance: BacktestResult | null }[] = [];

  for (const def of STRATEGY_DEFS) {
    const defaultParams: Record<string, number | string> = {};
    for (const p of def.params) {
      defaultParams[p.key] = p.defaultValue;
    }

    try {
      const backtest = runBacktest({
        strategy: def.key,
        code,
        name,
        startDate: '',
        endDate: '',
        initialCapital: 100000,
        positionRatio: 1,
        params: defaultParams,
      });
      result.push({ strategy: def, performance: backtest });
    } catch {
      result.push({ strategy: def, performance: null });
    }
  }

  return result;
}
