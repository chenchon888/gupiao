import { createHmac } from 'node:crypto';
import type { AlertItem } from '@/types/stock';

export interface DingTalkConfig { webhook: string; secret?: string; atMobiles?: string[]; isAtAll?: boolean }
export interface DingTalkMessage {
  msgtype: 'text' | 'markdown';
  text?: { content: string };
  markdown?: { title: string; text: string };
  at?: { atMobiles?: string[]; isAtAll?: boolean };
}

function serverConfig(config: Partial<DingTalkConfig> = {}): DingTalkConfig {
  return {
    webhook: config.webhook || process.env.DINGTALK_WEBHOOK || '',
    secret: config.secret || process.env.DINGTALK_SECRET || '',
    atMobiles: config.atMobiles || [],
    isAtAll: config.isAtAll || false,
  };
}

function signedWebhook(webhook: string, secret?: string): string {
  if (!secret) return webhook;
  const timestamp = Date.now();
  const sign = encodeURIComponent(createHmac('sha256', secret).update(`${timestamp}\n${secret}`).digest('base64'));
  const url = new URL(webhook);
  url.searchParams.set('timestamp', String(timestamp));
  url.searchParams.set('sign', sign);
  return url.toString();
}

export function isDingTalkConfigured(): boolean {
  return Boolean(process.env.DINGTALK_WEBHOOK);
}

export function getDingTalkStatus() {
  return {
    configured: isDingTalkConfigured(),
    webhookConfigured: Boolean(process.env.DINGTALK_WEBHOOK?.trim()),
    secretConfigured: Boolean(process.env.DINGTALK_SECRET?.trim()),
    keywordConfigured: Boolean(process.env.DINGTALK_KEYWORD?.trim()),
  };
}

function withKeyword(message: DingTalkMessage): DingTalkMessage {
  const keyword = process.env.DINGTALK_KEYWORD?.trim();
  if (!keyword) return message;
  const existing = `${message.text?.content || ''}${message.markdown?.title || ''}${message.markdown?.text || ''}`;
  if (existing.includes(keyword)) return message;
  if (message.msgtype === 'text') return { ...message, text: { content: `${keyword}\n${message.text?.content || ''}` } };
  return { ...message, markdown: { title: message.markdown?.title || keyword, text: `${keyword}\n\n${message.markdown?.text || ''}` } };
}

export async function sendDingTalkMessage(message: DingTalkMessage, config: Partial<DingTalkConfig> = {}): Promise<boolean> {
  const finalConfig = serverConfig(config);
  if (!finalConfig.webhook) {
    console.warn('[DingTalk] 未配置服务端 DINGTALK_WEBHOOK，跳过推送');
    return false;
  }
  try {
    const response = await fetch(signedWebhook(finalConfig.webhook, finalConfig.secret), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withKeyword(message)), cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    const result = await response.json() as { errcode?: number; errmsg?: string };
    if (!response.ok || result.errcode !== 0) {
      console.error(`[DingTalk] 推送失败: HTTP ${response.status}, ${result.errmsg || '未知错误'}`);
      return false;
    }
    return true;
  } catch (error) {
    console.error('[DingTalk] 推送异常:', error instanceof Error ? error.message : '网络错误');
    return false;
  }
}

export async function sendTextMessage(content: string, config: Partial<DingTalkConfig> = {}): Promise<boolean> {
  return sendDingTalkMessage({ msgtype: 'text', text: { content }, at: { atMobiles: config.atMobiles, isAtAll: config.isAtAll } }, config);
}

export async function sendMarkdownMessage(title: string, text: string, config: Partial<DingTalkConfig> = {}): Promise<boolean> {
  return sendDingTalkMessage({ msgtype: 'markdown', markdown: { title, text }, at: { atMobiles: config.atMobiles, isAtAll: config.isAtAll } }, config);
}

export async function sendStockAlert(alert: AlertItem): Promise<boolean> {
  const title = `${alert.typeLabel} - ${alert.name}`;
  const text = `### ${title}\n\n**股票**：${alert.name}（${alert.fullCode}）\n\n**触发类型**：${alert.typeLabel}\n\n**现价**：¥${alert.price.toFixed(2)}\n\n**涨跌幅**：${alert.changePercent >= 0 ? '+' : ''}${alert.changePercent.toFixed(2)}%\n\n**放量倍数**：${alert.volumeMultiple > 0 ? `${alert.volumeMultiple.toFixed(2)} 倍` : '未达到放量条件'}\n\n**VWAP 偏离度**：${alert.deviation >= 0 ? '+' : ''}${alert.deviation.toFixed(2)}%\n\n**分时均价（VWAP）**：¥${alert.vwap.toFixed(2)}，现价位于${alert.aboveVwap ? '上方' : '下方'}\n\n**时间**：${alert.timestampStr}\n\n---\n> 仅为监控信号，不构成投资建议`;
  return sendMarkdownMessage(title, text);
}

export async function sendTradeNotification(
  direction: 'BUY' | 'SELL', stockCode: string, stockName: string, price: number,
  quantity: number, amount: number, feeDetail: string,
): Promise<boolean> {
  const action = direction === 'BUY' ? '买入' : '卖出';
  return sendMarkdownMessage(`${action}成交 - ${stockName}`, `### 模拟${action}成交\n\n**股票**：${stockName}（${stockCode}）\n\n**成交价**：¥${price.toFixed(3)}\n\n**数量**：${quantity} 股\n\n**成交金额**：¥${amount.toFixed(2)}\n\n**费用明细**：${feeDetail}\n\n---\n> 来自 StockAI 模拟交易`);
}

export async function sendDisciplineAlert(stockName: string, stockCode: string, type: string, detail: string): Promise<boolean> {
  return sendMarkdownMessage(`${type} - ${stockName}`, `### 模拟交易纪律预警\n\n**股票**：${stockName}（${stockCode}）\n\n**触发类型**：${type}\n\n**详情**：${detail}\n\n---\n> 请按预设纪律复核持仓，不构成投资建议`);
}
