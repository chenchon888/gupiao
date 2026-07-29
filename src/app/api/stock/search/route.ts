import { NextResponse } from 'next/server';
import { searchStock } from '@/lib/stock-api';
import { searchRealStock } from '@/lib/real-stock-api';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get('q') || '';

  try {
    // 优先使用真实搜索接口（支持所有A股、港股、美股）
    const realResults = await searchRealStock(keyword);
    
    if (realResults.length > 0) {
      return NextResponse.json({ success: true, data: realResults });
    }

    // 如果真实搜索无结果，降级到模拟数据
    const results = await searchStock(keyword);
    return NextResponse.json({ success: true, data: results });
  } catch (error) {
    console.error('搜索失败:', error);
    // 出错时降级到模拟数据
    const results = await searchStock(keyword);
    return NextResponse.json({ success: true, data: results });
  }
}
