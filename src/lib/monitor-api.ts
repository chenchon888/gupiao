import type { StockPoolItem, ThemeTag, AlertType, AlertItem, MinuteDataPoint, MarketStatus } from '@/types/stock';

// A股人气股池（25只左右人气股）
const POPULAR_STOCKS: Array<{
  code: string;
  name: string;
  basePrice: number;
  themes: string[];
  volatility: number; // 波动率系数
  trend: number; // 趋势系数 -1~1
}> = [
  { code: '600519', name: '贵州茅台', basePrice: 1680, themes: ['白酒', '消费', '白马'], volatility: 0.015, trend: 0.1 },
  { code: '000858', name: '五粮液', basePrice: 138, themes: ['白酒', '消费'], volatility: 0.018, trend: 0.05 },
  { code: '300750', name: '宁德时代', basePrice: 185, themes: ['新能源', '锂电池', '储能'], volatility: 0.028, trend: 0.15 },
  { code: '002594', name: '比亚迪', basePrice: 228, themes: ['新能源汽车', '锂电池'], volatility: 0.026, trend: 0.2 },
  { code: '601318', name: '中国平安', basePrice: 48, themes: ['保险', '金融', '白马'], volatility: 0.016, trend: -0.05 },
  { code: '600036', name: '招商银行', basePrice: 32, themes: ['银行', '金融'], volatility: 0.012, trend: 0 },
  { code: '000333', name: '美的集团', basePrice: 58, themes: ['家电', '消费'], volatility: 0.018, trend: 0.1 },
  { code: '601012', name: '隆基绿能', basePrice: 22, themes: ['光伏', '新能源'], volatility: 0.032, trend: -0.1 },
  { code: '300274', name: '阳光电源', basePrice: 68, themes: ['光伏', '储能', '新能源'], volatility: 0.035, trend: 0.05 },
  { code: '688981', name: '中芯国际', basePrice: 48, themes: ['半导体', '芯片'], volatility: 0.028, trend: 0.2 },
  { code: '002049', name: '紫光国微', basePrice: 88, themes: ['半导体', '芯片', '军工'], volatility: 0.03, trend: 0.15 },
  { code: '300782', name: '卓胜微', basePrice: 78, themes: ['半导体', '芯片', '5G'], volatility: 0.032, trend: 0.1 },
  { code: '000725', name: '京东方A', basePrice: 4.2, themes: ['面板', '消费电子'], volatility: 0.025, trend: -0.05 },
  { code: '002475', name: '立讯精密', basePrice: 32, themes: ['消费电子', '苹果链'], volatility: 0.024, trend: 0.05 },
  { code: '300059', name: '东方财富', basePrice: 13.5, themes: ['券商', '互联网金融'], volatility: 0.028, trend: 0 },
  { code: '600030', name: '中信证券', basePrice: 22, themes: ['券商', '金融'], volatility: 0.022, trend: 0.05 },
  { code: '601888', name: '中国中免', basePrice: 68, themes: ['免税', '消费'], volatility: 0.025, trend: -0.1 },
  { code: '600276', name: '恒瑞医药', basePrice: 45, themes: ['医药', '创新药'], volatility: 0.02, trend: 0.1 },
  { code: '300760', name: '迈瑞医疗', basePrice: 268, themes: ['医疗器械', '医药'], volatility: 0.018, trend: 0.05 },
  { code: '600900', name: '长江电力', basePrice: 28, themes: ['电力', '公用事业'], volatility: 0.01, trend: 0.08 },
  { code: '600438', name: '通威股份', basePrice: 26, themes: ['光伏', '新能源'], volatility: 0.03, trend: -0.15 },
  { code: '002415', name: '海康威视', basePrice: 32, themes: ['安防', 'AI'], volatility: 0.022, trend: 0.1 },
  { code: '300015', name: '爱尔眼科', basePrice: 15, themes: ['医疗服务', '医药'], volatility: 0.02, trend: -0.05 },
  { code: '603259', name: '药明康德', basePrice: 52, themes: ['CRO', '医药'], volatility: 0.024, trend: 0 },
  { code: '002230', name: '科大讯飞', basePrice: 42, themes: ['AI', '人工智能', '教育'], volatility: 0.03, trend: 0.2 },
];

// 生成随机数（带种子）
function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

// 生成股票池
export function generateStockPool(seed?: number): StockPoolItem[] {
  const baseSeed = seed ?? Math.floor(Date.now() / 86400000); // 每日一个种子

  const pool: StockPoolItem[] = [];

  for (let i = 0; i < POPULAR_STOCKS.length; i++) {
    const stock = POPULAR_STOCKS[i];
    const stockSeed = baseSeed * 1000 + i * 7;

    // 计算5日波动率和价格
    const basePrice = stock.basePrice;
    const volatility = stock.volatility;
    const trend = stock.trend;

    // 5日高低点
    const high5d = basePrice * (1 + volatility * 2.5 + Math.abs(trend) * 0.5);
    const low5d = basePrice * (1 - volatility * 2.5 + trend * 0.5);

    // 当前价格（围绕基准价波动）
    const dailyDrift = (seededRandom(stockSeed + 1) - 0.5) * volatility * 2;
    const currentPrice = basePrice * (1 + trend * 0.3 + dailyDrift);

    // 今日开高低
    const todayOpen = currentPrice * (1 + (seededRandom(stockSeed + 2) - 0.5) * volatility * 0.5);
    const todayHigh = Math.max(currentPrice, todayOpen) * (1 + seededRandom(stockSeed + 3) * volatility * 0.8);
    const todayLow = Math.min(currentPrice, todayOpen) * (1 - seededRandom(stockSeed + 4) * volatility * 0.8);

    // 5日平均成交额（亿）
    const avgAmount5d = (3 + seededRandom(stockSeed + 5) * 25) * 1e8; // 3-28亿

    // 5日平均振幅
    const avgAmplitude5d = (volatility * 100) * (1.5 + seededRandom(stockSeed + 6) * 0.8);

    // 今日成交额
    const todayAmount = avgAmount5d * (0.6 + seededRandom(stockSeed + 7) * 0.8);

    // 换手率
    const turnoverRate = 1 + seededRandom(stockSeed + 8) * 8;

    // 昨收
    const preClose = currentPrice / (1 + (seededRandom(stockSeed + 9) - 0.5) * volatility * 2);
    const change = currentPrice - preClose;
    const changePercent = (change / preClose) * 100;

    // 52周高低点
    const high52w = basePrice * (1 + volatility * 6 + Math.abs(trend) * 0.8);
    const low52w = basePrice * (1 - volatility * 5 + trend * 0.3);

    // 题材标签
    const themes: ThemeTag[] = stock.themes.map((t, idx) => ({
      id: `${stock.code}-theme-${idx}`,
      name: t,
    }));

    // 计算波段区间（改进版：避免"接飞刀"问题）
    // 使用20日/60日支撑压力位，而不是简单的5日高低点
    
    // 计算20日/60日支撑压力位（模拟）
    const support20d = basePrice * (1 - volatility * 4); // 20日支撑位
    const resistance20d = basePrice * (1 + volatility * 4); // 20日压力位
    const support60d = basePrice * (1 - volatility * 6); // 60日支撑位
    const resistance60d = basePrice * (1 + volatility * 6); // 60日压力位
    
    // 判断趋势（简单版：当前价 vs 基准价）
    const trendStrength = (currentPrice - basePrice) / basePrice;
    const isDowntrend = trendStrength < -0.1; // 下跌超过10%视为下跌趋势
    const isUptrend = trendStrength > 0.1; // 上涨超过10%视为上涨趋势
    
    // 计算振幅
    const amplitude = (high5d - low5d) / low5d;
    
    // 低吸区间：基于20日/60日支撑位，而不是5日最低点
    // 如果在下跌趋势中，下移低吸区间（避免接飞刀）
    const trendAdjustment = isDowntrend ? -0.03 : 0; // 下跌趋势下调3%
    const lowBuyLower = Math.min(support20d, support60d) * (1 - 0.01 + trendAdjustment);
    const lowBuyUpper = Math.min(support20d, support60d) * (1 + amplitude * 0.3 + trendAdjustment);

    // 高抛区间：基于20日/60日压力位
    // 如果在上涨趋势中，上移高抛区间（让利润奔跑）
    const uptrendAdjustment = isUptrend ? 0.03 : 0; // 上涨趋势上调3%
    const highSellLower = Math.max(resistance20d, resistance60d) * (1 - amplitude * 0.3 + uptrendAdjustment);
    const highSellUpper = Math.max(resistance20d, resistance60d) * (1 + 0.01 + uptrendAdjustment);

    pool.push({
      code: stock.code,
      name: stock.name,
      market: stock.code.startsWith('6') ? 'SH' : 'SZ',
      fullCode: (stock.code.startsWith('6') ? 'SH' : 'SZ') + stock.code,
      price: Number(currentPrice.toFixed(2)),
      change: Number(change.toFixed(2)),
      changePercent: Number(changePercent.toFixed(2)),
      preClose: Number(preClose.toFixed(2)),
      avgAmount5d: Math.floor(avgAmount5d),
      avgAmplitude5d: Number(avgAmplitude5d.toFixed(2)),
      high5d: Number(high5d.toFixed(2)),
      low5d: Number(low5d.toFixed(2)),
      high52w: Number(high52w.toFixed(2)),
      low52w: Number(low52w.toFixed(2)),
      themes,
      todayHigh: Number(todayHigh.toFixed(2)),
      todayLow: Number(todayLow.toFixed(2)),
      todayOpen: Number(todayOpen.toFixed(2)),
      todayAmount: Math.floor(todayAmount),
      turnoverRate: Number(turnoverRate.toFixed(2)),
      updateTime: new Date().toLocaleString('zh-CN'),
      lowBuyLower: Number(lowBuyLower.toFixed(2)),
      lowBuyUpper: Number(lowBuyUpper.toFixed(2)),
      highSellLower: Number(highSellLower.toFixed(2)),
      highSellUpper: Number(highSellUpper.toFixed(2)),
      lowBuyZone: [Number(lowBuyLower.toFixed(2)), Number(lowBuyUpper.toFixed(2))] as [number, number],
      highSellZone: [Number(highSellLower.toFixed(2)), Number(highSellUpper.toFixed(2))] as [number, number],
    });
  }

  return pool;
}

// 生成分时数据
export function generateMinuteData(stock: StockPoolItem, dateSeed?: number): MinuteDataPoint[] {
  const seed = dateSeed ?? Math.floor(Date.now() / 86400000);
  const stockSeed = seed * 1000 + parseInt(stock.code) * 3;
  const data: MinuteDataPoint[] = [];

  const basePrice = stock.todayOpen;
  const volatility = stock.avgAmplitude5d / 100 / 3; // 日内波动率

  let currentPrice = basePrice;
  let totalVolume = 0;
  let totalAmount = 0;

  // 上午 9:30 - 11:30 (120分钟)
  // 下午 13:00 - 15:00 (120分钟)
  const periods = [
    { startHour: 9, startMin: 30, count: 120 }, // 上午
    { startHour: 13, startMin: 0, count: 120 }, // 下午
  ];

  let minute = 0;

  for (const period of periods) {
    for (let i = 0; i < period.count; i++) {
      const h = period.startHour + Math.floor((period.startMin + i) / 60);
      const m = (period.startMin + i) % 60;
      const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

      // 模拟价格随机漫步 + 趋势
      const drift = (seededRandom(stockSeed + minute * 7 + 1) - 0.48) * volatility;
      // 成交量权重（开盘和尾盘成交量大）
      let volWeight = 1;
      if (i < 15) volWeight = 2.5 - i * 0.1; // 开盘放量
      else if (i > period.count - 15) volWeight = 1 + (period.count - i) * 0.1; // 尾盘放量
      else if (i > 50 && i < 70) volWeight = 0.6; // 中间缩量

      currentPrice = currentPrice * (1 + drift);
      // 限制在今日高低范围内
      currentPrice = Math.min(Math.max(currentPrice, stock.todayLow), stock.todayHigh);

      const volume = Math.floor((50000 + seededRandom(stockSeed + minute * 7 + 2) * 200000) * volWeight);
      totalVolume += volume;
      totalAmount += volume * currentPrice;

      const avgPrice = totalAmount / totalVolume;

      data.push({
        time: timeStr,
        price: Number(currentPrice.toFixed(2)),
        volume,
        avgPrice: Number(avgPrice.toFixed(2)),
      });

      minute++;
    }
  }

  return data;
}

// 模拟价格更新
export function simulatePriceUpdate(
  stock: StockPoolItem,
  minuteData: MinuteDataPoint[],
  currentMinuteIdx: number
): { price: number; changePercent: number; minuteData: MinuteDataPoint[] } {
  if (currentMinuteIdx >= minuteData.length) {
    return { price: stock.price, changePercent: stock.changePercent, minuteData };
  }

  const currentPoint = minuteData[currentMinuteIdx];
  const preClose = stock.todayOpen - stock.change; // 粗略估算昨收
  const changePercent = ((currentPoint.price - preClose) / preClose) * 100;

  return {
    price: currentPoint.price,
    changePercent: Number(changePercent.toFixed(2)),
    minuteData: minuteData.slice(0, currentMinuteIdx + 1),
  };
}

// 检查预警条件
export function checkAlerts(
  stock: StockPoolItem,
  currentPrice: number,
  prevPrice: number
): AlertType | null {
  // 当日振幅不足4%不触发
  const todayAmplitude = ((stock.todayHigh - stock.todayLow) / stock.todayOpen) * 100;
  if (todayAmplitude < 4) return null;

  const precision = 0.003; // 0.3%的"靠近"阈值

  // 超跌关注：跌破低吸区间下沿
  if (currentPrice < stock.lowBuyLower && prevPrice >= stock.lowBuyLower) {
    return 'oversold';
  }

  // 低吸关注：靠近低吸区间上沿（从下往上靠近或从上往下进入）
  if (
    (currentPrice <= stock.lowBuyUpper * (1 + precision) && currentPrice >= stock.lowBuyLower) &&
    (prevPrice > stock.lowBuyUpper * (1 + precision) || prevPrice < stock.lowBuyLower)
  ) {
    return 'low_buy';
  }

  // 高抛关注：靠近高抛区间下沿
  if (
    (currentPrice >= stock.highSellLower * (1 - precision) && currentPrice <= stock.highSellUpper) &&
    (prevPrice < stock.highSellLower * (1 - precision) || prevPrice > stock.highSellUpper)
  ) {
    return 'high_sell';
  }

  // 超涨关注：突破高抛区间上沿
  if (currentPrice > stock.highSellUpper && prevPrice <= stock.highSellUpper) {
    return 'overbought';
  }

  return null;
}

// 生成预警项
export function createAlert(stock: StockPoolItem, type: AlertType, price: number): AlertItem {
  const typeConfig: Record<AlertType, { label: string; range: string }> = {
    low_buy: {
      label: '低吸关注',
      range: `${stock.lowBuyLower.toFixed(2)} ~ ${stock.lowBuyUpper.toFixed(2)}`,
    },
    oversold: {
      label: '超跌关注',
      range: `< ${stock.lowBuyLower.toFixed(2)}`,
    },
    high_sell: {
      label: '高抛关注',
      range: `${stock.highSellLower.toFixed(2)} ~ ${stock.highSellUpper.toFixed(2)}`,
    },
    overbought: {
      label: '超涨关注',
      range: `> ${stock.highSellUpper.toFixed(2)}`,
    },
  };

  const now = Date.now();

  return {
    id: `${stock.fullCode}-${type}-${now}`,
    code: stock.code,
    name: stock.name,
    fullCode: stock.fullCode,
    type,
    typeLabel: typeConfig[type].label,
    price,
    changePercent: stock.changePercent,
    targetRange: typeConfig[type].range,
    timestamp: now,
    timestampStr: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
  };
}

// 获取市场状态
export function getMarketStatus(): MarketStatus {
  const now = new Date();
  const hours = now.getHours();
  const minutes = now.getMinutes();
  const totalMinutes = hours * 60 + minutes;

  if (totalMinutes < 9 * 60 + 25) return 'pre_open'; // 9:25前
  if (totalMinutes >= 9 * 60 + 30 && totalMinutes < 11 * 60 + 30) return 'trading'; // 上午交易
  if (totalMinutes >= 11 * 60 + 30 && totalMinutes < 13 * 60) return 'mid_break'; // 午间休市
  if (totalMinutes >= 13 * 60 && totalMinutes < 15 * 60) return 'trading'; // 下午交易
  return 'closed';
}

// 获取市场状态标签
export function getMarketStatusLabel(status: MarketStatus): string {
  const labels: Record<MarketStatus, string> = {
    pre_open: '集合竞价',
    trading: '交易中',
    mid_break: '午间休市',
    closed: '已收盘',
  };
  return labels[status];
}

// 格式化金额
export function formatAmountShort(amount: number): string {
  if (amount >= 1e8) return (amount / 1e8).toFixed(1) + '亿';
  if (amount >= 1e4) return (amount / 1e4).toFixed(0) + '万';
  return amount.toFixed(0);
}
