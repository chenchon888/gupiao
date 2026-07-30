import type { StockQuote, KLineData, KLinePeriod, Fundamentals, MarketOverview, SearchResult } from '@/types/stock';

// 市场前缀映射
const MARKET_PREFIX: Record<string, string> = {
  SH: 'sh',
  SZ: 'sz',
  HK: 'hk',
  US: 'gb_',
};

// 生成模拟数据的工具函数
function seededRandom(seed: number): number {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

// 真实行情基准价映射（与A股/HK/美股真实价格量级对齐）
const BASE_PRICE_MAP: Record<string, number> = {
  SH600519: 1680,   // 贵州茅台
  SH601318: 48,     // 中国平安
  SZ000858: 145,    // 五粮液
  SZ300750: 195,    // 宁德时代
  SH600036: 35,     // 招商银行
  SZ000001: 11,     // 平安银行
  SZ000333: 72,     // 美的集团
  SH601012: 18,     // 隆基绿能
  SH600900: 28,     // 长江电力
  SH601888: 85,     // 中国中免
  SZ002594: 265,    // 比亚迪
  SH600030: 22,     // 中信证券
  HK00700: 380,     // 腾讯控股（港元）
  HK09988: 82,      // 阿里巴巴-W（港元）
  USAAPL: 195,      // Apple（美元）
  USTSLA: 245,      // Tesla（美元）
  // 指数
  SH000001: 3050,   // 上证指数
  SZ399001: 9500,   // 深证成指
  SZ399006: 1920,   // 创业板指
  SH000300: 3580,   // 沪深300
  SH000016: 2680,   // 上证50
  HKHSI: 17200,     // 恒生指数
  USDJI: 39500,     // 道琼斯
  USIXIC: 15800,    // 纳斯达克
};

// 获取股票基准价
function getBasePrice(code: string): number {
  if (BASE_PRICE_MAP[code]) return BASE_PRICE_MAP[code];
  const seed = code.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  // 默认A股价格区间 5-80元
  if (code.startsWith('SH') || code.startsWith('SZ')) {
    return 5 + seededRandom(seed) * 75;
  }
  // 港股价格区间 2-200港元
  if (code.startsWith('HK')) {
    return 2 + seededRandom(seed) * 200;
  }
  // 美股价格区间 10-300美元
  return 10 + seededRandom(seed) * 290;
}

// 生成模拟K线数据
export function generateMockKLine(code: string, period: KLinePeriod, count: number): KLineData[] {
  const data: KLineData[] = [];
  const seed = code.split('').reduce((s, c) => s + c.charCodeAt(0), 0);

  let basePrice = getBasePrice(code);
  // 让K线的起点价格比现价低一些，形成上涨趋势
  const startFactor = 0.7 + seededRandom(seed + 99) * 0.4; // 0.7 ~ 1.1 范围
  basePrice = basePrice * startFactor;
  const volatility = 0.018 + seededRandom(seed + 1) * 0.025;

  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;

  for (let i = count - 1; i >= 0; i--) {
    const date = new Date(now.getTime() - i * dayMs);
    const daySeed = seed + i;

    // 跳过周末
    if (date.getDay() === 0 || date.getDay() === 6) continue;

    const change = (seededRandom(daySeed) - 0.48) * volatility * basePrice;
    const open = basePrice;
    const close = basePrice + change;
    const high = Math.max(open, close) * (1 + seededRandom(daySeed + 1) * 0.015);
    const low = Math.min(open, close) * (1 - seededRandom(daySeed + 2) * 0.015);
    const volume = Math.floor((1000000 + seededRandom(daySeed + 3) * 5000000) * (0.8 + Math.abs(change) / basePrice * 10));
    const amount = volume * (open + close) / 2;

    data.push({
      date: date.toISOString().split('T')[0],
      open: Number(open.toFixed(2)),
      close: Number(close.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      volume,
      amount,
    });

    basePrice = close;
  }

  return data.slice(-count);
}

// 生成模拟行情数据
export function generateMockQuote(code: string, name: string, market: string): StockQuote {
  const seed = code.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  const basePrice = getBasePrice(code);
  const changePercent = (seededRandom(seed + 10) - 0.48) * 6;
  const change = basePrice * changePercent / 100;
  const preClose = basePrice - change;
  const open = preClose * (1 + (seededRandom(seed + 11) - 0.5) * 0.02);
  const high = Math.max(basePrice, open) * (1 + seededRandom(seed + 12) * 0.015);
  const low = Math.min(basePrice, open) * (1 - seededRandom(seed + 13) * 0.015);
  // 成交量和成交额与股价挂钩：高价股成交量相对少、成交额相对大
  const baseVolume = 2_000_000 + seededRandom(seed + 14) * 8_000_000;
  const volume = Math.floor(baseVolume * Math.min(100 / basePrice, 20));
  const amount = volume * (open + basePrice) / 2;
  const turnoverRate = 0.3 + seededRandom(seed + 15) * 4;
  const pe = 8 + seededRandom(seed + 16) * 50;
  const pb = 0.8 + seededRandom(seed + 17) * 8;

  // 真实总股本映射（亿股），不在映射中的按价格反比估算
  const SHARES_MAP: Record<string, number> = {
    SH600519: 12.56,   // 贵州茅台 约12.56亿股
    SZ000858: 38.82,   // 五粮液 约38.82亿股
    SZ300750: 24.46,   // 宁德时代 约24.46亿股
    SZ002594: 29.11,   // 比亚迪 约29.11亿股
    SH601318: 182.8,   // 中国平安 约182.8亿股
    SH600036: 252.2,   // 招商银行 约252.2亿股
    SZ000001: 194.1,   // 平安银行 约194.1亿股
    SZ000333: 69.6,    // 美的集团 约69.6亿股
    SH601012: 75.9,    // 隆基绿能 约75.9亿股
    SH600900: 227.6,   // 长江电力 约227.6亿股
    SH601888: 19.5,    // 中国中免 约19.5亿股
    SH600030: 148.2,   // 中信证券 约148.2亿股
  };
  let totalShares: number;
  if (SHARES_MAP[code]) {
    totalShares = SHARES_MAP[code] * 1e8;
  } else if (code.startsWith('SH') || code.startsWith('SZ')) {
    // A股：股价越高通常盘子越小，用价格反比估算
    totalShares = (5 + 500 * Math.min(100 / basePrice, 5)) * 1e8;
  } else if (code.startsWith('HK')) {
    totalShares = (10 + 200 * Math.min(100 / basePrice, 3)) * 1e8;
  } else {
    totalShares = (500 + 3000 * Math.min(100 / basePrice, 2)) * 1e6;
  }
  const marketCap = basePrice * totalShares;

  // code 字段返回不带市场前缀的代码
  const pureCode = code.replace(/^(SH|SZ|HK|US)/, '');

  return {
    code: pureCode,
    name,
    price: Number(basePrice.toFixed(2)),
    change: Number(change.toFixed(2)),
    changePercent: Number(changePercent.toFixed(2)),
    open: Number(open.toFixed(2)),
    high: Number(high.toFixed(2)),
    low: Number(low.toFixed(2)),
    preClose: Number(preClose.toFixed(2)),
    volume,
    amount,
    turnoverRate: Number(turnoverRate.toFixed(2)),
    pe: Number(pe.toFixed(2)),
    pb: Number(pb.toFixed(2)),
    marketCap: Math.floor(marketCap),
    updateTime: new Date().toLocaleString('zh-CN'),
    market,
  };
}

// 生成模拟基本面数据
export function generateMockFundamentals(code: string, name: string): Fundamentals {
  const seed = code.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  const industries = ['电子信息', '生物医药', '新能源', '金融服务', '房地产', '消费零售', '机械设备', '化工材料'];
  const industry = industries[Math.floor(seededRandom(seed + 50) * industries.length)];

  const financial = [];
  const years = ['2023年报', '2024一季报', '2024中报', '2024三季报', '2024年报', '2025一季报'];
  let baseRevenue = 100 + seededRandom(seed + 51) * 500;
  let baseProfit = 10 + seededRandom(seed + 52) * 50;

  for (let i = 0; i < years.length; i++) {
    const growth = 1 + (seededRandom(seed + 53 + i) - 0.45) * 0.3;
    baseRevenue *= growth;
    baseProfit *= growth * (0.9 + seededRandom(seed + 60 + i) * 0.3);

    financial.push({
      totalRevenue: baseRevenue * 1e8,
      netProfit: baseProfit * 1e8,
      eps: Number((baseProfit / 10).toFixed(2)),
      roe: Number((5 + seededRandom(seed + 65 + i) * 15).toFixed(2)),
      grossMargin: Number((20 + seededRandom(seed + 70 + i) * 40).toFixed(2)),
      netMargin: Number((5 + seededRandom(seed + 75 + i) * 20).toFixed(2)),
      revenueGrowth: Number(((growth - 1) * 100).toFixed(2)),
      profitGrowth: Number(((growth - 1 + (seededRandom(seed + 80 + i) - 0.5) * 0.1) * 100).toFixed(2)),
      reportDate: years[i],
    });
  }

  return {
    companyName: name,
    industry,
    businessScope: `公司主要从事${industry}相关产品的研发、生产和销售，是行业内领先的企业之一。公司技术实力雄厚，产品覆盖多个领域，在国内外市场均有广泛布局。`,
    registrationDate: `20${Math.floor(seededRandom(seed + 90) * 20) + 5}-${String(Math.floor(seededRandom(seed + 91) * 12) + 1).padStart(2, '0')}-${String(Math.floor(seededRandom(seed + 92) * 28) + 1).padStart(2, '0')}`,
    totalShares: Math.floor((5 + seededRandom(seed + 93) * 100) * 1e8),
    floatShares: Math.floor((3 + seededRandom(seed + 94) * 80) * 1e8),
    pe: Number((10 + seededRandom(seed + 95) * 40).toFixed(2)),
    pb: Number((1 + seededRandom(seed + 96) * 5).toFixed(2)),
    marketCap: Math.floor((50 + seededRandom(seed + 97) * 500) * 1e8),
    financial: financial.reverse(),
  };
}

// 热门股票列表
export const HOT_STOCKS: SearchResult[] = [
  { code: '600519', name: '贵州茅台', market: 'SH', fullCode: 'SH600519' },
  { code: '601318', name: '中国平安', market: 'SH', fullCode: 'SH601318' },
  { code: '000858', name: '五粮液', market: 'SZ', fullCode: 'SZ000858' },
  { code: '300750', name: '宁德时代', market: 'SZ', fullCode: 'SZ300750' },
  { code: '600036', name: '招商银行', market: 'SH', fullCode: 'SH600036' },
  { code: '000001', name: '平安银行', market: 'SZ', fullCode: 'SZ000001' },
  { code: '000333', name: '美的集团', market: 'SZ', fullCode: 'SZ000333' },
  { code: '601012', name: '隆基绿能', market: 'SH', fullCode: 'SH601012' },
  { code: '600900', name: '长江电力', market: 'SH', fullCode: 'SH600900' },
  { code: '601888', name: '中国中免', market: 'SH', fullCode: 'SH601888' },
  { code: '002594', name: '比亚迪', market: 'SZ', fullCode: 'SZ002594' },
  { code: '600030', name: '中信证券', market: 'SH', fullCode: 'SH600030' },
  { code: '00700', name: '腾讯控股', market: 'HK', fullCode: 'HK00700' },
  { code: '09988', name: '阿里巴巴-W', market: 'HK', fullCode: 'HK09988' },
  { code: 'AAPL', name: 'Apple Inc.', market: 'US', fullCode: 'USAAPL' },
  { code: 'TSLA', name: 'Tesla Inc.', market: 'US', fullCode: 'USTSLA' },
];

// 大盘指数
export const MARKET_INDICES = [
  { code: '000001', name: '上证指数', market: 'SH', fullCode: 'SH000001' },
  { code: '399001', name: '深证成指', market: 'SZ', fullCode: 'SZ399001' },
  { code: '399006', name: '创业板指', market: 'SZ', fullCode: 'SZ399006' },
  { code: '000300', name: '沪深300', market: 'SH', fullCode: 'SH000300' },
  { code: '000016', name: '上证50', market: 'SH', fullCode: 'SH000016' },
  { code: 'HSI', name: '恒生指数', market: 'HK', fullCode: 'HKHSI' },
  { code: 'DJI', name: '道琼斯', market: 'US', fullCode: 'USDJI' },
  { code: 'IXIC', name: '纳斯达克', market: 'US', fullCode: 'USIXIC' },
];

// 搜索股票
export async function searchStock(keyword: string): Promise<SearchResult[]> {
  // 使用模拟数据
  if (!keyword || keyword.trim() === '') {
    return HOT_STOCKS.slice(0, 10);
  }

  const kw = keyword.toLowerCase();
  return HOT_STOCKS.filter(
    s => s.code.toLowerCase().includes(kw) || s.name.toLowerCase().includes(kw)
  );
}

// 获取股票行情
export async function getStockQuote(fullCode: string): Promise<StockQuote> {
  const stock = HOT_STOCKS.find(s => s.fullCode === fullCode) ||
    [...HOT_STOCKS, ...MARKET_INDICES].find(s => s.fullCode === fullCode);

  if (!stock) {
    // 生成一个模拟的
    const market = fullCode.slice(0, 2);
    const code = fullCode.slice(2);
    return generateMockQuote(fullCode, fullCode, market);
  }

  return generateMockQuote(fullCode, stock.name, stock.market);
}

// 获取K线数据
export async function getKLine(fullCode: string, period: KLinePeriod): Promise<KLineData[]> {
  const counts: Record<KLinePeriod, number> = {
    day: 120,
    week: 100,
    month: 60,
  };
  return generateMockKLine(fullCode, period, counts[period]);
}

// 获取基本面数据
export async function getFundamentals(fullCode: string, stockName?: string): Promise<Fundamentals> {
  const stock = HOT_STOCKS.find(s => s.fullCode === fullCode);
  const name = stock?.name || stockName || fullCode;
  return generateMockFundamentals(fullCode, name);
}

// 获取市场概览
export async function getMarketOverview(): Promise<MarketOverview> {
  const indices = await Promise.all(
    MARKET_INDICES.slice(0, 4).map(idx => getStockQuote(idx.fullCode))
  );

  return {
    indices: indices.map(q => ({
      code: q.code,
      name: q.name,
      price: q.price,
      change: q.change,
      changePercent: q.changePercent,
      volume: q.volume,
      amount: q.amount,
      market: q.market,
    })),
    upCount: 2156,
    downCount: 2847,
    flatCount: 213,
    limitUpCount: 45,
    limitDownCount: 12,
    totalAmount: 8560 * 1e8,
    marketHeat: 62,
  };
}
