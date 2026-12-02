import type { KLineData, StockQuote, MarketOverview, Fundamentals, SearchResult } from '@/types/stock';
import { getRealKLine, getRealQuote, searchRealStock } from '@/lib/real-stock-api';
import { fetchMainBoardSnapshots } from '@/lib/market-snapshot';
import { fetchExternalText } from '@/lib/a-share';

export const HOT_STOCKS: SearchResult[] = [
  { code: '600519', fullCode: 'SH600519', name: '贵州茅台', market: 'SH' },
  { code: '600036', fullCode: 'SH600036', name: '招商银行', market: 'SH' },
  { code: '601318', fullCode: 'SH601318', name: '中国平安', market: 'SH' },
  { code: '000001', fullCode: 'SZ000001', name: '平安银行', market: 'SZ' },
  { code: '000002', fullCode: 'SZ000002', name: '万科A', market: 'SZ' },
];

export async function getStockQuote(code: string): Promise<StockQuote | null> {
  const quote = await getRealQuote(code);
  if (!quote) return null;
  return {
    code: quote.code, name: quote.name, price: quote.price, change: quote.change,
    changePercent: quote.changePercent, open: quote.open, high: quote.high, low: quote.low,
    preClose: quote.preClose, volume: quote.volume, amount: quote.amount,
    turnoverRate: quote.turnoverRate, pe: quote.pe, pb: quote.pb, marketCap: quote.marketCap,
    updateTime: quote.updateTime, market: quote.market,
  };
}

export async function getStockList(keyword?: string): Promise<SearchResult[]> {
  if (keyword?.trim()) return searchRealStock(keyword, true);
  const snapshots = await fetchMainBoardSnapshots(true);
  return snapshots.slice(0, 30).map((stock) => ({ code: stock.code, name: stock.name, market: stock.market, fullCode: stock.fullCode }));
}

export async function getKLine(code: string, period: 'day' | 'week' | 'month' = 'day', count = 120): Promise<KLineData[]> {
  const rows = await getRealKLine(code, period, count);
  return rows.map((row) => ({ date: row.date, open: row.open, close: row.close, high: row.high, low: row.low, volume: row.volume, amount: row.amount }));
}

export async function getFundamentals(code: string): Promise<Fundamentals> {
  const normalized = code.replace(/^(SH|SZ)/i, '');
  const [quote, html] = await Promise.all([
    getRealQuote(normalized),
    fetchExternalText(`https://vip.stock.finance.sina.com.cn/corp/go.php/vCI_CorpInfo/stockid/${normalized}.phtml`, { label: '新浪公司资料', headers: { Referer: 'https://finance.sina.com.cn/' } }, 'gb18030'),
  ]);
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ');
  const companyName = plain.match(/公司名称：\s*(.*?)\s*公司英文名称：/)?.[1]?.trim() || quote.name;
  const listingDate = plain.match(/上市日期：\s*(\d{4}-\d{1,2}-\d{1,2})/)?.[1];
  const businessScope = plain.match(/经营范围：\s*(.{2,1000}?)\s*公司来电/)?.[1]?.trim();
  return {
    companyName,
    registrationDate: listingDate,
    businessScope,
    totalShares: quote.price > 0 ? quote.marketCap / quote.price : undefined,
    floatShares: quote.price > 0 ? quote.floatMarketCap / quote.price : undefined,
    pe: quote.pe,
    pb: quote.pb,
    marketCap: quote.marketCap,
    financial: [],
  };
}

export async function getMarketOverview(): Promise<MarketOverview> {
  const snapshots = await fetchMainBoardSnapshots(true);
  let upCount = 0, downCount = 0, flatCount = 0, limitUpCount = 0, limitDownCount = 0, totalAmount = 0;
  for (const stock of snapshots) {
    if (stock.changePercent > 0) upCount += 1;
    else if (stock.changePercent < 0) downCount += 1;
    else flatCount += 1;
    if (stock.changePercent >= 9.8) limitUpCount += 1;
    if (stock.changePercent <= -9.8) limitDownCount += 1;
    totalAmount += stock.amount;
  }
  return {
    indices: [], upCount, downCount, flatCount, limitUpCount, limitDownCount, totalAmount,
    marketHeat: snapshots.length ? Math.round((upCount / snapshots.length) * 100) : 0,
  };
}

export async function searchStock(keyword: string): Promise<SearchResult[]> {
  return searchRealStock(keyword, true);
}
