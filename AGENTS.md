# 项目上下文 - StockAI 股票数据分析工具

## 项目概述
StockAI 是一个专业的股票数据分析工具网页应用，支持A股、港股、美股行情查询，提供K线图表、技术指标分析、基本面数据和自选股管理功能。

### 版本技术栈

- **Framework**: Next.js 16 (App Router)
- **Core**: React 19
- **Language**: TypeScript 5
- **UI 组件**: shadcn/ui (基于 Radix UI)
- **Styling**: Tailwind CSS 4
- **图表**: ECharts (echarts + echarts-for-react)
- **图标**: lucide-react

## 目录结构

```
├── public/                      # 静态资源
├── scripts/                     # 构建与启动脚本
├── src/
│   ├── app/                     # 页面路由与布局
│   │   ├── api/                 # API 路由
│   │   │   ├── stock/           # 股票相关接口
│   │   │   │   ├── search/      # 股票搜索
│   │   │   │   ├── quote/       # 实时行情
│   │   │   │   ├── quotes/      # 批量实时行情
│   │   │   │   ├── kline/       # K线数据
│   │   │   │   └── fundamentals/# 基本面数据
│   │   │   ├── market/          # 市场相关接口
│   │   │   │   └── overview/    # 市场概览
│   │   │   ├── real/            # 真实数据接口
│   │   │   │   ├── kline/       # 真实K线
│   │   │   │   ├── money-flow/  # 主力/散户资金流向
│   │   │   │   ├── quote/       # 真实行情
│   │   │   │   └── search/      # 真实搜索
│   │   │   ├── news/            # 新闻联播总结
│   │   │   │   └── summary/     # 新闻摘要接口
│   │   │   ├── monitor/         # 波段监控
│   │   │   │   └── stocks/      # 监控股票池管理
│   │   │   ├── quant/           # 量化分析
│   │   │   │   └── stocks/      # 量化股票池管理
│   │   │   ├── events/          # 事件日历
│   │   │   └── notify/          # 通知设置
│   │   ├── monitor/             # 波段监控页面
│   │   │   └── page.tsx         # 监控面板
│   │   ├── news/                # 新闻联播页面
│   │   │   └── page.tsx         # 新闻自动总结
│   │   ├── globals.css          # 全局样式
│   │   ├── layout.tsx           # 根布局
│   │   └── page.tsx             # 首页（主应用）
│   ├── components/              # 业务组件
│   │   ├── ui/                  # Shadcn UI 组件库
│   │   ├── side-nav.tsx         # 左侧导航栏
│   │   ├── app-layout.tsx       # 应用布局（含侧边栏）
│   │   ├── stock-header.tsx     # 顶部导航+搜索
│   │   ├── stock-quote-card.tsx # 行情卡片
│   │   ├── kline-chart.tsx      # K线图表
│   │   ├── technical-indicators.tsx # 技术指标
│   │   ├── fundamentals-panel.tsx   # 基本面面板
│   │   ├── market-overview-panel.tsx # 市场概览
│   │   ├── watchlist-sidebar.tsx    # 自选股侧边栏
│   │   ├── stock-pool-list.tsx     # 股票池列表（波段监控）
│   │   ├── alert-panel.tsx         # 预警面板（波段监控）
│   │   └── intraday-chart.tsx      # 分时图（波段监控）
│   ├── hooks/                   # 自定义 Hooks
│   │   ├── use-theme.tsx        # 主题切换
│   │   ├── use-watchlist.ts     # 自选股管理
│   │   └── use-monitor.ts       # 波段监控 Hook
│   ├── lib/                     # 工具库
│   │   ├── utils.ts             # 通用工具函数
│   │   ├── stock-api.ts         # 股票数据 API 封装
│   │   ├── stock-indicators.ts  # 技术指标计算
│   │   └── monitor-api.ts       # 波段监控数据生成
│   ├── types/                   # 类型定义
│   │   └── stock.ts             # 股票相关类型
│   └── server.ts                # 自定义服务端入口
├── DESIGN.md                    # 设计规范
├── next.config.ts               # Next.js 配置
├── package.json                 # 项目依赖管理
└── tsconfig.json                # TypeScript 配置
```

- 项目文件默认初始化到 `src/` 目录下。

## 核心功能模块

### 1. 股票行情查询 (`stock-quote-card.tsx`)
- 显示实时价格、涨跌幅、开高低收、成交量、成交额等
- 红涨绿跌配色（A股传统）
- 支持一键添加/移除自选股

### 2. K线图表 (`kline-chart.tsx`)
- 基于 ECharts 蜡烛图
- 支持日K、周K、月K切换
- MA5/MA10/MA20/MA60 均线叠加
- 成交量柱状图
- 支持缩放、十字光标、tooltip

### 3. 技术分析 (`technical-indicators.tsx`)
- MACD（DIF/DEA/MACD柱）
- KDJ（K/D/J三线）
- RSI（RSI6/RSI12/RSI24）
- 布林带 BOLL（上轨/中轨/下轨+收盘价）

### 4. 基本面数据 (`fundamentals-panel.tsx`)
- 公司信息（名称、行业、上市日期、总股本等）
- 估值指标（PE、PB、市值）
- 财务数据表（营收、净利润、EPS、ROE、毛利率等）

### 5. 自选股管理 (`use-watchlist.ts` + `watchlist-sidebar.tsx`)
- localStorage 本地存储
- 支持添加/删除
- 实时行情展示
- 热门推荐快速添加

### 6. 市场概览 (`market-overview-panel.tsx`)
- 主要指数（上证、深证、创业板、沪深300）
- 涨跌家数分布
- 涨停/跌停数量
- 总成交额、市场热度

### 7. 波段监控系统

#### 7.1 标的筛选 - 动态股票池 (`stock-pool-list.tsx` + `monitor-api.ts`)
- 每日自动刷新选股池，提供手动刷新按钮
- 筛选规则：
  - 流动性：近5个交易日日均成交额 ≥ 3亿元
  - 波动属性：近5日平均日内振幅 ≥ 5%
  - 风险过滤：剔除ST/*ST、退市预警、连续一字涨跌停
  - 池内数量：20-30只人气股
- 股票池列表展示：代码、名称、现价、涨跌幅、5日成交额均值、5日振幅均值、题材标签
- 支持点击个股查看详情（分时图+股票信息卡）

#### 7.2 实时监控 + 波段预警 (`use-monitor.ts` + `alert-panel.tsx`)
- 监控股票池内所有个股的分时行情（2秒/次模拟更新）
- 当日振幅 < 4% 的个股不触发买卖判断
- 波段区间：基于近5日波动自动计算「低吸区间」和「高抛区间」
- 四种预警类型：
  - 黄色：低吸关注（进入低吸区间）
  - 红色：超跌关注（跌破低吸区间下沿）
  - 绿色：高抛关注（进入高抛区间）
  - 紫色：超涨关注（突破高抛区间上沿）
- 预警面板：实时滚动展示，带时间戳、预警类型、当前价、目标区间
- 浏览器 Notification API 弹窗提醒
- Web Audio API 声音提醒
- 同股同类预警 1 分钟冷却防刷屏
- 顶部状态栏：监控股票数、今日预警数、市场状态、涨跌数

#### 7.3 分时图 (`intraday-chart.tsx`)
- ECharts 分时走势图 + 均价线 + 成交量柱
- 低吸/高抛区间背景色标注
- 昨收价虚线参考
- 当前价高亮点 + 右侧价格标签
- 十字光标跟随 + 详细 tooltip

### 8. 资金流向分析 (`money-flow-panel.tsx` + `/api/real/money-flow`)
- 基于腾讯财经真实分时数据，逐分钟分析资金流向
- 分类：主力资金（单笔≥100万）、中户资金（10万~100万）、散户资金（<10万）
- 主力伪装检测：智能识别异常行为（对倒出货、托盘减持、掩护出货等）
- 可视化展示：买入/卖出比例进度条、净额汇总、异常预警提示

### 9. 新闻联播自动总结 (`/api/news/summary` + `src/app/news/page.tsx`)
- 自动搜索并分类整理每日财经新闻
- 分类：AI与制造业、金融政策、国际动态、基建交通、消费内需、绿色发展等
- 30分钟缓存，支持手动刷新
- 关键词搜索过滤，展开/折叠分类显示
- 备用数据机制（搜索失败时自动使用模板数据）

### 10. 股票池管理
- **波段监控股票池**：`/api/monitor/stocks`（GET/POST/DELETE）
- **量化分析股票池**：`/api/quant/stocks`（GET/POST/DELETE）
- 支持清空全部（`DELETE ?fullCode=all`）
- 使用JSON文件持久化存储（数据库不可用时）
- 首次初始化默认股票池，清空后不再自动填充

## 数据来源说明
当前使用模拟数据（基于种子的确定性随机生成），结构完全对齐真实股票API数据格式。
后续接入真实数据源时，只需修改 `src/lib/stock-api.ts` 中的函数实现，
保持返回类型不变即可无缝切换。

## 主题系统
- 默认深色主题（金融交易终端风格）
- 支持深色/浅色切换
- 主题偏好持久化到 localStorage
- 通过 `useTheme` Hook 访问和切换

## 包管理规范

**仅允许使用 pnpm** 作为包管理器，**严禁使用 npm 或 yarn**。
**常用命令**：
- 安装依赖：`pnpm add <package>`
- 安装开发依赖：`pnpm add -D <package>`
- 安装所有依赖：`pnpm install`
- 移除依赖：`pnpm remove <package>`

## 开发规范

### 编码规范

- 默认按 TypeScript `strict` 心智写代码；优先复用当前作用域已声明的变量、函数、类型和导入，禁止引用未声明标识符或拼错变量名。
- 禁止隐式 `any` 和 `as any`；函数参数、返回值、解构项、事件对象、`catch` 错误在使用前应有明确类型或先完成类型收窄，并清理未使用的变量和导入。
- 数字显示使用 `tabular-nums` 字体变体，确保对齐
- 涨色使用 `text-red-500`，跌色使用 `text-green-500`

### next.config 配置规范

- 配置的路径不要写死绝对路径，必须使用 path.resolve(__dirname, ...)、import.meta.dirname 或 process.cwd() 动态拼接。

### Hydration 问题防范

1. 严禁在 JSX 渲染逻辑中直接使用 typeof window、Date.now()、Math.random() 等动态数据。**必须使用 'use client' 并配合 useEffect + useState 确保动态内容仅在客户端挂载后渲染**；同时严禁非法 HTML 嵌套（如 `<p>` 嵌套 `<div>`）。
2. **禁止使用 head 标签**，优先使用 metadata

## UI 设计与组件规范

- 模板默认预装核心组件库 `shadcn/ui`，位于`src/components/ui/`目录下
- Next.js 项目**必须默认**采用 shadcn/ui 组件、风格和规范
- 设计风格遵循 DESIGN.md：专业、克制、数据驱动、交易终端氛围
- 动效克制，以功能性为主，避免装饰性动画
