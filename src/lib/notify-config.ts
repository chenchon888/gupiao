import fs from 'node:fs';
import path from 'node:path';
import { shanghaiDateKey } from './a-share';

export interface NotifyConfig {
  webhook: string;
  secret: string;
  keyword: string;
  deepSeekKey: string;
  deepSeekBaseUrl: string;
  deepSeekAutoEnabled: boolean;
  deepSeekDailyLimit: number;
}

export interface NotifyConfigInput {
  webhook?: string;
  secret?: string;
  keyword?: string;
  deepSeekKey?: string;
  deepSeekBaseUrl?: string;
  deepSeekAutoEnabled?: boolean;
  deepSeekDailyLimit?: number;
  clearFields?: Array<'webhook' | 'secret' | 'keyword' | 'deepSeekKey' | 'deepSeekBaseUrl'>;
}

interface StoredNotifyConfig extends Partial<NotifyConfig> {
  deepSeekUsage?: { date: string; count: number };
}

const CONFIG_FILE = path.join(process.cwd(), '.notify-config.json');
const GLOBAL_KEY = '__stock_ai_notify_config_v1__';
const EMPTY_FILE: StoredNotifyConfig = {};

function fileStore(): StoredNotifyConfig {
  const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: StoredNotifyConfig };
  if (scope[GLOBAL_KEY]) return scope[GLOBAL_KEY];
  let stored: StoredNotifyConfig = {};
  try {
    const parsed = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const record = parsed as Record<string, unknown>;
      for (const key of ['webhook', 'secret', 'keyword', 'deepSeekKey', 'deepSeekBaseUrl'] as const) {
        if (typeof record[key] === 'string') stored[key] = record[key];
      }
      if (typeof record.deepSeekAutoEnabled === 'boolean') stored.deepSeekAutoEnabled = record.deepSeekAutoEnabled;
      if (typeof record.deepSeekDailyLimit === 'number' && Number.isFinite(record.deepSeekDailyLimit)) stored.deepSeekDailyLimit = Math.min(200, Math.max(1, Math.round(record.deepSeekDailyLimit)));
      const usage = record.deepSeekUsage as { date?: unknown; count?: unknown } | undefined;
      if (usage && typeof usage.date === 'string' && typeof usage.count === 'number') stored.deepSeekUsage = { date: usage.date, count: Math.max(0, Math.round(usage.count)) };
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      console.error('[NotifyConfig] 配置文件读取失败', error instanceof Error ? error.message : error);
    }
  }
  scope[GLOBAL_KEY] = stored;
  return stored;
}

function environmentConfig(): NotifyConfig {
  return {
    webhook: process.env.DINGTALK_WEBHOOK?.trim() || '',
    secret: process.env.DINGTALK_SECRET?.trim() || '',
    keyword: process.env.DINGTALK_KEYWORD?.trim() || '',
    deepSeekKey: process.env.DEEPSEEK_API_KEY?.trim() || '',
    deepSeekBaseUrl: process.env.DEEPSEEK_BASE_URL?.trim() || 'https://api.deepseek.com',
    deepSeekAutoEnabled: process.env.DEEPSEEK_AUTO_RISK === 'true',
    deepSeekDailyLimit: Math.min(200, Math.max(1, Number(process.env.DEEPSEEK_DAILY_LIMIT) || 20)),
  };
}

export function getNotifyConfig(): NotifyConfig {
  const file = fileStore();
  const env = environmentConfig();
  return {
    webhook: file.webhook !== undefined ? file.webhook : env.webhook,
    secret: file.secret !== undefined ? file.secret : env.secret,
    keyword: file.keyword !== undefined ? file.keyword : env.keyword,
    deepSeekKey: file.deepSeekKey !== undefined ? file.deepSeekKey : env.deepSeekKey,
    deepSeekBaseUrl: file.deepSeekBaseUrl !== undefined ? file.deepSeekBaseUrl : env.deepSeekBaseUrl,
    deepSeekAutoEnabled: file.deepSeekAutoEnabled ?? env.deepSeekAutoEnabled,
    deepSeekDailyLimit: file.deepSeekDailyLimit ?? env.deepSeekDailyLimit,
  };
}

function maskSecret(value: string): string {
  if (!value) return '';
  if (value.length <= 4) return '****';
  return `${value.slice(0, 3)}${'*'.repeat(Math.min(12, Math.max(4, value.length - 6)))}${value.slice(-3)}`;
}

function maskWebhook(value: string): string {
  if (!value) return '';
  return value.replace(/([?&]access_token=)([^&]+)/i, '$1****').replace(/([?&]sign=)([^&]+)/i, '$1****');
}

export function getNotifyPublicStatus() {
  const config = getNotifyConfig();
  const file = fileStore();
  return {
    configured: Boolean(config.webhook),
    webhookConfigured: Boolean(config.webhook),
    secretConfigured: Boolean(config.secret),
    keywordConfigured: Boolean(config.keyword),
    deepSeekConfigured: Boolean(config.deepSeekKey),
    webhookMasked: maskWebhook(config.webhook),
    secretMasked: maskSecret(config.secret),
    deepSeekKeyMasked: maskSecret(config.deepSeekKey),
    keyword: config.keyword,
    deepSeekBaseUrl: config.deepSeekBaseUrl,
    deepSeekAutoEnabled: config.deepSeekAutoEnabled,
    deepSeekDailyLimit: config.deepSeekDailyLimit,
    deepSeekUsedToday: file.deepSeekUsage?.date === shanghaiDateKey() ? file.deepSeekUsage.count : 0,
    source: Object.fromEntries((Object.keys(config) as Array<keyof NotifyConfig>).map((key) => [key, file[key] !== undefined ? 'file' : 'environment'])),
  };
}

export async function saveNotifyConfig(input: NotifyConfigInput) {
  const current = { ...EMPTY_FILE, ...fileStore() };
  const clear = new Set(input.clearFields || []);
  for (const key of ['webhook', 'secret', 'keyword', 'deepSeekKey', 'deepSeekBaseUrl'] as const) {
    if (clear.has(key)) current[key] = '';
    else if (typeof input[key] === 'string' && input[key].trim()) current[key] = input[key].trim();
  }
  if (typeof input.deepSeekAutoEnabled === 'boolean') current.deepSeekAutoEnabled = input.deepSeekAutoEnabled;
  if (typeof input.deepSeekDailyLimit === 'number' && Number.isFinite(input.deepSeekDailyLimit)) current.deepSeekDailyLimit = Math.min(200, Math.max(1, Math.round(input.deepSeekDailyLimit)));
  await writeStoredConfig(current);
  return getNotifyPublicStatus();
}

async function writeStoredConfig(current: StoredNotifyConfig): Promise<void> {
  const temporary = `${CONFIG_FILE}.${process.pid}.${Date.now()}.tmp`;
  await fs.promises.writeFile(temporary, `${JSON.stringify(current, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  await fs.promises.rename(temporary, CONFIG_FILE);
  const scope = globalThis as typeof globalThis & { [GLOBAL_KEY]?: StoredNotifyConfig };
  scope[GLOBAL_KEY] = current;
}

const QUOTA_KEY = '__stockAiDeepSeekQuotaQueue__';

export async function consumeDeepSeekQuota(): Promise<{ allowed: boolean; used: number; limit: number }> {
  const scope = globalThis as typeof globalThis & { [QUOTA_KEY]?: Promise<unknown> };
  const previous = scope[QUOTA_KEY] || Promise.resolve();
  const operation = previous.then(async () => {
    const config = getNotifyConfig();
    const store = fileStore();
    const today = shanghaiDateKey();
    const used = store.deepSeekUsage?.date === today ? store.deepSeekUsage.count : 0;
    if (used >= config.deepSeekDailyLimit) return { allowed: false, used, limit: config.deepSeekDailyLimit };
    const next = { ...store, deepSeekUsage: { date: today, count: used + 1 } };
    await writeStoredConfig(next);
    return { allowed: true, used: used + 1, limit: config.deepSeekDailyLimit };
  });
  scope[QUOTA_KEY] = operation.catch(() => undefined);
  return operation;
}
