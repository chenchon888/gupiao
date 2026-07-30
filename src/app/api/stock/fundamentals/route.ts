import { NextResponse } from 'next/server';
import { getFundamentals } from '@/lib/stock-api';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get('code') || '';
  const name = searchParams.get('name') || undefined;

  if (!code) {
    return NextResponse.json(
      { success: false, error: '股票代码不能为空' },
      { status: 400 }
    );
  }

  try {
    const fundamentals = await getFundamentals(code, name);
    return NextResponse.json({ success: true, data: fundamentals });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取基本面失败' },
      { status: 500 }
    );
  }
}
