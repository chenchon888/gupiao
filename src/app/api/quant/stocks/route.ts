import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { HOT_STOCKS } from '@/lib/stock-api';

// GET /api/quant/stocks - 获取量化分析股票池
export async function GET() {
  try {
    const result = await query(
      'SELECT id, full_code, name, added_at, is_active FROM quant_stocks WHERE is_active = true ORDER BY added_at DESC'
    );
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
    console.error('Failed to fetch quant stocks from DB, using fallback:', error);
    // 数据库不可用时，返回默认股票池
    const fallbackStocks = HOT_STOCKS.slice(0, 20).map(s => ({
      fullCode: s.fullCode,
      name: s.name,
      addedAt: new Date().toISOString(),
      isActive: true,
    }));
    return NextResponse.json({
      success: true,
      data: fallbackStocks,
      fallback: true,
    });
  }
}

// POST /api/quant/stocks - 添加股票到量化池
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

    const result = await query(
      'INSERT INTO quant_stocks (full_code, name) VALUES ($1, $2) ON CONFLICT (full_code) DO UPDATE SET is_active = true RETURNING id, full_code, name, added_at',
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
  } catch (error) {
    console.error('Failed to add quant stock:', error);
    return NextResponse.json(
      { success: false, error: '添加量化股票失败，请确保数据库已启动' },
      { status: 500 }
    );
  }
}

// DELETE /api/quant/stocks - 从量化池删除股票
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

    await query(
      'UPDATE quant_stocks SET is_active = false WHERE full_code = $1',
      [fullCode]
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Failed to delete quant stock:', error);
    return NextResponse.json(
      { success: false, error: '删除量化股票失败，请确保数据库已启动' },
      { status: 500 }
    );
  }
}
