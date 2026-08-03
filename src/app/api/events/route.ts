import { NextRequest, NextResponse } from 'next/server';
import { MARKET_EVENTS } from '@/lib/events/event-data';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date');

  let events = MARKET_EVENTS;

  if (date) {
    events = events.filter(e => e.date === date);
  }

  // 按日期排序
  events.sort((a, b) => {
    const ma = parseInt(a.date.replace('月', '').replace('日', ''));
    const mb = parseInt(b.date.replace('月', '').replace('日', ''));
    if (ma !== mb) return ma - mb;
    return a.id.localeCompare(b.id);
  });

  return NextResponse.json({ success: true, data: events });
}