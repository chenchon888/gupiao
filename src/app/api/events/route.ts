import { NextRequest, NextResponse } from 'next/server';
import { getEvents, saveEvents } from '@/lib/events/event-data';
import type { MarketEvent } from '@/types/stock';

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date');

  let events = getEvents();

  if (date) {
    events = events.filter((e: MarketEvent) => e.date === date);
  }

  // 按日期排序
  events.sort((a: MarketEvent, b: MarketEvent) => {
    const ma = parseInt(a.date.replace('月', '').replace('日', ''));
    const mb = parseInt(b.date.replace('月', '').replace('日', ''));
    if (ma !== mb) return ma - mb;
    return a.id.localeCompare(b.id);
  });

  return NextResponse.json({ success: true, data: events });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { event } = body as { event: MarketEvent };

    if (!event || !event.id || !event.date || !event.title) {
      return NextResponse.json(
        { success: false, error: '缺少必要字段' },
        { status: 400 }
      );
    }

    // 添加到事件列表
    const events = getEvents();
    events.push(event);
    saveEvents(events);

    return NextResponse.json({ success: true, data: event });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: '添加事件失败' },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { event } = body as { event: MarketEvent };

    if (!event || !event.id) {
      return NextResponse.json(
        { success: false, error: '缺少必要字段' },
        { status: 400 }
      );
    }

    const events = getEvents();
    const index = events.findIndex((e: MarketEvent) => e.id === event.id);
    if (index === -1) {
      return NextResponse.json(
        { success: false, error: '事件不存在' },
        { status: 404 }
      );
    }

    events[index] = event;
    saveEvents(events);

    return NextResponse.json({ success: true, data: event });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: '更新事件失败' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: '缺少事件ID' },
        { status: 400 }
      );
    }

    const events = getEvents();
    const filtered = events.filter((e: MarketEvent) => e.id !== id);
    saveEvents(filtered);

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: '删除事件失败' },
      { status: 500 }
    );
  }
}
