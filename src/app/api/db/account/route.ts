import { NextRequest, NextResponse } from 'next/server';
import { isDatabaseAvailable, getAccount } from '@/lib/db';

export async function GET(request: NextRequest) {
  const accountId = request.nextUrl.searchParams.get('accountId') || '1';

  if (await isDatabaseAvailable()) {
    const account = await getAccount(parseInt(accountId));
    if (account) {
      return NextResponse.json({
        success: true,
        source: 'database',
        data: {
          id: account.id,
          name: account.name,
          initialCapital: parseFloat(account.initial_capital),
          currentCapital: parseFloat(account.current_capital),
          totalAssets: parseFloat(account.total_assets),
          positionValue: parseFloat(account.position_value),
          profit: parseFloat(account.profit),
          profitPct: parseFloat(account.profit_pct),
          maxDrawdown: parseFloat(account.max_drawdown),
          createTime: account.create_time,
          updateTime: account.update_time,
        },
      });
    }
  }

  return NextResponse.json({ success: false, error: 'Account not found' });
}
