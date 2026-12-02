import { NextResponse } from 'next/server';
import { getRealQuote, type RealQuoteData } from '@/lib/real-stock-api';
import { cachedJson } from '@/lib/utils';

async function loadQuotes(codes: string[]) {
  if (!codes.length || codes.length > 100) return NextResponse.json({ success: false, error: '请提供 1～100 个股票代码' }, { status: 400 });
  const results = await Promise.allSettled([...new Set(codes)].map((code) => getRealQuote(code)));
  const quotes: Record<string, RealQuoteData> = {};
  const errors: string[] = [];
  results.forEach((result, index) => {
    const code = [...new Set(codes)][index];
    if (result.status === 'fulfilled') quotes[code] = result.value;
    else errors.push(`${code}: ${result.reason instanceof Error ? result.reason.message : '行情失败'}`);
  });
  if (!Object.keys(quotes).length) return NextResponse.json({ success: false, error: errors.join('；') || '未获取到行情' }, { status: 502 });
  return cachedJson({ success: true, data: quotes, errors }, 'quote');
}
export async function GET(request: Request) {
  const codes = (new URL(request.url).searchParams.get('codes') || '').split(',').map((code) => code.trim()).filter(Boolean);
  return loadQuotes(codes);
}
export async function POST(request: Request) {
  try {
    const body = await request.json() as { codes?: string[] };
    if (!Array.isArray(body.codes) || body.codes.some((code) => typeof code !== 'string')) return NextResponse.json({ success: false, error: 'codes 必须为股票代码字符串数组' }, { status: 400 });
    return loadQuotes(body.codes.map((code) => code.trim()).filter(Boolean));
  } catch {
    return NextResponse.json({ success: false, error: '请求 JSON 格式错误' }, { status: 400 });
  }
}
