import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { generateStockPool } from '@/lib/monitor-api';

// 内存存储（数据库不可用时的备用方案）
let inMemoryStocks: { fullCode: string; name: string; addedAt: string; isActive: boolean }[] = [];
let useInMemory = false;

// GET /api/monitor/stocks - 获取波段监控股票池
export async function GET() {
  try {
    const result = await query(
      'SELECT id, full_code, name, added_at, is_active FROM monitor_stocks WHERE is_active = true ORDER BY added_at DESC'
    );
    useInMemory = false;
    return NextResponse.json({
      success: true,
      data: result.rows.map(row => ({
        id: row.id,
        fullCode: row.full_code,
        name: row.name,
        addedAt: row.added_at,
        isActive: row.is_active,
      })),
    });
  } catch (error) {
    console.error('Failed to fetch monitor stocks from DB, using in-memory fallback:', error);
    useInMemory = true;
    // 如果内存中没有数据，使用默认股票池初始化
    if (inMemoryStocks.length === 0) {
      const fallbackPool = generateStockPool();
      inMemoryStocks = fallbackPool.map(s => ({
        fullCode: s.fullCode,
        name: s.name,
        addedAt: new Date().toISOString(),
        isActive: true,
      }));
    }
    return NextResponse.json({
      success: true,
      data: inMemoryStocks.filter(s => s.isActive),
      fallback: true,
    });
  }
}

// POST /api/monitor/stocks - 添加股票到监控池
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { fullCode, name } = body;

    if (!fullCode || !name) {
      return NextResponse.json(
        { success: false, error: '缺少必要参数' },
        { status: 400 }
      );
    }

    // 尝试数据库
    try {
      const result = await query(
        'INSERT INTO monitor_stocks (full_code, name) VALUES ($1, $2) ON CONFLICT (full_code) DO UPDATE SET is_active = true RETURNING id, full_code, name, added_at',
        [fullCode, name]
      );

      const row = result.rows[0];
      return NextResponse.json({
        success: true,
        data: {
          id: row.id,
          fullCode: row.full_code,
          name: row.name,
          addedAt: row.added_at,
        },
      });
    } catch {
      // 数据库不可用，使用内存存储
      useInMemory = true;
      const existing = inMemoryStocks.find(s => s.fullCode === fullCode);
      if (existing) {
        existing.isActive = true;
        existing.name = name;
      } else {
        inMemoryStocks.push({
          fullCode,
          name,
          addedAt: new Date().toISOString(),
          isActive: true,
        });
      }
      return NextResponse.json({
        success: true,
        data: { fullCode, name, addedAt: new Date().toISOString() },
        fallback: true,
      });
    }
  } catch (error) {
    console.error('Failed to add monitor stock:', error);
    return NextResponse.json(
      { success: false, error: '添加监控股票失败' },
      { status: 500 }
    );
  }
}

// DELETE /api/monitor/stocks - 从监控池删除股票
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fullCode = searchParams.get('fullCode');

    if (!fullCode) {
      return NextResponse.json(
        { success: false, error: '缺少股票代码' },
        { status: 400 }
      );
    }

    // 尝试数据库
    try {
      await query(
        'UPDATE monitor_stocks SET is_active = false WHERE full_code = $1',
        [fullCode]
      );
      return NextResponse.json({ success: true });
    } catch {
      // 数据库不可用，使用内存存储
      useInMemory = true;
      const stock = inMemoryStocks.find(s => s.fullCode === fullCode);
      if (stock) {
        stock.isActive = false;
      }
      return NextResponse.json({ success: true, fallback: true });
    }
  } catch (error) {
    console.error('Failed to delete monitor stock:', error);
    return NextResponse.json(
      { success: false, error: '删除监控股票失败' },
      { status: 500 }
    );
  }
}
