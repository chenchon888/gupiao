import { NextRequest, NextResponse } from 'next/server';
import { searchRealStock } from '@/lib/real-stock-api';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const q = searchParams.get('q') || '';

  try {
    const data = await searchRealStock(q);
    return NextResponse.json({ success: true, data });
  } catch (e) {
    return NextResponse.json(
      { success: false, error: e instanceof Error ? e.message : '搜索失败' },
      { status: 500 },
    );
  }
}
