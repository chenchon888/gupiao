import { promises as fs } from 'node:fs';
import path from 'node:path';
import { shanghaiDateKey } from './a-share';

const FILES = ['.sim-trading.json', '.strategy-tracker.json', '.notify-config.json', '.monitor-stocks.json', '.holdings-ledger.json'];

export async function runWeeklyBackup(date = shanghaiDateKey()): Promise<{ directory: string; copied: string[] }> {
  const root = process.cwd();
  const directory = path.join(root, 'backups', date);
  await fs.mkdir(directory, { recursive: true });
  const copied: string[] = [];
  for (const file of FILES) {
    try {
      await fs.copyFile(path.join(root, file), path.join(directory, file));
      copied.push(file);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  const parent = path.join(root, 'backups');
  const entries = await fs.readdir(parent, { withFileTypes: true });
  const old = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort().reverse().slice(8);
  for (const name of old) await fs.rm(path.join(parent, name), { recursive: true, force: true });
  return { directory, copied };
}
