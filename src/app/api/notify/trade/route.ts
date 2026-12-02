import { NextRequest, NextResponse } from 'next/server';
import { sendDisciplineAlert, sendTradeNotification } from '@/lib/dingtalk';

interface NotifyBody {
  kind?: 'trade' | 'discipline'; direction?: 'BUY' | 'SELL'; stockCode?: string; stockName?: string;
  price?: number; shares?: number; amount?: number; feeDetail?: string; type?: string; detail?: string;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as NotifyBody;
    if (!body.stockCode || !body.stockName) return NextResponse.json({ success: false, error: '缺少股票代码或名称' }, { status: 400 });
    let sent = false;
    if (body.kind === 'trade') {
      if (!body.direction || !Number.isFinite(body.price) || !Number.isInteger(body.shares) || !Number.isFinite(body.amount)) return NextResponse.json({ success: false, error: '成交通知参数不完整' }, { status: 400 });
      sent = await sendTradeNotification(body.direction, body.stockCode, body.stockName, Number(body.price), Number(body.shares), Number(body.amount), body.feeDetail || '详见成交记录');
    } else if (body.kind === 'discipline') {
      sent = await sendDisciplineAlert(body.stockName, body.stockCode, body.type || '交易纪律预警', body.detail || '请复核持仓');
    } else return NextResponse.json({ success: false, error: '不支持的通知类型' }, { status: 400 });
    return NextResponse.json({ success: true, data: { sent, message: sent ? '钉钉推送成功' : '未配置钉钉或推送失败，请查看服务端配置与日志' } });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '通知发送失败' }, { status: 500 });
  }
}
