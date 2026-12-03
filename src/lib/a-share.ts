export const MAIN_BOARD_PREFIXES = ['600', '601', '603', '605', '000', '001', '002', '003'] as const;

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
