# StockAI 本地化部署指南

## 架构概览

```
┌─────────────────────────────────────────────────────────┐
│  你的电脑 (本地部署)                                       │
│                                                         │
│  ┌──────────────┐    ┌──────────────┐    ┌───────────┐  │
│  │  Next.js 前端 │◄──►│  API 中间层   │◄──►│ PostgreSQL│  │
│  │  (浏览器访问) │    │  (Next.js)   │    │  (数据库)  │  │
│  └──────────────┘    └──────────────┘    └───────────┘  │
│         ▲                    ▲                            │
│         │                    │                            │
│  ┌──────────────┐    ┌──────────────┐                    │
│  │  数据采集服务  │───►│  腾讯财经API  │                    │
│  │  (定时任务)   │    │  (实时行情)   │                    │
│  └──────────────┘    └──────────────┘                    │
└─────────────────────────────────────────────────────────┘
```

## 一、环境准备

### 1. 安装 PostgreSQL

**Windows:**
1. 下载 PostgreSQL: https://www.postgresql.org/download/windows/
2. 安装时设置密码（建议 `postgres123`）
3. 默认端口 5432

**macOS:**
```bash
brew install postgresql
brew services start postgresql
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt install postgresql postgresql-contrib
sudo systemctl start postgresql
```

### 2. 创建数据库

```bash
# 连接 PostgreSQL
psql -U postgres

# 创建数据库
CREATE DATABASE stockdb;

# 退出
\q
```

### 3. 初始化表结构

```bash
# 导入 schema
psql -U postgres -d stockdb -f scripts/init-db.sql
```

### 4. 配置环境变量

在项目根目录创建 `.env.local` 文件：

```bash
# 数据库连接
DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/stockdb

# 数据采集配置
COLLECT_INTERVAL=5000
STOCK_CODES=SH600519,SZ000858,SZ300750,SZ002594,SH601318,SH600036,SZ000001,SH601012,SH600900,SH601888

# 交易账户
INITIAL_CAPITAL=1000000
```

## 二、启动服务

### 1. 安装依赖

```bash
pnpm install
```

### 2. 启动数据采集服务（终端1）

```bash
pnpm tsx scripts/collector.ts
```

输出示例：
```
=== Stock Data Collector ===
Database: postgresql://postgres:postgres123@localhost:5432/stockdb
Interval: 5000ms
Stocks: 10 codes
Press Ctrl+C to stop

[09:30:05] Saved 10 quotes
[09:30:10] Saved 10 quotes
[09:30:15] Saved 10 quotes
```

### 3. 启动 Web 服务（终端2）

```bash
pnpm dev
```

访问 http://localhost:3000

## 三、数据说明

### 表结构

| 表名 | 说明 | 数据量预估 |
|------|------|-----------|
| `realtime_quotes` | 实时行情快照 | 每只股票每5秒1条，10只股票每天约17万条 |
| `kline_daily` | 日K线历史 | 每只股票每天1条 |
| `positions` | 持仓记录 | 按交易次数 |
| `trades` | 交易流水 | 按交易次数 |
| `account` | 账户信息 | 1条 |

### 数据保留策略

默认保留30天数据，可修改 `scripts/collector.ts` 中的清理逻辑：

```typescript
// 清理30天前的实时行情数据
await client.query(`
  DELETE FROM realtime_quotes
  WHERE created_at < NOW() - INTERVAL '30 days'
`);
```

## 四、常用操作

### 查看最新行情

```sql
SELECT DISTINCT ON (stock_code)
  stock_code, stock_name, price, change_pct, volume, created_at
FROM realtime_quotes
ORDER BY stock_code, created_at DESC;
```

### 查看某只股票今日行情走势

```sql
SELECT price, change_pct, volume, created_at
FROM realtime_quotes
WHERE stock_code = '600519'
  AND DATE(created_at) = CURRENT_DATE
ORDER BY created_at;
```

### 导出CSV

```bash
psql -U postgres -d stockdb -c "
  COPY (
    SELECT * FROM realtime_quotes
    WHERE DATE(created_at) = CURRENT_DATE
  ) TO '/tmp/quotes_today.csv' WITH CSV HEADER;
"
```

### 添加新股票到监控列表

```sql
INSERT INTO watchlist (stock_code, stock_name, market)
VALUES ('601398', '工商银行', 'SH');
```

## 五、前端切换数据源

在 `src/lib/stock-api.ts` 中，将 `getStockQuote` 等函数改为调用数据库 API：

```typescript
// 原来：使用模拟数据
export async function getStockQuote(code: string): Promise<StockQuote> {
  return generateMockQuote(code);
}

// 改为：使用数据库数据
export async function getStockQuote(code: string): Promise<StockQuote> {
  const res = await fetch(`/api/db/quote?code=${code}`);
  const data = await res.json();
  return data.data;
}
```

## 六、性能优化建议

### 1. 数据分区（大数据量）

```sql
-- 按月分区实时行情表
CREATE TABLE realtime_quotes_2026_07 PARTITION OF realtime_quotes
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
```

### 2. 索引优化

已创建的索引：
- `idx_realtime_quotes_code_time` - 按股票+时间查询
- `idx_kline_daily_code_period` - 按股票+周期查询
- `idx_trades_time` - 按交易时间查询

### 3. 连接池配置

```typescript
const pool = new Pool({
  connectionString: DATABASE_URL,
  max: 20,           // 最大连接数
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000,
});
```

## 七、故障排查

### 问题1: 数据库连接失败

```bash
# 检查 PostgreSQL 是否运行
# Windows: 服务管理器查看 postgresql-x64-xx
# macOS: brew services list
# Linux: systemctl status postgresql
```

### 问题2: 数据采集无输出

```bash
# 检查网络是否能访问腾讯接口
curl -I https://qt.gtimg.cn/q=sh600519

# 检查 DATABASE_URL 是否正确
psql $DATABASE_URL -c "SELECT 1"
```

### 问题3: 前端显示无数据

```bash
# 检查数据库是否有数据
psql -U postgres -d stockdb -c "SELECT COUNT(*) FROM realtime_quotes;"

# 检查 API 是否正常
curl http://localhost:3000/api/db/quote?code=SH600519
```

## 八、定时任务（可选）

### Windows 任务计划程序

1. 打开「任务计划程序」
2. 创建基本任务
3. 触发器：每天 9:15（开盘前）
4. 操作：启动程序
   - 程序: `node`
   - 参数: `scripts/collector.ts`
   - 起始于: 项目目录

### Linux/macOS crontab

```bash
# 编辑 crontab
crontab -e

# 添加：每天 9:15 启动采集
15 9 * * 1-5 cd /path/to/stockai && pnpm tsx scripts/collector.ts >> logs/collector.log 2>&1
```

## 九、数据备份

```bash
# 备份整个数据库
pg_dump -U postgres stockdb > backup_$(date +%Y%m%d).sql

# 恢复
psql -U postgres -d stockdb < backup_20260721.sql
```

## 十、扩展功能

### 1. 添加更多数据源

可以接入：
- 新浪财经 API
- 东方财富 API
- Tushare（需要注册）
- AKShare（Python）

### 2. 量化回测

使用数据库中的历史数据进行回测：

```sql
-- 获取某股票近1年日K线
SELECT trade_date, open, high, low, close, volume
FROM kline_daily
WHERE stock_code = '600519'
  AND trade_date >= CURRENT_DATE - INTERVAL '1 year'
ORDER BY trade_date;
```

### 3. 实时监控告警

```typescript
// 在 collector.ts 中添加告警逻辑
if (quote.changePct > 5) {
  console.log(`⚠️ ${quote.name} 涨幅超过 5%: ${quote.changePct}%`);
  // 可以发送邮件、微信通知等
}
```

---

**技术支持**: 如有问题，检查 `logs/` 目录下的日志文件。
