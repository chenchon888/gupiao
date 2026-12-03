import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createDefaultAccount, normalizeAccount, type SimAccount } from '@/lib/sim-trading-core';
import { writeJsonAtomic } from '@/lib/monitor-store';

const DATA_FILE = path.join(process.cwd(), '.sim-trading.json');
let operationQueue: Promise<unknown> = Promise.resolve();

async function readFileAccount(): Promise<SimAccount> {
  try {
    return normalizeAccount(JSON.parse(await fs.readFile(DATA_FILE, 'utf8')));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return createDefaultAccount();
    throw new Error(`模拟账户文件读取失败：${error instanceof Error ? error.message : '格式错误'}`);
  }
}

export async function readSimAccount(): Promise<SimAccount> {
  await operationQueue;
  return readFileAccount();
}

export function mutateSimAccount<T>(mutator: (account: SimAccount) => Promise<T> | T): Promise<T> {
  const operation = operationQueue.then(async () => {
    const account = await readFileAccount();
    const result = await mutator(account);
    account.revision += 1;
    account.updatedAt = new Date().toISOString();
    await writeJsonAtomic(DATA_FILE, account);
    return result;
  });
  operationQueue = operation.catch(() => undefined);
  return operation;
}

export async function exportSimAccount(): Promise<string> {
  return JSON.stringify(await readSimAccount(), null, 2);
}
