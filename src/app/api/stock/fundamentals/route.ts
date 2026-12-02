import { NextResponse } from 'next/server';
import { getFundamentals } from '@/lib/stock-api';

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get('code') || '';
  if (!code) return NextResponse.json({ success: false, error: '股票代码不能为空' }, { status: 400 });
  try {
    const fundamentals = await getFundamentals(code);
    return NextResponse.json({ success: true, data: fundamentals });
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '获取真实基本面失败' }, { status: 502 });
  }
}
