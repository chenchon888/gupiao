import { NextResponse } from 'next/server';
import { getRealQuote } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') || '';

  if (!code) {
    return NextResponse.json(
      { success: false, error: '股票代码不能为空' },
      { status: 400 }
    );
  }

  try {
    const quote = await getRealQuote(code);
    if (!quote) {
      return NextResponse.json(
        { success: false, error: '未找到该股票行情数据' },
        { status: 404 }
      );
    }
    return cachedJson({ success: true, data: quote }, 'quote');
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取行情失败' },
      { status: 500 }
    );
  }
}
