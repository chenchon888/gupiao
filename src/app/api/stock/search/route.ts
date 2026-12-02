import { NextResponse } from 'next/server';
import { searchRealStock } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get('q') || '';
  const mainBoardOnly = searchParams.get('mainBoardOnly') !== 'false';
  if (!keyword.trim()) return NextResponse.json({ success: false, error: '搜索关键词不能为空' }, { status: 400 });
  try {
    const results = await searchRealStock(keyword, mainBoardOnly);
    return cachedJson({ success: true, data: results }, 'search');
  } catch (error) {
    return NextResponse.json({ success: false, error: error instanceof Error ? error.message : '真实股票搜索失败' }, { status: 502 });
  }
}
