import { NextResponse } from 'next/server';
import { getStockQuote } from '@/lib/stock-api';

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
    const quote = await getStockQuote(code);
    return NextResponse.json({ success: true, data: quote });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取行情失败' },
      { status: 500 }
    );
  }
}
