import { NextResponse } from 'next/server';
import { getRealQuote } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const codesParam = searchParams.get('codes') || '';

  if (!codesParam) {
    return NextResponse.json(
      { success: false, error: '股票代码不能为空，多个代码用逗号分隔' },
      { status: 400 }
    );
  }

  const codes = codesParam.split(',').map(c => c.trim()).filter(Boolean);

  try {
    const results = await Promise.allSettled(
      codes.map(code => getRealQuote(code))
    );

    const quotes: Record<string, any> = {};
    results.forEach((result, i) => {
      if (result.status === 'fulfilled' && result.value) {
        quotes[codes[i]] = result.value;
      }
    });

    return cachedJson({ success: true, data: quotes }, 'quote');
  } catch (error) {
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : '获取行情失败' },
      { status: 500 }
    );
  }
}