/**
 * 数据库访问层
 * 封装所有 PostgreSQL 查询，供 API 路由调用
 */

import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/stockai';

let pool: Pool | null = null;

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30000,
    });
  }
  return pool;
}

// 通用查询函数
export async function query(text: string, params?: unknown[]) {
  const p = getPool();
  return p.query(text, params);
}

// 检查数据库是否可用
export async function isDatabaseAvailable(): Promise<boolean> {
  try {
    const p = getPool();
    await p.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

// ============================================================
// 行情查询
// ============================================================

// 获取最新一条行情
export async function getLatestQuote(fullCode: string) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT q.*, s.name, s.industry, s.code, s.market
     FROM quotes q
     JOIN stocks s ON q.full_code = s.full_code
     WHERE q.full_code = $1
     ORDER BY q.quote_time DESC
     LIMIT 1`,
    [fullCode]
  );
  return rows[0] || null;
}

// 获取多只股票最新行情
export async function getLatestQuotes(fullCodes: string[]) {
  if (fullCodes.length === 0) return [];
  const p = getPool();
  const placeholders = fullCodes.map((_, i) => `$${i + 1}`).join(',');
  const { rows } = await p.query(
    `SELECT DISTINCT ON (q.full_code) q.*, s.name, s.industry, s.code, s.market
     FROM quotes q
     JOIN stocks s ON q.full_code = s.full_code
     WHERE q.full_code IN (${placeholders})
     ORDER BY q.full_code, q.quote_time DESC`,
    fullCodes
  );
  return rows;
}

// 获取行情历史（用于分时图）
export async function getQuoteHistory(fullCode: string, limit = 240) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT price, volume, quote_time
     FROM quotes
     WHERE full_code = $1
     ORDER BY quote_time DESC
     LIMIT $2`,
    [fullCode, limit]
  );
  return rows.reverse();
}

// ============================================================
// K线查询
// ============================================================

export async function getKlines(fullCode: string, period = 'day', limit = 365) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT trade_date as date, open, close, high, low, volume, amount
     FROM klines
     WHERE full_code = $1 AND period = $2
     ORDER BY trade_date DESC
     LIMIT $3`,
    [fullCode, period, limit]
  );
  return rows.reverse();
}

// ============================================================
// 股票搜索
// ============================================================

export async function searchStocks(keyword: string) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT code, market, full_code, name, industry
     FROM stocks
     WHERE is_active = TRUE
       AND (code ILIKE $1 OR name ILIKE $1 OR full_code ILIKE $1)
     ORDER BY code
     LIMIT 20`,
    [`%${keyword}%`]
  );
  return rows;
}

// 获取所有活跃股票
export async function getActiveStocks() {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT code, market, full_code, name, industry FROM stocks WHERE is_active = TRUE ORDER BY code`
  );
  return rows;
}

// ============================================================
// 自选股
// ============================================================

export async function getWatchlist() {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT w.full_code, w.name, w.sort_order, w.added_at
     FROM watchlist w
     ORDER BY w.sort_order, w.added_at DESC`
  );
  return rows;
}

export async function addToWatchlist(fullCode: string, name: string) {
  const p = getPool();
  await p.query(
    `INSERT INTO watchlist (full_code, name) VALUES ($1, $2)
     ON CONFLICT (full_code) DO NOTHING`,
    [fullCode, name]
  );
}

export async function removeFromWatchlist(fullCode: string) {
  const p = getPool();
  await p.query(`DELETE FROM watchlist WHERE full_code = $1`, [fullCode]);
}

// ============================================================
// 模拟盘账户
// ============================================================

export async function getAccount(accountId = 1) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT * FROM sim_accounts WHERE id = $1`,
    [accountId]
  );
  return rows[0] || null;
}

export async function getPositions(accountId = 1) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT p.*, 
            (SELECT price FROM quotes q WHERE q.full_code = p.full_code ORDER BY quote_time DESC LIMIT 1) as current_price
     FROM positions p
     WHERE p.account_id = $1 AND p.quantity > 0`,
    [accountId]
  );
  return rows;
}

export async function getTrades(accountId = 1, limit = 100) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT * FROM trades WHERE account_id = $1 ORDER BY trade_time DESC LIMIT $2`,
    [accountId, limit]
  );
  return rows;
}

export async function createTrade(params: {
  accountId: number;
  fullCode: string;
  direction: 'BUY' | 'SELL';
  price: number;
  quantity: number;
  amount: number;
  commission: number;
  tax: number;
}) {
  const p = getPool();
  const { rows } = await p.query(
    `INSERT INTO trades (account_id, full_code, direction, price, quantity, amount, commission, tax)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [params.accountId, params.fullCode, params.direction, params.price, params.quantity, params.amount, params.commission, params.tax]
  );
  return rows[0];
}

export async function getOrders(accountId = 1) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT * FROM orders WHERE account_id = $1 AND status = 'PENDING' ORDER BY order_time DESC`,
    [accountId]
  );
  return rows;
}

export async function getEquityCurve(accountId = 1, days = 30) {
  const p = getPool();
  const { rows } = await p.query(
    `SELECT snapshot_date, total_assets, cash, market_value, daily_pnl
     FROM equity_curve
     WHERE account_id = $1
     ORDER BY snapshot_date DESC
     LIMIT $2`,
    [accountId, days]
  );
  return rows.reverse();
}
