import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { MarketEvent } from '@/types/stock';

const EVENT_FILE = path.join(process.cwd(), '.market-events.json');

/** 仅读取真实收集或用户保存的事件，不内置示例数据。 */
export function getEvents(): MarketEvent[] {
  if (!existsSync(EVENT_FILE)) return [];
  try {
    const parsed = JSON.parse(readFileSync(EVENT_FILE, 'utf8')) as unknown;
    return Array.isArray(parsed) ? parsed as MarketEvent[] : [];
  } catch (error) {
    throw new Error(`事件文件读取失败：${error instanceof Error ? error.message : '格式错误'}`);
  }
}

export function saveEvents(events: MarketEvent[]): void {
  const temporary = `${EVENT_FILE}.tmp`;
  writeFileSync(temporary, JSON.stringify(events, null, 2), 'utf8');
  renameSync(temporary, EVENT_FILE);
}
