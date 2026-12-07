import { promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { WaveMonitorConfig } from '@/types/stock';
export interface MonitorStockRecord {
  fullCode: string;
  code: string;
  name: string;
  market: string;
  addedAt: string;
  isActive: boolean;
  wave?: WaveMonitorConfig;
  tTrade?: { date: string; executed: boolean; buyPrice?: number };
}

const STOCKS_FILE = path.join(process.cwd(), '.monitor-stocks.json');

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fs.rename(temporary, file);
}

export async function readMonitorStocks(): Promise<MonitorStockRecord[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(STOCKS_FILE, 'utf8')) as MonitorStockRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.fullCode === 'string' && typeof item.name === 'string' && item.isActive !== false).map((item) => ({
      ...item,
      tTrade: item.tTrade && typeof item.tTrade.date === 'string'
        ? { date: item.tTrade.date, executed: Boolean(item.tTrade.executed), buyPrice: Number.isFinite(item.tTrade.buyPrice) && Number(item.tTrade.buyPrice) > 0 ? Number(item.tTrade.buyPrice) : undefined }
        : undefined,
      wave: item.wave ? {
        enabled: Boolean(item.wave.enabled),
        costPrice: Number.isFinite(item.wave.costPrice) && Number(item.wave.costPrice) > 0 ? Number(item.wave.costPrice) : undefined,
        highestPrice: Number.isFinite(item.wave.highestPrice) && Number(item.wave.highestPrice) > 0 ? Number(item.wave.highestPrice) : undefined,
        highestAt: typeof item.wave.highestAt === 'string' ? item.wave.highestAt : undefined,
      } : undefined,
    }));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error(`监控股票池读取失败：${error instanceof Error ? error.message : '文件格式错误'}`);
  }
}

export async function writeMonitorStocks(stocks: MonitorStockRecord[]): Promise<void> {
  await writeJsonAtomic(STOCKS_FILE, stocks);
}

export async function updateWaveMonitor(fullCode: string, input: { enabled: boolean; costPrice?: number; initialPrice?: number }): Promise<MonitorStockRecord[]> {
  const stocks = await readMonitorStocks();
  const target = stocks.find((item) => item.fullCode.toLowerCase() === fullCode.toLowerCase());
  if (!target) throw new Error('监控标的不存在');
  if (input.costPrice !== undefined && (!Number.isFinite(input.costPrice) || input.costPrice <= 0)) throw new Error('成本价必须大于 0');
  target.wave = {
    enabled: Boolean(input.enabled),
    costPrice: input.costPrice,
    highestPrice: input.enabled ? input.initialPrice : undefined,
    highestAt: input.enabled && input.initialPrice ? new Date().toISOString() : undefined,
  };
  await writeMonitorStocks(stocks);
  return stocks;
}

export { writeJsonAtomic };
