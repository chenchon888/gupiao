import { promises as fs } from 'node:fs';
import path from 'node:path';
export interface MonitorStockRecord {
  fullCode: string;
  code: string;
  name: string;
  market: string;
  addedAt: string;
  isActive: boolean;
}

const STOCKS_FILE = path.join(process.cwd(), '.monitor-stocks.json');

async function writeJsonAtomic(file: string, value: unknown): Promise<void> {
  const temporary = `${file}.${process.pid}.tmp`;
  await fs.writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fs.rename(temporary, file);
}

export async function readMonitorStocks(): Promise<MonitorStockRecord[]> {
  try {
    const parsed = JSON.parse(await fs.readFile(STOCKS_FILE, 'utf8')) as MonitorStockRecord[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => item && typeof item.fullCode === 'string' && typeof item.name === 'string' && item.isActive !== false);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw new Error(`监控股票池读取失败：${error instanceof Error ? error.message : '文件格式错误'}`);
  }
}

export async function writeMonitorStocks(stocks: MonitorStockRecord[]): Promise<void> {
  await writeJsonAtomic(STOCKS_FILE, stocks);
}

export { writeJsonAtomic };
