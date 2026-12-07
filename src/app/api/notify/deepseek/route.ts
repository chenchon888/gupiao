import { NextRequest } from 'next/server';
import { testDeepSeekConnection } from '@/lib/risk-check';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({})) as { deepSeekKey?: unknown; deepSeekBaseUrl?: unknown };
  const result = await testDeepSeekConnection({
    key: typeof body.deepSeekKey === 'string' ? body.deepSeekKey.trim() : undefined,
    baseUrl: typeof body.deepSeekBaseUrl === 'string' ? body.deepSeekBaseUrl.trim() : undefined,
  });
  return Response.json({ success: result.success, data: result }, { status: result.success ? 200 : 400 });
}
