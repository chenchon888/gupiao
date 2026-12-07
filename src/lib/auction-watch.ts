import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { isAShareTradingDay, shanghaiDateKey } from './a-share';
import type { QuantScanItem } from './quant-api';

export interface AuctionWatchItem {
  fullCode: string;
  code: string;
  name: string;
  addedDate: string;
  expiresAfter: string;
  source: '盘后观察池' | '手动观察池';
  strategies: string[];
}

const FILE = path.join(process.cwd(), '.auction-watch.json');
const QUEUE_KEY = '__stockAiAuctionWatchQueue__';

async function readAll(): Promise<AuctionWatchItem[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(FILE, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed as AuctionWatchItem[] : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[AuctionWatch] 读取失败', error);
    return [];
  }
}

async function atomicWrite(items: AuctionWatchItem[]): Promise<void> {
  const temp = `${FILE}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(items, null, 2)}\n`, 'utf8');
  await fs.rename(temp, FILE);
}

async function mutate(operation: (items: AuctionWatchItem[]) => AuctionWatchItem[]): Promise<AuctionWatchItem[]> {
  const scope = globalThis as typeof globalThis & { [QUEUE_KEY]?: Promise<unknown> };
  const previous = scope[QUEUE_KEY] || Promise.resolve();
  const task = previous.then(async () => {
    const result = operation(await readAll());
    await atomicWrite(result);
    return result;
  });
  scope[QUEUE_KEY] = task.catch(() => undefined);
  return task;
}

function expiryAfterTwoTradingDays(dateKey: string): string {
  const date = new Date(`${dateKey}T12:00:00+08:00`);
  let remaining = 2;
  while (remaining > 0) {
    date.setUTCDate(date.getUTCDate() + 1);
    if (isAShareTradingDay(date)) remaining -= 1;
  }
  return date.toISOString().slice(0, 10);
}

export async function readAuctionWatch(): Promise<AuctionWatchItem[]> {
  const today = shanghaiDateKey();
  const existing = await readAll();
  const items = existing.filter((item) => item.expiresAfter >= today);
  if (items.length !== existing.length) await atomicWrite(items);
  return items;
}

export async function replaceCloseReportWatch(stocks: QuantScanItem[], date = shanghaiDateKey()): Promise<AuctionWatchItem[]> {
  const manual = (await readAll()).filter((item) => item.source === '手动观察池' && item.expiresAfter >= date);
  const automatic: AuctionWatchItem[] = stocks.slice(0, 10).map((stock) => ({
    fullCode: stock.fullCode, code: stock.code, name: stock.name, addedDate: date, expiresAfter: expiryAfterTwoTradingDays(date),
    source: '盘后观察池', strategies: ['盘后复盘'],
  }));
  const merged = [...manual, ...automatic].filter((item, index, all) => all.findIndex((candidate) => candidate.fullCode === item.fullCode) === index);
  await atomicWrite(merged);
  return merged;
}

export async function removeAuctionWatch(fullCode: string): Promise<AuctionWatchItem[]> {
  return mutate((items) => items.filter((item) => item.fullCode.toLowerCase() !== fullCode.toLowerCase()));
}

export async function addAuctionWatch(input: { fullCode: string; code: string; name: string; strategy?: string }): Promise<AuctionWatchItem[]> {
  const date = shanghaiDateKey();
  return mutate((items) => [
    { fullCode: input.fullCode, code: input.code, name: input.name, addedDate: date, expiresAfter: expiryAfterTwoTradingDays(date), source: '手动观察池' as const, strategies: input.strategy ? [input.strategy] : [] },
    ...items.filter((item) => item.fullCode !== input.fullCode),
  ]);
}
