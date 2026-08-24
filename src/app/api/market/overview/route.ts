import { NextResponse } from 'next/server';
import { getRealQuote } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

const INDEX_CODES = [
  { code: 'SH000001', name: '上证指数' },
  { code: 'SZ399001', name: '深证成指' },
  { code: 'SZ399006', name: '创业板指' },
  { code: 'SH000300', name: '沪深300' },
  { code: 'SH000688', name: '科创50' },
];

export async function GET() {
  try {
    const results = await Promise.allSettled(
      INDEX_CODES.map(idx => getRealQuote(idx.code))
    );

    const indices: Array<{ code: string; name: string; price: number; changePercent: number; change: number }> = [];
    results.forEach((result, i) => {
      if (result.status === 'fulfilled' && result.value) {
        indices.push({
          code: INDEX_CODES[i].code,
          name: INDEX_CODES[i].name,
          price: result.value.price,
          changePercent: result.value.changePercent,
          change: result.value.change,
        });
      }
    });

    return cachedJson({ success: true, data: { indices } }, 'market');
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取市场概览失败' },
      { status: 500 }
    );
  }
}