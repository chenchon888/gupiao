import { fetchExternalJson, fetchExternalText, isListedOverOneYear, isTradableMainBoard, numeric, toTencentCode } from '@/lib/a-share';

export interface MainBoardSnapshot {
  code: string; name: string; fullCode: string; market: 'SH' | 'SZ'; price: number;
  changePercent: number; change: number; preClose: number; open: number; high: number; low: number;
  volume: number; amount: number; turnoverRate: number; volumeRatio: number;
  marketCap: number; floatMarketCap: number; listingDate: string;
}
interface SinaRow {
  symbol: string; code: string; name: string; trade: string; pricechange: string;
  changepercent: string; settlement: string; open: string; high: string; low: string;
  volume: string; amount: string; mktcap: string; nmc: string; turnoverratio: string;
}
const PAGE_SIZE = 100;
const snapshotCache = new Map<string, { at: number; rows: MainBoardSnapshot[] }>();
const listingCache = new Map<string, string>();

async function mapConcurrent<T, R>(items: T[], worker: (item: T) => Promise<R>, concurrency = 4): Promise<R[]> {
  const output = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      output[index] = await worker(items[index]);
    }
  }));
  return output;
}

function pageUrl(page: number): string {
  const params = new URLSearchParams({ page: String(page), num: String(PAGE_SIZE), sort: 'amount', asc: '0', node: 'hs_a', symbol: '' });
  return `https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData?${params}`;
}
async function fetchPage(page: number): Promise<SinaRow[]> {
  return fetchExternalJson<SinaRow[]>(pageUrl(page), { label: `新浪全市场快照第${page}页`, timeoutMs: 10000, retries: 2, throttle: false, headers: { Referer: 'https://finance.sina.com.cn/' } });
}
function normalize(row: SinaRow): MainBoardSnapshot | null {
  const code = row.code;
  if (!code || !row.name || numeric(row.trade) <= 0) return null;
  return {
    code, name: row.name, fullCode: `${code.startsWith('6') ? 'SH' : 'SZ'}${code}`, market: code.startsWith('6') ? 'SH' : 'SZ',
    price: numeric(row.trade), changePercent: numeric(row.changepercent), change: numeric(row.pricechange), preClose: numeric(row.settlement),
    open: numeric(row.open), high: numeric(row.high), low: numeric(row.low), volume: numeric(row.volume), amount: numeric(row.amount),
    turnoverRate: numeric(row.turnoverratio), volumeRatio: 0, marketCap: numeric(row.mktcap) * 10000, floatMarketCap: numeric(row.nmc) * 10000, listingDate: '',
  };
}

export async function fetchMainBoardSnapshots(mainBoardOnly = true): Promise<MainBoardSnapshot[]> {
  const key = String(mainBoardOnly);
  const cached = snapshotCache.get(key);
  if (cached && Date.now() - cached.at < 30000) return cached.rows;
  const first = await fetchPage(1);
  if (!Array.isArray(first) || first.length === 0) throw new Error('新浪全市场快照暂无数据');
  const countText = await fetchExternalText('https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeStockCount?node=hs_a', { label: '新浪股票数量', timeoutMs: 8000, throttle: false });
  const total = Number(countText.replace(/[^\d]/g, ''));
  const pages = Math.max(1, Math.ceil((Number.isFinite(total) && total > 0 ? total : first.length) / PAGE_SIZE));
  const rest = await mapConcurrent(Array.from({ length: pages - 1 }, (_, index) => index + 2), fetchPage, 4);
  const rows = [first, ...rest].flat().map(normalize).filter((row): row is MainBoardSnapshot => row !== null)
    .filter((row) => !mainBoardOnly || isTradableMainBoard(row.code, row.name));
  snapshotCache.set(key, { at: Date.now(), rows });
  return rows;
}

/** 新浪列表没有量比，使用腾讯真实快照按 60 只一批补齐。 */
export async function enrichVolumeRatios(rows: MainBoardSnapshot[]): Promise<MainBoardSnapshot[]> {
  const output = [...rows];
  for (let start = 0; start < rows.length; start += 60) {
    const batch = rows.slice(start, start + 60);
    const text = await fetchExternalText(`https://qt.gtimg.cn/q=${batch.map((row) => toTencentCode(row.code)).join(',')}`, { label: '腾讯批量量比', timeoutMs: 8000 }, 'gbk');
    const values = new Map<string, number>();
    for (const line of text.split(';')) {
      const match = line.match(/v_(?:sh|sz)(\d{6})="([^"]*)"/);
      if (!match) continue;
      const fields = match[2].split('~');
      const ratio = numeric(fields[49]);
      if (ratio > 0) values.set(match[1], ratio);
    }
    for (let index = start; index < start + batch.length; index += 1) {
      output[index] = { ...output[index], volumeRatio: values.get(output[index].code) ?? 0 };
    }
  }
  return output;
}

async function fetchListingDate(code: string): Promise<string> {
  const cached = listingCache.get(code);
  if (cached !== undefined) return cached;
  const html = await fetchExternalText(`https://vip.stock.finance.sina.com.cn/corp/go.php/vCI_CorpInfo/stockid/${code}.phtml`, { label: `${code}上市日期`, timeoutMs: 8000, throttle: false, headers: { Referer: 'https://finance.sina.com.cn/' } }, 'gb18030');
  const plain = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const match = plain.match(/上市日期：\s*(\d{4}-\d{1,2}-\d{1,2})/);
  const date = match?.[1] ?? '';
  listingCache.set(code, date);
  return date;
}

export async function filterListedOverOneYear(rows: MainBoardSnapshot[]): Promise<MainBoardSnapshot[]> {
  const enriched = await mapConcurrent(rows, async (row) => ({ ...row, listingDate: await fetchListingDate(row.code) }), 4);
  return enriched.filter((row) => isListedOverOneYear(row.listingDate));
}
