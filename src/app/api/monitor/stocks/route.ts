import { NextRequest, NextResponse } from 'next/server';
import { query } from '@/lib/db';
import { generateStockPool } from '@/lib/monitor-api';
import fs from 'fs';
import path from 'path';

const DATA_FILE = path.join(process.cwd(), '.monitor-stocks.json');
const INIT_FLAG_FILE = path.join(process.cwd(), '.monitor-stocks-initialized');

interface StockRecord {
  fullCode: string;
  name: string;
  addedAt: string;
  isActive: boolean;
}

/** 从文件读取内存存储 */
function loadStocks(): StockRecord[] {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
    }
  } catch {}
  return [];
}

/** 保存到文件 */
function saveStocks(stocks: StockRecord[]) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(stocks), 'utf-8');
  } catch {}
}

// GET /api/monitor/stocks - 获取波段监控股票池
export async function GET() {
  try {
    const result = await query(
      'SELECT id, full_code, name, added_at, is_active FROM monitor_stocks WHERE is_active = true ORDER BY added_at DESC'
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
  } catch {
    // 数据库不可用，使用文件存储
    let stocks = loadStocks();
    // 仅在首次初始化时填充默认股票池，用户清空后不再重新生成
    if (stocks.length === 0 && !fs.existsSync(INIT_FLAG_FILE)) {
      const fallbackPool = generateStockPool();
      stocks = fallbackPool.map(s => ({
        fullCode: s.fullCode,
        name: s.name,
        addedAt: new Date().toISOString(),
        isActive: true,
      }));
      saveStocks(stocks);
      // 标记已初始化
      try { fs.writeFileSync(INIT_FLAG_FILE, '1', 'utf-8'); } catch {}
    }
    return NextResponse.json({
      success: true,
      data: stocks.filter(s => s.isActive),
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
      // 数据库不可用，使用文件存储
      const stocks = loadStocks();
      const existing = stocks.find(s => s.fullCode === fullCode);
      if (existing) {
        existing.isActive = true;
        existing.name = name;
      } else {
        stocks.push({
          fullCode,
          name,
          addedAt: new Date().toISOString(),
          isActive: true,
        });
      }
      saveStocks(stocks);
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
// DELETE /api/monitor/stocks?fullCode=all - 清空全部
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fullCode = searchParams.get('fullCode');

    // 清空全部
    if (fullCode === 'all') {
      try {
        await query('UPDATE monitor_stocks SET is_active = false');
        return NextResponse.json({ success: true });
      } catch {
        // 清空文件存储，保留初始化标记防止自动填充
        saveStocks([]);
        return NextResponse.json({ success: true, fallback: true });
      }
    }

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
      // 数据库不可用，使用文件存储
      const stocks = loadStocks();
      const stock = stocks.find(s => s.fullCode === fullCode);
      if (stock) {
        stock.isActive = false;
      }
      saveStocks(stocks);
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