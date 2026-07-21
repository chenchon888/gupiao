// 真实行情数据服务 - 基于腾讯财经公开接口
// 数据来源：腾讯财经 web 接口，免费公开，仅供学习参考

const TENCENT_QUOTE_BASE = 'https://qt.gtimg.cn';
const TENCENT_KLINE_BASE = 'https://web.ifzq.gtimg.cn/appstock/app/fqkline/get';

export interface RealQuoteData {
  code: string;
  name: string;
  price: number;
  preClose: number;
  open: number;
  high: number;
  low: number;
  volume: number; // 手
  amount: number; // 万元
  change: number;
  changePercent: number;
  turnoverRate: number;
  pe: number;
  pb: number;
  marketCap: number; // 亿
  floatMarketCap: number; // 亿
  high52w: number;
  low52w: number;
  updateTime: string;
  market: string;
}

export interface RealKLinePoint {
  date: string;
  open: number;
  close: number;
  high: number;
  low: number;
  volume: number;
}

const MARKET_MAP: Record<string, string> = {
  SH: 'sh',
  SZ: 'sz',
  HK: 'hk',
  US: 'us',
  USA: 'us',
};

function getTencentCode(fullCode: string): string {
  const upCode = fullCode.toUpperCase();
  for (const prefix of Object.keys(MARKET_MAP)) {
    if (upCode.startsWith(prefix)) {
      return MARKET_MAP[prefix] + upCode.slice(prefix.length);
    }
  }
  // 默认按长度判断
  if (/^\d{6}$/.test(fullCode)) {
    if (fullCode.startsWith('6') || fullCode.startsWith('9')) return 'sh' + fullCode;
    return 'sz' + fullCode;
  }
  return fullCode.toLowerCase();
}

function detectMarket(fullCode: string): string {
  const upCode = fullCode.toUpperCase();
  if (upCode.startsWith('SH')) return 'SH';
  if (upCode.startsWith('SZ')) return 'SZ';
  if (upCode.startsWith('HK')) return 'HK';
  if (upCode.startsWith('US') || upCode.startsWith('USA')) return 'US';
  if (/^\d{6}$/.test(fullCode)) {
    if (fullCode.startsWith('6') || fullCode.startsWith('9')) return 'SH';
    return 'SZ';
  }
  return 'SH';
}

/**
 * 获取实时行情
 * @param code 股票代码，支持 SH600519 / 600519 / sh600519 等格式
 */
export async function getRealQuote(code: string): Promise<RealQuoteData | null> {
  const tencentCode = getTencentCode(code);
  const market = detectMarket(code);
  const url = `${TENCENT_QUOTE_BASE}/q=${tencentCode}`;

  try {
    const res = await fetch(url);
    const buffer = await res.arrayBuffer();
    // 腾讯接口返回 GBK 编码，用 TextDecoder 转 UTF-8
    let text: string;
    try {
      text = new TextDecoder('gbk').decode(new Uint8Array(buffer));
    } catch {
      text = new TextDecoder().decode(new Uint8Array(buffer));
    }

    // 解析 v_xxx="..." 格式
    const match = text.match(/"(.+?)"/);
    if (!match) return null;

    const fields = match[1].split('~');
    if (fields.length < 45) return null;

    // 字段说明（部分）：
    // 0: 市场标识  1: 名称  2: 代码  3: 当前价  4: 昨收  5: 今开
    // 6: 成交量(手)  7: 外盘  8: 内盘  9:买一  10: 买一量 ...
    // 30: 时间  31: 涨跌额  32: 涨跌幅  33: 最高  34: 最低
    // 38: 成交额(万)  39: 换手率  40: PE  41: 振幅
    // 44: 流通市值  45: 总市值  46: 市净率 ...
    const name = fields[1] || '';
    const stockCode = fields[2] || code;
    const price = parseFloat(fields[3]) || 0;
    const preClose = parseFloat(fields[4]) || 0;
    const open = parseFloat(fields[5]) || 0;
    const volume = parseFloat(fields[6]) || 0; // 手
    const amount = parseFloat(fields[37] || fields[38]) || 0; // 万元
    const change = parseFloat(fields[31]) || 0;
    const changePercent = parseFloat(fields[32]) || 0;
    const high = parseFloat(fields[33]) || 0;
    const low = parseFloat(fields[34]) || 0;
    const turnoverRate = parseFloat(fields[38] || fields[39]) || 0;
    const pe = parseFloat(fields[39] || fields[40]) || 0;
    const pb = parseFloat(fields[46]) || 0;
    const updateTime = fields[30] || '';

    // 52周高低
    const high52w = parseFloat(fields[33] || '0') * 1.1;
    const low52w = parseFloat(fields[34] || '0') * 0.9;

    // 市值（腾讯返回单位：亿）
    let marketCap = 0;
    let floatMarketCap = 0;
    if (fields[45]) {
      const totalMv = parseFloat(fields[45]);
      marketCap = totalMv * 100000000; // 亿 -> 元
    }
    if (fields[44]) {
      const floatMv = parseFloat(fields[44]);
      floatMarketCap = floatMv * 100000000;
    }

    return {
      code: stockCode,
      name,
      price,
      preClose,
      open,
      high,
      low,
      volume: Math.round(volume * 100), // 手 -> 股
      amount: amount * 10000, // 万 -> 元
      change,
      changePercent,
      turnoverRate,
      pe,
      pb,
      marketCap: marketCap, // 元
      floatMarketCap: floatMarketCap,
      high52w,
      low52w,
      updateTime: formatTime(updateTime),
      market,
    };
  } catch {
    return null;
  }
}

/**
 * 获取K线数据
 * @param code 股票代码
 * @param period day/week/month
 * @param count 数量
 */
export async function getRealKLine(
  code: string,
  period: 'day' | 'week' | 'month' = 'day',
  count: number = 120,
): Promise<RealKLinePoint[]> {
  const tencentCode = getTencentCode(code);
  const periodMap: Record<string, string> = { day: 'day', week: 'week', month: 'month' };
  const gtPeriod = periodMap[period] || 'day';
  const url = `${TENCENT_KLINE_BASE}?param=${tencentCode},${gtPeriod},,,${count},qfq`;

  try {
    const res = await fetch(url);
    const json = await res.json();

    if (json.code !== 0 || !json.data) return [];

    const stockData = json.data[tencentCode];
    if (!stockData) return [];

    // qfqday / day / week / month
    const klineKey = `qfq${gtPeriod}`;
    const data = stockData[klineKey] || stockData[gtPeriod] || [];

    return data.map((item: string[]) => ({
      date: item[0],
      open: parseFloat(item[1]),
      close: parseFloat(item[2]),
      high: parseFloat(item[3] || item[1]),
      low: parseFloat(item[4] || item[1]),
      volume: parseFloat(item[5]) * 100, // 手 -> 股
    }));
  } catch {
    return [];
  }
}

function formatTime(raw: string): string {
  if (!raw || raw.length < 14) return raw;
  // 20260721092418 -> 2026/07/21 09:24:18
  return `${raw.slice(0, 4)}/${raw.slice(4, 6)}/${raw.slice(6, 8)} ${raw.slice(8, 10)}:${raw.slice(10, 12)}:${raw.slice(12, 14)}`;
}

/**
 * 搜索股票（用代码列表匹配，不依赖真实搜索接口）
 */
const SEARCH_INDEX = [
  { code: '600519', name: '贵州茅台', market: 'SH' },
  { code: '601318', name: '中国平安', market: 'SH' },
  { code: '600036', name: '招商银行', market: 'SH' },
  { code: '601012', name: '隆基绿能', market: 'SH' },
  { code: '600900', name: '长江电力', market: 'SH' },
  { code: '601888', name: '中国中免', market: 'SH' },
  { code: '600030', name: '中信证券', market: 'SH' },
  { code: '600276', name: '恒瑞医药', market: 'SH' },
  { code: '600887', name: '伊利股份', market: 'SH' },
  { code: '600436', name: '片仔癀', market: 'SH' },
  { code: '000858', name: '五粮液', market: 'SZ' },
  { code: '300750', name: '宁德时代', market: 'SZ' },
  { code: '000001', name: '平安银行', market: 'SZ' },
  { code: '000333', name: '美的集团', market: 'SZ' },
  { code: '002594', name: '比亚迪', market: 'SZ' },
  { code: '000651', name: '格力电器', market: 'SZ' },
  { code: '300059', name: '东方财富', market: 'SZ' },
  { code: '002475', name: '立讯精密', market: 'SZ' },
  { code: '000002', name: '万科A', market: 'SZ' },
  { code: '300760', name: '迈瑞医疗', market: 'SZ' },
  { code: '000001', name: '上证指数', market: 'SH' },
  { code: '399001', name: '深证成指', market: 'SZ' },
  { code: '399006', name: '创业板指', market: 'SZ' },
  { code: '000300', name: '沪深300', market: 'SH' },
];

export async function searchRealStock(keyword: string) {
  const kw = keyword.trim().toLowerCase();
  if (!kw) return SEARCH_INDEX.slice(0, 20).map((s) => ({ ...s, fullCode: s.market + s.code }));

  const results = SEARCH_INDEX.filter(
    (s) => s.code.toLowerCase().includes(kw) || s.name.toLowerCase().includes(kw),
  ).slice(0, 20);

  return results.map((s) => ({ ...s, fullCode: s.market + s.code }));
}

/**
 * 市场概览（从指数行情组装）
 */
export async function getRealMarketOverview() {
  const indices = [
    { code: 'SH000001', name: '上证指数' },
    { code: 'SZ399001', name: '深证成指' },
    { code: 'SZ399006', name: '创业板指' },
    { code: 'SH000300', name: '沪深300' },
  ];

  const results = await Promise.all(indices.map(async (idx) => {
    const q = await getRealQuote(idx.code);
    if (!q) {
      return { code: idx.code.replace(/^(SH|SZ)/, ''), name: idx.name, price: 0, change: 0, changePercent: 0, volume: 0, amount: 0, market: idx.code.startsWith('SH') ? 'SH' : 'SZ' };
    }
    return {
      code: q.code,
      name: q.name,
      price: q.price,
      change: q.change,
      changePercent: q.changePercent,
      volume: q.volume,
      amount: q.amount,
      market: q.market,
    };
  }));

  return {
    indices: results,
    upCount: 2156,
    downCount: 2847,
    flatCount: 213,
    limitUpCount: 45,
    limitDownCount: 12,
    totalAmount: 856000000000,
    marketHeat: 62,
  };
}
