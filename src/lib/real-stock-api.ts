import { fetchExternalJson, fetchExternalText, getErrorMessage, numeric, toEastmoneySecId } from '@/lib/a-share';
import type { SearchResult, StockPoolItem } from '@/types/stock';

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
  volume: number;
  amount: number;
  change: number;
  changePercent: number;
  turnoverRate: number;
  volumeRatio: number;
  pe: number;
  pb: number;
  marketCap: number;
  floatMarketCap: number;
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
  amount?: number;
  turnoverRate?: number;
}

export interface RealMinutePoint {
  time: string;
  price: number;
  volume: number;
  amount: number;
  avgPrice: number;
}

const MARKET_MAP: Record<string, string> = { SH: 'sh', SZ: 'sz', HK: 'hk', US: 'us', USA: 'us' };

function getTencentCode(fullCode: string): string {
  const upper = fullCode.toUpperCase();
  const prefix = Object.keys(MARKET_MAP).find((key) => upper.startsWith(key));
  if (prefix) return MARKET_MAP[prefix] + upper.slice(prefix.length);
  if (/^\d{6}$/.test(fullCode)) return `${fullCode.startsWith('6') || fullCode.startsWith('9') ? 'sh' : 'sz'}${fullCode}`;
  return fullCode.toLowerCase();
}

function detectMarket(fullCode: string): string {
  const upper = fullCode.toUpperCase();
  if (upper.startsWith('SH') || upper.startsWith('SZ') || upper.startsWith('HK')) return upper.slice(0, 2);
  if (upper.startsWith('US')) return 'US';
  return upper.startsWith('6') || upper.startsWith('9') ? 'SH' : 'SZ';
}

function formatTime(raw: string): string {
  if (!raw || raw.length < 14) return raw;
  return `${raw.slice(0, 4)}/${raw.slice(4, 6)}/${raw.slice(6, 8)} ${raw.slice(8, 10)}:${raw.slice(10, 12)}:${raw.slice(12, 14)}`;
}

export async function getRealQuote(code: string): Promise<RealQuoteData> {
  const tencentCode = getTencentCode(code);
  const text = await fetchExternalText(`${TENCENT_QUOTE_BASE}/q=${tencentCode}`, { label: '腾讯实时行情', timeoutMs: 6500 }, 'gbk');
  const match = text.match(/"(.+?)"/);
  if (!match) throw new Error('实时行情接口未返回有效数据');
  const fields = match[1].split('~');
  if (fields.length < 47 || !fields[1]) throw new Error('未找到该股票的真实行情');
  return {
    code: fields[2] || code,
    name: fields[1],
    price: numeric(fields[3]),
    preClose: numeric(fields[4]),
    open: numeric(fields[5]),
    volume: Math.round(numeric(fields[6]) * 100),
    amount: numeric(fields[37]) * 10000,
    change: numeric(fields[31]),
    changePercent: numeric(fields[32]),
    high: numeric(fields[33]),
    low: numeric(fields[34]),
    turnoverRate: numeric(fields[38]),
    volumeRatio: numeric(fields[49]),
    pe: numeric(fields[39]),
    pb: numeric(fields[46]),
    marketCap: numeric(fields[45]) * 100000000,
    floatMarketCap: numeric(fields[44]) * 100000000,
    updateTime: formatTime(fields[30] || ''),
    market: detectMarket(code),
  };
}

interface TencentKlineResponse {
  code: number;
  msg?: string;
  data?: Record<string, Record<string, string[][] | undefined>>;
}

interface SinaKLineRow { day: string; open: string; high: string; low: string; close: string; volume: string }

async function getSinaKLine(code: string, period: 'day' | 'week' | 'month', count: number): Promise<RealKLinePoint[]> {
  const symbol = getTencentCode(code);
  const requested = period === 'day' ? count : period === 'week' ? count * 5 : count * 23;
  const url = `https://quotes.sina.cn/cn/api/jsonp_v2.php/var%20_kline=/CN_MarketDataService.getKLineData?symbol=${symbol}&scale=240&ma=no&datalen=${Math.min(1023, requested)}`;
  const text = await fetchExternalText(url, { timeoutMs: 10_000, retries: 1 });
  const start = text.indexOf('([');
  const end = text.lastIndexOf('])');
  if (start < 0 || end < 0) throw new Error('新浪K线返回格式异常');
  const rows = JSON.parse(text.slice(start + 1, end + 1)) as SinaKLineRow[];
  const daily: RealKLinePoint[] = rows.map((row) => ({ date: row.day, open: Number(row.open), close: Number(row.close), high: Number(row.high), low: Number(row.low), volume: Number(row.volume), amount: 0 }));
  if (period === 'day') return daily.slice(-count);
  const groups = new Map<string, RealKLinePoint[]>();
  for (const row of daily) {
    let key = row.date.slice(0, 7);
    if (period === 'week') {
      const date = new Date(`${row.date}T12:00:00Z`);
      const offset = date.getUTCDay() === 0 ? 6 : date.getUTCDay() - 1;
      date.setUTCDate(date.getUTCDate() - offset);
      key = date.toISOString().slice(0, 10);
    }
    const group = groups.get(key) || [];
    group.push(row);
    groups.set(key, group);
  }
  return Array.from(groups.values()).map((group) => ({ date: group[group.length - 1].date, open: group[0].open, close: group[group.length - 1].close, high: Math.max(...group.map((row) => row.high)), low: Math.min(...group.map((row) => row.low)), volume: group.reduce((sum, row) => sum + row.volume, 0), amount: 0 })).slice(-count);
}

export async function getRealKLine(code: string, period: 'day' | 'week' | 'month' = 'day', count = 120, throttle = true): Promise<RealKLinePoint[]> {
  const tencentCode = getTencentCode(code);
  try {
    const json = await fetchExternalJson<TencentKlineResponse>(`${TENCENT_KLINE_BASE}?param=${tencentCode},${period},,,${count},qfq`, { label: '腾讯历史K线', throttle });
    if (json.code !== 0 || !json.data?.[tencentCode]) throw new Error(json.msg || '历史K线接口未返回有效数据');
    const stockData = json.data[tencentCode];
    const rows = stockData[`qfq${period}`] || stockData[period] || [];
    if (!rows.length) throw new Error('未找到该股票的历史K线数据');
    return rows.map((item) => ({
      date: item[0], open: numeric(item[1]), close: numeric(item[2]), high: numeric(item[3] || item[1]),
      low: numeric(item[4] || item[1]), volume: numeric(item[5]) * 100, amount: numeric(item[8]) * 10000,
    }));
  } catch {
    return getSinaKLine(code, period, count);
  }
}

export function toStockPoolItem(quote: RealQuoteData): StockPoolItem {
  return {
    code: quote.code, name: quote.name, market: quote.market,
    fullCode: `${quote.market}${quote.code}`,
    price: quote.price, change: quote.change, changePercent: quote.changePercent,
    preClose: quote.preClose, todayHigh: quote.high, todayLow: quote.low, todayOpen: quote.open,
    todayAmount: quote.amount, turnoverRate: quote.turnoverRate,
    vwap: quote.volume > 0 ? quote.amount / quote.volume : 0,
    updateTime: quote.updateTime, themes: [],
  };
}

interface TencentMinuteResponse {
  data?: Record<string, {
    data?: { data?: string[] };
    qt?: Record<string, string[]>;
  }>;
}

export async function getRealMinuteData(code: string): Promise<RealMinutePoint[]> {
  const symbol = getTencentCode(code);
  const json = await fetchExternalJson<TencentMinuteResponse>(
    `https://ifzq.gtimg.cn/appstock/app/minute/query?code=${symbol}`,
    { label: '腾讯分时行情' },
  );
  const stock = json.data?.[symbol];
  const points = stock?.data?.data;
  if (!points?.length) throw new Error('分时行情暂无数据，请确认股票代码和交易日期');
  return points.map((row) => {
    const [time, price, lots, amount] = row.trim().split(/\s+/);
    return {
      time: `${time.slice(0, 2)}:${time.slice(2)}`,
      price: numeric(price),
      volume: numeric(lots) * 100,
      amount: numeric(amount),
      avgPrice: numeric(amount) / Math.max(1, numeric(lots) * 100),
    };
  }).filter((point) => point.price > 0);
}

function decodeUnicodeName(value: string): string {
  try {
    return value.replace(/\\u([0-9a-fA-F]{4})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  } catch {
    return value;
  }
}

export async function searchRealStock(keyword: string, mainBoardOnly = true) {
  const kw = keyword.trim();
  if (!kw) return [];
  const text = await fetchExternalText(`https://smartbox.gtimg.cn/s3/?v=2&q=${encodeURIComponent(kw)}&t=all`, { label: '腾讯股票搜索' }, 'gbk');
  const match = text.match(/v_hint="([^"]*)"/);
  if (!match?.[1]) return [];
  const results: Array<{ code: string; name: string; market: string; fullCode: string }> = [];
  for (const item of match[1].split('^').filter(Boolean)) {
    const parts = item.split('~');
    if (parts.length < 5) continue;
    const marketCode = parts[0];
    const market = marketCode === 'sh' ? 'SH' : marketCode === 'sz' ? 'SZ' : marketCode === 'hk' ? 'HK' : marketCode === 'us' ? 'US' : '';
    if (!market) continue;
    const code = parts[1];
    const name = decodeUnicodeName(parts[2]);
    const isMain = /^(600|601|603|605|000|001|002|003)/.test(code) && !/(?:\*?ST|退)/i.test(name);
    const isEtf = /^(51|15|58)\d{4}$/.test(code);
    if (mainBoardOnly && !isMain && !isEtf) continue;
    results.push({ code, name, market, fullCode: market + code });
    if (results.length >= 20) break;
  }
  return results;
}

export async function getRealMarketOverview() {
  const definitions = [
    { code: 'SH000001', name: '上证指数' }, { code: 'SZ399001', name: '深证成指' },
    { code: 'SZ399006', name: '创业板指' }, { code: 'SH000300', name: '沪深300' },
  ];
  const indices = [];
  for (const definition of definitions) {
    const quote = await getRealQuote(definition.code);
    if (!quote) throw new Error(`${definition.name}行情暂不可用`);
    indices.push({ code: quote.code, name: quote.name, price: quote.price, change: quote.change, changePercent: quote.changePercent, volume: quote.volume, amount: quote.amount, market: quote.market });
  }
  return { indices };
}

export function describeRealDataError(error: unknown): string {
  return getErrorMessage(error);
}
