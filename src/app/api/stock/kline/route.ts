import { NextResponse } from 'next/server';
import { getKLine } from '@/lib/stock-api';
import type { KLinePeriod } from '@/types/stock';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') || '';
  const period = (searchParams.get('period') || 'day') as KLinePeriod;

  if (!code) {
    return NextResponse.json(
      { success: false, error: '股票代码不能为空' },
      { status: 400 }
    );
  }

  try {
    const kline = await getKLine(code, period);
    return NextResponse.json({ success: true, data: kline });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取K线失败' },
      { status: 500 }
    );
  }
}
