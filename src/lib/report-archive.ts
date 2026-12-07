import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { AlertItem } from '@/types/stock';
import { shanghaiDateKey } from './a-share';

export type ReportArchiveType = 'heartbeat' | 'auction' | 'tail-report' | 'close-report' | 'alert';
export interface ReportArchiveItem {
  id: string;
  type: ReportArchiveType;
  title: string;
  content: string;
  date: string;
  createdAt: string;
  stockCode?: string;
  stockName?: string;
}

const FILE = path.join(process.cwd(), '.report-archive.json');
const QUEUE_KEY = '__stockAiReportArchiveQueue__';
const TYPES: ReportArchiveType[] = ['heartbeat', 'auction', 'tail-report', 'close-report', 'alert'];

async function readAll(): Promise<ReportArchiveItem[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(FILE, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed as ReportArchiveItem[] : [];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('[ReportArchive] 读取失败', error);
    return [];
  }
}

async function writeAll(items: ReportArchiveItem[]): Promise<void> {
  const temp = `${FILE}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temp, `${JSON.stringify(items.slice(0, 5000), null, 2)}\n`, 'utf8');
  await fs.rename(temp, FILE);
}

async function append(item: ReportArchiveItem): Promise<void> {
  const scope = globalThis as typeof globalThis & { [QUEUE_KEY]?: Promise<unknown> };
  const previous = scope[QUEUE_KEY] || Promise.resolve();
  const task = previous.then(async () => {
    const cutoff = Date.now() - 30 * 86_400_000;
    const existing = (await readAll()).filter((entry) => new Date(entry.createdAt).getTime() >= cutoff && entry.id !== item.id);
    await writeAll([item, ...existing]);
  });
  scope[QUEUE_KEY] = task.catch(() => undefined);
  await task;
}

export async function archiveReport(type: Exclude<ReportArchiveType, 'alert'>, title: string, content: string): Promise<void> {
  const createdAt = new Date().toISOString();
  await append({ id: `${type}:${createdAt}`, type, title, content, date: shanghaiDateKey(), createdAt });
}

export async function archiveAlert(alert: AlertItem): Promise<void> {
  await append({ id: `alert:${alert.id}`, type: 'alert', title: `${alert.name}｜${alert.typeLabel}`, content: alert.targetRange, date: shanghaiDateKey(new Date(alert.timestamp)), createdAt: new Date(alert.timestamp).toISOString(), stockCode: alert.code, stockName: alert.name });
}

export async function readReportArchive(filters: { date?: string; type?: string } = {}): Promise<ReportArchiveItem[]> {
  const cutoff = Date.now() - 30 * 86_400_000;
  return (await readAll()).filter((item) => new Date(item.createdAt).getTime() >= cutoff && (!filters.date || item.date === filters.date) && (!filters.type || filters.type === 'all' || item.type === filters.type));
}

export function isReportArchiveType(value: string): value is ReportArchiveType {
  return TYPES.includes(value as ReportArchiveType);
}
