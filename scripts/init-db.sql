-- ============================================================
-- StockAI 本地数据库 Schema
-- 数据库：PostgreSQL 14+
-- 用途：存储实时行情、历史K线、持仓、交易记录
-- ============================================================

-- 1. 股票基本信息表
CREATE TABLE IF NOT EXISTS stocks (
  id SERIAL PRIMARY KEY,
  code VARCHAR(10) NOT NULL,           -- 股票代码（如 600519）
  market VARCHAR(5) NOT NULL,          -- 市场（SH/SZ/HK/US）
  full_code VARCHAR(15) NOT NULL UNIQUE, -- 完整代码（如 SH600519）
  name VARCHAR(50) NOT NULL,           -- 股票名称
  industry VARCHAR(50),                -- 所属行业
  list_date DATE,                      -- 上市日期
  total_shares BIGINT,                 -- 总股本
  float_shares BIGINT,                 -- 流通股本
  is_active BOOLEAN DEFAULT TRUE,      -- 是否活跃（用于筛选）
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 2. 实时行情快照表（每分钟一条）
CREATE TABLE IF NOT EXISTS quotes (
  id BIGSERIAL PRIMARY KEY,
  full_code VARCHAR(15) NOT NULL,      -- 关联股票代码
  price DECIMAL(12, 4) NOT NULL,       -- 当前价
  pre_close DECIMAL(12, 4),            -- 昨收价
  open DECIMAL(12, 4),                 -- 开盘价
  high DECIMAL(12, 4),                 -- 最高价
  low DECIMAL(12, 4),                  -- 最低价
  volume BIGINT,                       -- 成交量（股）
  amount DECIMAL(18, 4),               -- 成交额（元）
  change_val DECIMAL(12, 4),           -- 涨跌额
  change_pct DECIMAL(8, 4),            -- 涨跌幅（%）
  turnover_rate DECIMAL(8, 4),         -- 换手率（%）
  pe DECIMAL(12, 4),                   -- 市盈率
  pb DECIMAL(12, 4),                   -- 市净率
  market_cap DECIMAL(18, 4),           -- 总市值
  float_market_cap DECIMAL(18, 4),     -- 流通市值
  quote_time TIMESTAMP NOT NULL,       -- 行情时间
  created_at TIMESTAMP DEFAULT NOW()
);

-- 3. 日K线历史表
CREATE TABLE IF NOT EXISTS klines (
  id BIGSERIAL PRIMARY KEY,
  full_code VARCHAR(15) NOT NULL,
  period VARCHAR(5) NOT NULL DEFAULT 'day', -- day/week/month
  trade_date DATE NOT NULL,            -- 交易日期
  open DECIMAL(12, 4) NOT NULL,
  close DECIMAL(12, 4) NOT NULL,
  high DECIMAL(12, 4) NOT NULL,
  low DECIMAL(12, 4) NOT NULL,
  volume BIGINT,
  amount DECIMAL(18, 4),
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(full_code, period, trade_date)
);

-- 4. 自选股表
CREATE TABLE IF NOT EXISTS watchlist (
  id SERIAL PRIMARY KEY,
  full_code VARCHAR(15) NOT NULL,
  name VARCHAR(50) NOT NULL,
  sort_order INTEGER DEFAULT 0,        -- 排序
  added_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(full_code)
);

-- 5. 模拟盘账户表
CREATE TABLE IF NOT EXISTS sim_accounts (
  id SERIAL PRIMARY KEY,
  account_name VARCHAR(50) NOT NULL DEFAULT '默认账户',
  initial_capital DECIMAL(18, 4) NOT NULL DEFAULT 1000000, -- 初始资金
  current_cash DECIMAL(18, 4) NOT NULL DEFAULT 1000000,    -- 当前现金
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- 6. 持仓表
CREATE TABLE IF NOT EXISTS positions (
  id SERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES sim_accounts(id) ON DELETE CASCADE,
  full_code VARCHAR(15) NOT NULL,
  stock_name VARCHAR(50) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 0,     -- 持仓数量
  available_qty INTEGER NOT NULL DEFAULT 0, -- 可用数量（T+1）
  avg_cost DECIMAL(12, 4) NOT NULL DEFAULT 0, -- 成本价
  total_cost DECIMAL(18, 4) NOT NULL DEFAULT 0, -- 总成本
  open_date DATE NOT NULL,                 -- 建仓日期
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(account_id, full_code)
);

-- 7. 交易流水表
CREATE TABLE IF NOT EXISTS trades (
  id BIGSERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES sim_accounts(id) ON DELETE CASCADE,
  full_code VARCHAR(15) NOT NULL,
  stock_name VARCHAR(50) NOT NULL,
  direction VARCHAR(4) NOT NULL,           -- BUY/SELL
  price DECIMAL(12, 4) NOT NULL,           -- 成交价
  quantity INTEGER NOT NULL,               -- 成交数量
  amount DECIMAL(18, 4) NOT NULL,          -- 成交金额
  commission DECIMAL(12, 4) DEFAULT 0,     -- 佣金
  stamp_tax DECIMAL(12, 4) DEFAULT 0,      -- 印花税
  total_fee DECIMAL(12, 4) DEFAULT 0,      -- 总手续费
  trade_time TIMESTAMP NOT NULL,           -- 成交时间
  created_at TIMESTAMP DEFAULT NOW()
);

-- 8. 限价委托表
CREATE TABLE IF NOT EXISTS orders (
  id BIGSERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES sim_accounts(id) ON DELETE CASCADE,
  full_code VARCHAR(15) NOT NULL,
  stock_name VARCHAR(50) NOT NULL,
  direction VARCHAR(4) NOT NULL,           -- BUY/SELL
  price DECIMAL(12, 4) NOT NULL,           -- 委托价
  quantity INTEGER NOT NULL,               -- 委托数量
  filled_qty INTEGER DEFAULT 0,            -- 已成交数量
  status VARCHAR(10) DEFAULT 'PENDING',    -- PENDING/FILLED/CANCELLED
  order_time TIMESTAMP DEFAULT NOW(),
  filled_time TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- 9. 资金曲线表（每日快照）
CREATE TABLE IF NOT EXISTS equity_curve (
  id BIGSERIAL PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES sim_accounts(id) ON DELETE CASCADE,
  snapshot_date DATE NOT NULL,
  total_assets DECIMAL(18, 4) NOT NULL,    -- 总资产
  cash DECIMAL(18, 4) NOT NULL,            -- 现金
  market_value DECIMAL(18, 4) NOT NULL,    -- 持仓市值
  daily_pnl DECIMAL(18, 4) DEFAULT 0,      -- 当日盈亏
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(account_id, snapshot_date)
);

-- ============================================================
-- 索引优化
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_quotes_full_code_time ON quotes(full_code, quote_time DESC);
CREATE INDEX IF NOT EXISTS idx_quotes_time ON quotes(quote_time DESC);
CREATE INDEX IF NOT EXISTS idx_klines_code_period_date ON klines(full_code, period, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_positions_account ON positions(account_id);
CREATE INDEX IF NOT EXISTS idx_trades_account_time ON trades(account_id, trade_time DESC);
CREATE INDEX IF NOT EXISTS idx_orders_account_status ON orders(account_id, status);
CREATE INDEX IF NOT EXISTS idx_equity_account_date ON equity_curve(account_id, snapshot_date DESC);

-- ============================================================
-- 初始化默认账户
-- ============================================================
INSERT INTO sim_accounts (account_name, initial_capital, current_cash)
VALUES ('默认账户', 1000000, 1000000)
ON CONFLICT DO NOTHING;

-- ============================================================
-- 预置常用股票（10-20只人气股）
-- ============================================================
INSERT INTO stocks (code, market, full_code, name, industry) VALUES
  ('600519', 'SH', 'SH600519', '贵州茅台', '白酒'),
  ('000858', 'SZ', 'SZ000858', '五粮液', '白酒'),
  ('000001', 'SZ', 'SZ000001', '平安银行', '银行'),
  ('600036', 'SH', 'SH600036', '招商银行', '银行'),
  ('601318', 'SH', 'SH601318', '中国平安', '保险'),
  ('000333', 'SZ', 'SZ000333', '美的集团', '家电'),
  ('002594', 'SZ', 'SZ002594', '比亚迪', '新能源汽车'),
  ('300750', 'SZ', 'SZ300750', '宁德时代', '电池'),
  ('601012', 'SH', 'SH601012', '隆基绿能', '光伏'),
  ('600900', 'SH', 'SH600900', '长江电力', '电力'),
  ('601888', 'SH', 'SH601888', '中国中免', '旅游零售'),
  ('000568', 'SZ', 'SZ000568', '泸州老窖', '白酒'),
  ('600276', 'SH', 'SH600276', '恒瑞医药', '医药'),
  ('300059', 'SZ', 'SZ300059', '东方财富', '券商'),
  ('601899', 'SH', 'SH601899', '紫金矿业', '有色金属'),
  ('002475', 'SZ', 'SZ002475', '立讯精密', '消费电子'),
  ('600030', 'SH', 'SH600030', '中信证券', '券商'),
  ('601398', 'SH', 'SH601398', '工商银行', '银行'),
  ('600585', 'SH', 'SH600585', '海螺水泥', '建材'),
  ('000725', 'SZ', 'SZ000725', '京东方A', '面板')
ON CONFLICT (full_code) DO NOTHING;

-- ============================================================
-- 10. 波段监控股票池表
-- ============================================================
CREATE TABLE IF NOT EXISTS monitor_stocks (
  id SERIAL PRIMARY KEY,
  full_code VARCHAR(15) NOT NULL,
  name VARCHAR(50) NOT NULL,
  added_at TIMESTAMP DEFAULT NOW(),
  is_active BOOLEAN DEFAULT TRUE,
  UNIQUE(full_code)
);

-- ============================================================
-- 11. 量化分析股票池表
-- ============================================================
CREATE TABLE IF NOT EXISTS quant_stocks (
  id SERIAL PRIMARY KEY,
  full_code VARCHAR(15) NOT NULL,
  name VARCHAR(50) NOT NULL,
  added_at TIMESTAMP DEFAULT NOW(),
  is_active BOOLEAN DEFAULT TRUE,
  UNIQUE(full_code)
);

-- ============================================================
-- 12. 事件日历表
-- ============================================================
CREATE TABLE IF NOT EXISTS market_events (
  id SERIAL PRIMARY KEY,
  event_date DATE NOT NULL,
  title VARCHAR(200) NOT NULL,
  sector VARCHAR(100),
  stocks TEXT,  -- JSON array of stock names
  source VARCHAR(50),  -- manual/auto
  created_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================
-- 初始化波段监控股票池（预置10只人气股）
-- ============================================================
INSERT INTO monitor_stocks (full_code, name) VALUES
  ('SH600519', '贵州茅台'),
  ('SZ000858', '五粮液'),
  ('SZ000001', '平安银行'),
  ('SH600036', '招商银行'),
  ('SH601318', '中国平安'),
  ('SZ000333', '美的集团'),
  ('SZ002594', '比亚迪'),
  ('SZ300750', '宁德时代'),
  ('SH601012', '隆基绿能'),
  ('SZ000725', '京东方A')
ON CONFLICT (full_code) DO NOTHING;

-- ============================================================
-- 初始化量化分析股票池（预置10只人气股）
-- ============================================================
INSERT INTO quant_stocks (full_code, name) VALUES
  ('SH600519', '贵州茅台'),
  ('SZ000858', '五粮液'),
  ('SZ000001', '平安银行'),
  ('SH600036', '招商银行'),
  ('SH601318', '中国平安'),
  ('SZ000333', '美的集团'),
  ('SZ002594', '比亚迪'),
  ('SZ300750', '宁德时代'),
  ('SH601012', '隆基绿能'),
  ('SZ000725', '京东方A')
ON CONFLICT (full_code) DO NOTHING;
