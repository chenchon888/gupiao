import { NextRequest, NextResponse } from 'next/server';
import { getRealKLine, getRealMinuteData } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code') || '';
  const period = searchParams.get('period') || 'day';
  if (!code) return NextResponse.json({ success: false, error: '股票代码不能为空' }, { status: 400 });
  try {
    const data = period === 'minute'
      ? await getRealMinuteData(code)
      : await getRealKLine(code, period === 'week' || period === 'month' ? period : 'day', 240);
    return cachedJson({ success: true, data }, 'kline');
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '获取真实K线失败' }, { status: 502 });
  }
}
