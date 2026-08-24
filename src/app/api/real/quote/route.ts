import { NextRequest, NextResponse } from 'next/server';
import { getRealQuote } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code') || '';

  if (!code) {
    return NextResponse.json({ success: false, error: '股票代码不能为空' }, { status: 400 });
  }

  try {
    const data = await getRealQuote(code);
    if (!data) {
      return NextResponse.json({ success: false, error: '未找到行情数据' }, { status: 404 });
    }
    return cachedJson({ success: true, data }, 'quote');
  } catch (e) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : '获取行情失败' },
      { status: 500 },
    );
  }
}
