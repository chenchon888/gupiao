import { NextResponse } from 'next/server';
import { isDingTalkConfigured, sendMarkdownMessage, sendTextMessage } from '@/lib/dingtalk';

export async function GET() {
  if (!isDingTalkConfigured()) return NextResponse.json({ success: true, data: { configured: false, sent: false }, message: '服务端未配置 DINGTALK_WEBHOOK，未发送测试消息' });
  const success = await sendTextMessage('StockAI 钉钉通知测试成功。盘中信号和模拟交易纪律预警将通过此机器人推送。');
  return NextResponse.json({ success, message: success ? '测试消息已发送' : '钉钉返回发送失败' }, { status: success ? 200 : 502 });
}

export async function POST(request: Request) {
  if (!isDingTalkConfigured()) return NextResponse.json({ success: false, error: '服务端未配置 DINGTALK_WEBHOOK' }, { status: 400 });
  const body = await request.json() as { title?: string; text?: string };
  if (!body.title || !body.text) return NextResponse.json({ success: false, error: '缺少消息标题或内容' }, { status: 400 });
  const success = await sendMarkdownMessage(body.title.slice(0, 80), body.text.slice(0, 4000));
  return NextResponse.json({ success }, { status: success ? 200 : 502 });
}
