import { NextResponse } from 'next/server';
import { getDingTalkStatus, isDingTalkConfigured, sendMarkdownMessage, sendTextMessage } from '@/lib/dingtalk';
import { saveNotifyConfig, type NotifyConfigInput } from '@/lib/notify-config';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ success: true, data: getDingTalkStatus() }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: Request) {
  try {
    const body = await request.json() as NotifyConfigInput;
    if (body.webhook && !/^https:\/\//i.test(body.webhook)) {
      return NextResponse.json({ success: false, error: 'Webhook 必须是 HTTPS URL' }, { status: 400 });
    }
    if (body.deepSeekBaseUrl && !/^https:\/\//i.test(body.deepSeekBaseUrl)) {
      return NextResponse.json({ success: false, error: 'DeepSeek Base URL 必须是 HTTPS URL' }, { status: 400 });
    }
    const data = await saveNotifyConfig(body);
    return NextResponse.json({ success: true, data, message: '配置已写入 .notify-config.json 并立即生效' });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '配置保存失败' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!isDingTalkConfigured()) return NextResponse.json({ success: false, error: '服务端未配置 DINGTALK_WEBHOOK' }, { status: 400 });
  const body = await request.json().catch(() => ({})) as { action?: string; title?: string; text?: string };
  const success = body.action === 'test'
    ? await sendTextMessage('StockAI 钉钉连通测试成功。服务端常驻监控可在网页关闭后推送真实交易时段信号。')
    : body.title && body.text
      ? await sendMarkdownMessage(body.title.slice(0, 80), body.text.slice(0, 4000))
      : false;
  if (!body.action && (!body.title || !body.text)) return NextResponse.json({ success: false, error: '缺少消息标题或内容' }, { status: 400 });
  return NextResponse.json({ success, message: success ? '真实测试消息已发送，请在钉钉群查收' : '钉钉返回发送失败，请检查加签和关键词配置' }, { status: success ? 200 : 502 });
}
