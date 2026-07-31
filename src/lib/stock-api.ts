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
export function generateMockFundamentals(code: string, name: string, industry?: string): Fundamentals {
  const seed = code.split('').reduce((s, c) => s + c.charCodeAt(0), 0);
  const industries = ['电子信息', '生物医药', '新能源', '金融服务', '房地产', '消费零售', '机械设备', '化工材料'];
  const finalIndustry = industry || industries[Math.floor(seededRandom(seed + 50) * industries.length)];
  const businessScopeMap: Record<string, string> = {
    '电子元器件': '公司主要从事显示器件、传感器及物联网解决方案的研发、制造与销售，核心产品包括半导体显示面板、柔性OLED等，广泛应用于电视、手机、车载等终端领域，是全球领先的显示器件供应商。',
    '白酒': '公司主要从事白酒产品的生产与销售，拥有多个知名品牌，产品覆盖高中低端市场，具备悠久的酿造历史和深厚的品牌文化积淀，在国内外市场享有盛誉。',
    '保险': '公司主营业务涵盖人寿保险、财产保险、养老保险、健康保险等综合性保险服务，同时布局银行、资产管理等金融业务，是国内领先的综合金融集团。',
    '新能源电池': '公司主要从事新能源汽车动力电池系统、储能系统的研发、生产和销售，核心技术包括高能量密度电池、CTP/CTC等，是全球领先的动力电池供应商。',
    '银行': '公司主营业务包括公司银行业务、零售银行业务、金融市场业务等，提供全方位的金融产品和服务，拥有广泛的客户基础和分销网络。',
    '家电': '公司主要从事家电产品的研发、生产和销售，产品涵盖空调、冰箱、洗衣机、厨电等多个品类，拥有完善的全球销售网络和智能制造能力。',
    '光伏': '公司主要从事光伏硅片、电池片、组件的研发、生产和销售，以及光伏电站的开发与运营，是全球领先的光伏产品制造商。',
    '电力': '公司主要从事水力发电、风力发电、光伏发电等清洁能源的投资、建设与运营，拥有多个大型水电站，是国内最大的电力上市公司之一。',
    '旅游零售': '公司主要从事免税商品零售业务，拥有覆盖全国主要机场和口岸的免税店网络，是国内最大的免税品零售商。',
    '新能源汽车': '公司主要从事新能源汽车及零部件的研发、生产和销售，涵盖乘用车、商用车等多个领域，在电池、电机、电控等核心技术上具备领先优势。',
    '证券': '公司主要从事证券经纪、投资银行、资产管理、自营投资等业务，拥有全牌照业务体系，是国内领先的综合证券公司。',
    '房地产': '公司主要从事房地产开发、物业服务、商业运营等业务，产品覆盖住宅、商业、办公等多种业态，在全国多个城市拥有项目布局。',
    '互联网金融': '公司主要从事互联网金融信息服务、证券投资咨询、基金销售等业务，旗下拥有知名财经门户网站和移动应用，是国内领先的金融科技公司。',
    '乳制品': '公司主要从事乳制品的研发、生产和销售，产品涵盖液态奶、奶粉、酸奶、冷饮等多个品类，拥有完整的产业链和全国性销售网络。',
    '医药': '公司主要从事创新药、仿制药的研发、生产和销售，在肿瘤、自身免疫、代谢等多个治疗领域拥有丰富的产品管线，是国内领先的医药企业。',
    '安防': '公司主要从事视频监控、智能安防、大数据服务等业务，核心产品包括摄像头、录像机、智能分析平台等，是全球领先的安防解决方案提供商。',
    '水泥建材': '公司主要从事水泥、混凝土、骨料等建材产品的生产与销售，拥有完整的产业链布局，是国内最大的水泥生产企业之一。',
    '养殖': '公司主要从事生猪养殖、饲料加工、屠宰加工等业务，采用现代化养殖模式，是国内最大的生猪养殖企业之一。',
    '有色金属': '公司主要从事有色金属矿产的勘探、开采、冶炼和加工，产品涵盖铜、金、锌等金属，是全球领先的有色金属矿业企业。',
    '自动化设备': '公司主要从事工业自动化控制产品的研发、生产和销售，核心产品包括变频器、伺服系统、PLC等，是国内领先的工业自动化解决方案提供商。',
    '消费电子': '公司主要从事消费电子精密零部件的研发、生产和销售，产品涵盖连接器、天线、声学模组等，是苹果等国际品牌的核心供应商。',
    '医药研发': '公司主要从事小分子药物、生物药的研发与生产外包服务，涵盖药物发现、临床前研究、临床试验等全流程，是全球领先的CRO/CDMO企业。',
    '通信': '公司主要从事通信网络运营、信息服务、数字内容等业务，拥有覆盖全国的通信网络和庞大的用户基础，是国内三大电信运营商之一。',
    '通信设备': '公司主要从事通信设备、网络解决方案的研发、生产和销售，在5G、光通信、核心网等领域具备领先技术，是全球领先的通信设备供应商。',
    '石油': '公司主要从事石油和天然气的勘探、开采、炼制和销售，拥有完整的油气产业链，是国内最大的油气生产和销售企业之一。',
    '石油化工': '公司主要从事石油化工产品的生产和销售，核心产品包括成品油、化工原料、合成树脂等，是国内最大的炼化企业之一。',
    '煤炭': '公司主要从事煤炭开采、洗选加工和销售，同时布局煤化工、发电等下游产业，是国内最大的煤炭生产企业之一。',
    '工程机械': '公司主要从事工程机械产品的研发、生产和销售，产品涵盖挖掘机、起重机、混凝土机械等，是全球领先的工程机械制造商。',
    '汽车': '公司主要从事汽车整车及零部件的研发、生产和销售，产品覆盖乘用车、商用车等多个领域，是国内最大的汽车制造商之一。',
    '人工智能': '公司主要从事智能语音、自然语言处理、计算机视觉等人工智能技术的研发与应用，是国内领先的人工智能企业。',
    '金融科技': '公司主要从事金融IT系统研发与解决方案提供，核心产品包括证券交易系统、基金管理系统等，是国内金融科技领域的龙头企业。',
    '医疗服务': '公司主要从事眼科医疗服务的投资与运营，拥有覆盖全国的眼科医院网络，是国内最大的眼科医疗服务机构。',
    '化工': '公司主要从事聚氨酯、石化、精细化工等产品的研发、生产和销售，是全球领先的聚氨酯生产企业。',
    '快递物流': '公司主要从事快递、快运、冷链、供应链等物流服务，拥有覆盖全国的物流网络和智能化分拣系统，是国内领先的快递物流企业。',
    '电子制造': '公司主要从事半导体显示、光伏、半导体材料等高科技产品的研发、生产和销售，拥有多项核心技术和专利。',
    '医疗器械': '公司主要从事医疗器械的研发、生产和销售，产品涵盖生命信息与支持、体外诊断、医学影像等多个领域，是国内领先的医疗器械企业。',
    '软件服务': '公司主要从事企业管理软件、云服务、大数据等产品的研发和销售，是国内领先的企业级软件和服务提供商。',
  };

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
    industry: finalIndustry,
    businessScope: businessScopeMap[finalIndustry] || `公司主要从事${finalIndustry}相关产品的研发、生产和销售，是行业内领先的企业之一。公司技术实力雄厚，产品覆盖多个领域，在国内外市场均有广泛布局。`,
    registrationDate: `20${String(Math.floor(seededRandom(seed + 90) * 20) + 5).padStart(2, '0')}-${String(Math.floor(seededRandom(seed + 91) * 12) + 1).padStart(2, '0')}-${String(Math.floor(seededRandom(seed + 92) * 28) + 1).padStart(2, '0')}`,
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

// 股票代码到行业映射（A股常见股票）
const STOCK_INDUSTRY_MAP: Record<string, string> = {
  SZ000725: '电子元器件',   // 京东方A
  SH600519: '白酒',         // 贵州茅台
  SH601318: '保险',         // 中国平安
  SZ000858: '白酒',         // 五粮液
  SZ300750: '新能源电池',   // 宁德时代
  SH600036: '银行',         // 招商银行
  SZ000001: '银行',         // 平安银行
  SZ000333: '家电',         // 美的集团
  SH601012: '光伏',         // 隆基绿能
  SH600900: '电力',         // 长江电力
  SH601888: '旅游零售',     // 中国中免
  SZ002594: '新能源汽车',   // 比亚迪
  SH600030: '证券',         // 中信证券
  SZ000002: '房地产',       // 万科A
  SZ300059: '互联网金融',   // 东方财富
  SH600887: '乳制品',       // 伊利股份
  SH600276: '医药',         // 恒瑞医药
  SZ002415: '安防',         // 海康威视
  SZ000651: '家电',         // 格力电器
  SH600585: '水泥建材',     // 海螺水泥
  SZ000568: '白酒',         // 泸州老窖
  SH600809: '白酒',         // 山西汾酒
  SZ002714: '养殖',         // 牧原股份
  SH601899: '有色金属',     // 紫金矿业
  SZ300124: '自动化设备',   // 汇川技术
  SH600438: '光伏',         // 通威股份
  SZ002475: '消费电子',     // 立讯精密
  SH603259: '医药研发',     // 药明康德
  SH600941: '通信',         // 中国移动
  SZ000063: '通信设备',     // 中兴通讯
  SH601857: '石油',         // 中国石油
  SH600028: '石油化工',     // 中国石化
  SH601088: '煤炭',         // 中国神华
  SH600690: '家电',         // 海尔智家
  SZ002304: '白酒',         // 洋河股份
  SH600031: '工程机械',     // 三一重工
  SH600104: '汽车',         // 上汽集团
  SZ002230: '人工智能',     // 科大讯飞
  SH600570: '金融科技',     // 恒生电子
  SZ300015: '医疗服务',     // 爱尔眼科
  SH600309: '化工',         // 万华化学
  SZ002352: '快递物流',     // 顺丰控股
  SH600000: '银行',         // 浦发银行
  SZ002142: '银行',         // 宁波银行
  SH600016: '银行',         // 民生银行
  SZ000100: '电子制造',     // TCL科技
  SH600050: '通信',         // 中国联通
  SZ300760: '医疗器械',     // 迈瑞医疗
  SH600588: '软件服务',     // 用友网络
  SZ300413: '新能源汽车',   // 芒果超媒
};

// 获取基本面数据
export async function getFundamentals(fullCode: string, stockName?: string): Promise<Fundamentals> {
  const stock = HOT_STOCKS.find(s => s.fullCode === fullCode);
  const name = stock?.name || stockName || fullCode;
  const industry = STOCK_INDUSTRY_MAP[fullCode] || undefined;
  return generateMockFundamentals(fullCode, name, industry);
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
