import { NextResponse } from 'next/server';
import { searchStock } from '@/lib/stock-api';
import { searchRealStock } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

/** 解码 Unicode 转义序列，如 \u4eac\u4e1c\u65b9A → 京东方A */
function decodeName(name: string): string {
  try {
    return name.replace(/\\u([\da-fA-F]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  } catch {
    return name;
  }
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const keyword = searchParams.get('q') || '';

  try {
    // 优先使用真实搜索接口（支持所有A股、港股、美股）
    const realResults = await searchRealStock(keyword);
    
    if (realResults.length > 0) {
      // 解码名称中的 Unicode 转义
      const decoded = realResults.map(r => ({
        ...r,
        name: decodeName(r.name),
      }));
      return cachedJson({ success: true, data: decoded }, 'search');
    }

    // 如果真实搜索无结果，降级到模拟数据
    const results = await searchStock(keyword);
    return cachedJson({ success: true, data: results }, 'search');
  } catch (error) {
    console.error('搜索失败:', error);
    // 出错时降级到模拟数据
    const results = await searchStock(keyword);
    return cachedJson({ success: true, data: results }, 'search');
  }
}