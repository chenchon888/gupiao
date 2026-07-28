/**
 * 钉钉通知服务
 * 用于发送股票预警、交易通知等消息到钉钉群
 */

export interface DingTalkConfig {
  webhook: string;
  secret?: string; // 加签密钥（可选）
  atMobiles?: string[]; // @的手机号列表
  isAtAll?: boolean; // 是否@所有人
}

export interface DingTalkMessage {
  msgtype: 'text' | 'markdown' | 'link';
  text?: {
    content: string;
  };
  markdown?: {
    title: string;
    text: string;
  };
  link?: {
    title: string;
    text: string;
    messageUrl: string;
    picUrl?: string;
  };
  at?: {
    atMobiles?: string[];
    isAtAll?: boolean;
  };
}

// 默认配置（从环境变量读取，或使用默认值）
const DEFAULT_CONFIG: DingTalkConfig = {
  webhook: process.env.NEXT_PUBLIC_DINGTALK_WEBHOOK || 'https://oapi.dingtalk.com/robot/send?access_token=094b12a5a0a0bcad802278d15cd8315fb4d341b86952522b136c9f0b4aa12062',
  secret: process.env.DINGTALK_SECRET || '',
  atMobiles: [],
  isAtAll: false,
};

/**
 * 发送钉钉消息
 */
export async function sendDingTalkMessage(
  message: DingTalkMessage,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  const finalConfig = { ...DEFAULT_CONFIG, ...config };

  if (!finalConfig.webhook) {
    console.warn('[DingTalk] Webhook 未配置');
    return false;
  }

  try {
    const response = await fetch(finalConfig.webhook, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(message),
    });

    const result = await response.json();

    if (result.errcode === 0) {
      console.log('[DingTalk] 消息发送成功');
      return true;
    } else {
      console.error('[DingTalk] 消息发送失败:', result);
      return false;
    }
  } catch (error) {
    console.error('[DingTalk] 发送异常:', error);
    return false;
  }
}

/**
 * 发送文本消息
 */
export async function sendTextMessage(
  content: string,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  return sendDingTalkMessage(
    {
      msgtype: 'text',
      text: { content },
      at: {
        atMobiles: config.atMobiles || DEFAULT_CONFIG.atMobiles,
        isAtAll: config.isAtAll || DEFAULT_CONFIG.isAtAll,
      },
    },
    config
  );
}

/**
 * 发送 Markdown 消息
 */
export async function sendMarkdownMessage(
  title: string,
  text: string,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  return sendDingTalkMessage(
    {
      msgtype: 'markdown',
      markdown: { title, text },
      at: {
        atMobiles: config.atMobiles || DEFAULT_CONFIG.atMobiles,
        isAtAll: config.isAtAll || DEFAULT_CONFIG.isAtAll,
      },
    },
    config
  );
}

/**
 * 发送股票预警消息
 */
export async function sendStockAlert(
  alertType: '低吸' | '高抛' | '超跌' | '超涨',
  stockCode: string,
  stockName: string,
  currentPrice: number,
  targetRange: string,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  const emoji = {
    低吸: '🟡',
    高抛: '🟢',
    超跌: '🔴',
    超涨: '🟣',
  }[alertType];

  const title = `${emoji} ${alertType}预警 - ${stockName}`;
  const text = `### ${emoji} ${alertType}预警

**股票**: ${stockName} (${stockCode})

**当前价格**: ¥${currentPrice.toFixed(2)}

**目标区间**: ${targetRange}

**预警时间**: ${new Date().toLocaleString('zh-CN')}

---
> 来自 StockAI 量化监控系统`;

  return sendMarkdownMessage(title, text, config);
}

/**
 * 发送交易通知
 */
export async function sendTradeNotification(
  direction: 'BUY' | 'SELL',
  stockCode: string,
  stockName: string,
  price: number,
  quantity: number,
  amount: number,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  const emoji = direction === 'BUY' ? '📈' : '📉';
  const action = direction === 'BUY' ? '买入' : '卖出';

  const title = `${emoji} ${action}成交 - ${stockName}`;
  const text = `### ${emoji} ${action}成交通知

**股票**: ${stockName} (${stockCode})

**${action}价格**: ¥${price.toFixed(2)}

**${action}数量**: ${quantity} 股

**成交金额**: ¥${amount.toFixed(2)}

**成交时间**: ${new Date().toLocaleString('zh-CN')}

---
> 来自 StockAI 模拟交易系统`;

  return sendMarkdownMessage(title, text, config);
}

/**
 * 发送策略信号通知
 */
export async function sendStrategySignal(
  strategyName: string,
  stockCode: string,
  stockName: string,
  signal: 'BUY' | 'SELL',
  price: number,
  reason: string,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  const emoji = signal === 'BUY' ? '🟢' : '🔴';
  const action = signal === 'BUY' ? '买入信号' : '卖出信号';

  const title = `${emoji} ${strategyName} - ${action}`;
  const text = `### ${emoji} ${strategyName} - ${action}

**股票**: ${stockName} (${stockCode})

**信号价格**: ¥${price.toFixed(2)}

**信号原因**: ${reason}

**信号时间**: ${new Date().toLocaleString('zh-CN')}

---
> 来自 StockAI 策略回测系统`;

  return sendMarkdownMessage(title, text, config);
}

/**
 * 发送系统通知
 */
export async function sendSystemNotification(
  title: string,
  content: string,
  config: Partial<DingTalkConfig> = {}
): Promise<boolean> {
  return sendMarkdownMessage(
    `🔔 ${title}`,
    `### 🔔 ${title}\n\n${content}\n\n---\n> 来自 StockAI 系统`,
    config
  );
}
