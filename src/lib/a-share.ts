export const MAIN_BOARD_PREFIXES = ['600', '601', '603', '605', '000', '001', '002', '003'] as const;

/**
 * A 股休市配置（交易所日期，按 Asia/Shanghai 计算）。
 * 每年交易所正式公告后应复核下一年度区间；新增年份只需在此追加，不改变调度逻辑。
 */
export const A_SHARE_HOLIDAY_RANGES: ReadonlyArray<readonly [string, string]> = [
  ['2026-01-01', '2026-01-02'],
  ['2026-02-16', '2026-02-23'],
  ['2026-04-06', '2026-04-06'],
  ['2026-05-01', '2026-05-05'],
  ['2026-06-19', '2026-06-19'],
  ['2026-09-25', '2026-09-25'],
  ['2026-10-01', '2026-10-07'],
  ['2027-01-01', '2027-01-01'],
  ['2027-02-05', '2027-02-12'],
  ['2027-04-05', '2027-04-05'],
  ['2027-05-03', '2027-05-05'],
  ['2027-06-09', '2027-06-09'],
  ['2027-09-15', '2027-09-15'],
  ['2027-10-01', '2027-10-07'],
];

export function shanghaiDateKey(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

export function isAShareTradingDay(date = new Date()): boolean {
  const key = shanghaiDateKey(date);
  const weekday = new Date(`${key}T12:00:00+08:00`).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  return !A_SHARE_HOLIDAY_RANGES.some(([start, end]) => key >= start && key <= end);
}

export function countAShareTradingDays(startDate: string, endDate = shanghaiDateKey()): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || endDate <= startDate) return 0;
  let count = 0;
  const cursor = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (cursor < end && count < 1000) {
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    if (isAShareTradingDay(cursor)) count += 1;
  }
  return count;
}

export class MarketDataError extends Error {
  constructor(message: string, public readonly causeMessage?: string) {
    super(message);
    this.name = 'MarketDataError';
  }
}

export function isMainBoardCode(code: string): boolean {
  const normalized = code.replace(/^(SH|SZ|sh|sz)/, '');
  return MAIN_BOARD_PREFIXES.some((prefix) => normalized.startsWith(prefix));
}

export function isTradableMainBoard(code: string, name: string): boolean {
  return isMainBoardCode(code) && !/(?:\*?ST|退)/i.test(name.replace(/\s/g, ''));
}

export function isEtfCode(code: string): boolean {
  const normalized = code.replace(/^(SH|SZ|sh|sz)/, '');
  return /^(?:51|15|58)\d{4}$/.test(normalized);
}

export function isMonitoredSecurity(code: string): boolean {
  return isMainBoardCode(code) || isEtfCode(code);
}

export function isListedOverOneYear(listingDate?: string | null, now = new Date()): boolean {
  if (!listingDate) return false;
  const listedAt = new Date(`${listingDate.slice(0, 10)}T00:00:00+08:00`);
  if (Number.isNaN(listedAt.getTime())) return false;
  const threshold = new Date(now);
  threshold.setFullYear(threshold.getFullYear() - 1);
  return listedAt <= threshold;
}

interface FetchOptions extends RequestInit {
  timeoutMs?: number;
  retries?: number;
  label?: string;
  /** 仅在调用方已经实现并发限制时关闭全局串行节流。 */
  throttle?: boolean;
}

let requestTail = Promise.resolve();
let lastRequestAt = 0;
const REQUEST_INTERVAL_MS = 350;

async function waitForSlot(): Promise<void> {
  const previous = requestTail;
  let release: () => void = () => undefined;
  requestTail = new Promise<void>((resolve) => { release = resolve; });
  await previous;
  const elapsed = Date.now() - lastRequestAt;
  if (elapsed < REQUEST_INTERVAL_MS) await new Promise((resolve) => setTimeout(resolve, REQUEST_INTERVAL_MS - elapsed));
  lastRequestAt = Date.now();
  release();
}

export async function fetchExternal(url: string, options: FetchOptions = {}): Promise<Response> {
  const { timeoutMs = 8000, retries = 2, label = '行情服务', throttle = true, ...init } = options;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    if (throttle) await waitForSlot();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/124 Safari/537.36',
          Referer: 'https://quote.eastmoney.com/',
          ...init.headers,
        },
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response;
    } catch (error) {
      lastError = error;
      if (attempt < retries) await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
    } finally {
      clearTimeout(timeout);
    }
  }
  const reason = lastError instanceof Error ? lastError.message : String(lastError);
  throw new MarketDataError(`${label}请求失败，请稍后重试`, reason);
}

export async function fetchExternalText(url: string, options: FetchOptions = {}, encoding = 'utf-8'): Promise<string> {
  const response = await fetchExternal(url, options);
  const buffer = await response.arrayBuffer();
  return new TextDecoder(encoding).decode(buffer);
}

export async function fetchExternalJson<T>(url: string, options: FetchOptions = {}): Promise<T> {
  const response = await fetchExternal(url, options);
  try {
    return await response.json() as T;
  } catch (error) {
    throw new MarketDataError(`${options.label ?? '行情服务'}返回了无法解析的数据`, error instanceof Error ? error.message : String(error));
  }
}

export function toTencentCode(code: string): string {
  const normalized = code.trim().replace(/^(SH|SZ)/i, '');
  return `${normalized.startsWith('6') ? 'sh' : 'sz'}${normalized}`;
}

export function toEastmoneySecId(code: string): string {
  const normalized = code.trim().replace(/^(SH|SZ)/i, '');
  return `${normalized.startsWith('6') ? '1' : '0'}.${normalized}`;
}

export function numeric(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function getErrorMessage(error: unknown, fallback = '真实行情暂时不可用'): string {
  return error instanceof Error ? error.message : fallback;
}
