import { NextRequest, NextResponse } from 'next/server';
import { getRealKLine } from '@/lib/real-stock-api';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code') || '';
  const period = (searchParams.get('period') || 'day') as 'day' | 'week' | 'month';

  if (!code) {
    return NextResponse.json({ success: false, error: '股票代码不能为空' }, { status: 400 });
  }

  try {
    const data = await getRealKLine(code, period, 240);
    return NextResponse.json({ success: true, data });
  } catch (e) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : '获取K线失败' },
      { status: 500 },
    );
  }
}
