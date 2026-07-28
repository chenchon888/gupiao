import { NextRequest, NextResponse } from 'next/server';
import {
  sendStockAlert,
  sendTradeNotification,
  sendStrategySignal,
  sendSystemNotification,
  sendTextMessage,
  sendMarkdownMessage,
} from '@/lib/dingtalk';

/**
 * POST /api/notify/dingtalk
 * 发送钉钉通知
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { type, data, webhook, atMobiles, isAtAll } = body;

    const config = {
      webhook: webhook || process.env.NEXT_PUBLIC_DINGTALK_WEBHOOK || 'https://oapi.dingtalk.com/robot/send?access_token=094b12a5a0a0bcad802278d15cd8315fb4d341b86952522b136c9f0b4aa12062',
      atMobiles,
      isAtAll,
    };

    if (!config.webhook) {
      return NextResponse.json(
        { success: false, error: '钉钉 Webhook 未配置' },
        { status: 400 }
      );
    }

    let result = false;

    switch (type) {
      case 'stock_alert':
        result = await sendStockAlert(
          data.alertType,
          data.stockCode,
          data.stockName,
          data.currentPrice,
          data.targetRange,
          config
        );
        break;

      case 'trade':
        result = await sendTradeNotification(
          data.direction,
          data.stockCode,
          data.stockName,
          data.price,
          data.quantity,
          data.amount,
          config
        );
        break;

      case 'strategy_signal':
        result = await sendStrategySignal(
          data.strategyName,
          data.stockCode,
          data.stockName,
          data.signal,
          data.price,
          data.reason,
          config
        );
        break;

      case 'system':
        result = await sendSystemNotification(
          data.title,
          data.content,
          config
        );
        break;

      case 'text':
        // 确保消息包含关键词（钉钉机器人安全设置要求）
        const textContent = (data && data.content) || body.content || body.message || '';
        const finalText = textContent.includes('预警') || textContent.includes('关注') || textContent.includes('测试')
          ? textContent
          : `【预警】${textContent}`;
        result = await sendTextMessage(finalText, config);
        break;

      case 'markdown':
        result = await sendMarkdownMessage(data.title, data.text, config);
        break;

      default:
        return NextResponse.json(
          { success: false, error: '不支持的消息类型' },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: result,
      message: result ? '发送成功' : '发送失败',
    });
  } catch (error) {
    console.error('[Notify API] 错误:', error);
    return NextResponse.json(
      { success: false, error: '发送失败' },
      { status: 500 }
    );
  }
}

/**
 * GET /api/notify/dingtalk
 * 测试钉钉通知
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const webhook = searchParams.get('webhook');

  if (!webhook) {
    return NextResponse.json(
      { success: false, error: '缺少 webhook 参数' },
      { status: 400 }
    );
  }

  const result = await sendTextMessage(
    '🎉 StockAI 钉钉通知测试成功！\n\n系统已准备就绪，将为您推送：\n- 股票预警通知\n- 交易成交通知\n- 策略信号通知\n- 系统消息',
    { webhook }
  );

  return NextResponse.json({
    success: result,
    message: result ? '测试消息已发送' : '发送失败',
  });
}
