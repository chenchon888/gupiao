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
│   │   │   ├── monitor/         # 盘中监控
│   │   │   │   ├── signals/     # VWAP、放量与做T信号
│   │   │   │   └── stocks/      # 监控股票池管理
│   │   │   ├── holdings/        # 服务端持仓台账
│   │   │   │   └── support/     # 技术锚点与成本对照
│   │   │   ├── quant/           # 量化分析
│   │   │   │   ├── scan/        # 全市场真实快照扫描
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
│   │   ├── use-monitor.ts       # 盘中监控 Hook
│   │   └── use-sim-trading.ts   # 模拟交易费用与纪律
│   ├── lib/                     # 工具库
│   │   ├── utils.ts             # 通用工具函数
│   │   ├── stock-api.ts         # 股票数据 API 封装
│   │   ├── stock-indicators.ts  # 技术指标计算
│   │   ├── a-share.ts           # 请求超时、重试、节流与主板过滤
│   │   ├── real-stock-api.ts    # 腾讯真实行情、日K与分钟数据
│   │   ├── market-snapshot.ts   # 新浪全市场快照与上市日期
│   │   ├── quant-api.ts         # 真实量化扫描与服务端复核
│   │   ├── quant-strategies.ts  # 客户端安全策略常量与参数定义
│   │   ├── export-formatter.ts  # 前端 Markdown/CSV 导出与剪贴板降级
│   │   ├── dingtalk.ts          # 服务端钉钉签名与Markdown通知
│   │   └── monitor-api.ts       # VWAP、分钟增量与信号计算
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
- 公司信息来自新浪公司资料页，股本由真实行情市值与价格换算
- 估值指标（PE、PB、市值）来自真实快照
- 不再生成营收、净利润、ROE 等财务数字；接口未提供的财务项不展示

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

#### 7.1 真实监控股票池 (`stock-pool-list.tsx`)
- 用户通过真实股票搜索添加标的，支持删除和清空，不自动生成默认股票
- 展示真实价格、涨跌幅、日内 VWAP、分钟成交量和成交额
- 全局基础过滤默认仅保留沪深主板、非 ST、上市满一年股票

#### 7.2 实时监控与信号 (`use-monitor.ts` + `/api/monitor/signals`)
- 仅在 A 股交易时段请求，09:30–09:35 开盘杂波自动屏蔽
- 分钟成交量使用累计量的差值计算；默认当前分钟达到前 5 分钟均量 2.5 倍
- 有效拉升要求价格上涨，可强制要求现价高于 VWAP，并支持连续 2 分钟放量确认
- VWAP 偏离低于 -1.8% 触发做 T 低吸参考，高于 +1.8% 触发做 T 高抛参考，阈值可调
- 同股同类信号 15 分钟冷却；浏览器、声音和服务端钉钉通知可独立开关
- 单股接口失败会明确列入错误，不用旧价格或模拟分钟数据补齐

#### 7.3 分时图 (`intraday-chart.tsx`)
- ECharts 分时走势图 + 均价线 + 成交量柱
- 低吸/高抛区间背景色标注
- 昨收价虚线参考
- 当前价高亮点 + 右侧价格标签
- 十字光标跟随 + 详细 tooltip

### 8. 资金流向分析 (`money-flow-panel.tsx` + `/api/real/money-flow`)
- 使用新浪财经公开的主力资金净流入、超大单净流入及历史数据
- 大单净额为主力净额减超大单净额，属于同一真实口径的差值
- 不按分钟涨跌推算资金方向，不生成无法验证的中户、散户或主力伪装结论

### 9. 新闻联播自动总结 (`/api/news/summary` + `src/app/news/page.tsx`)
- 自动搜索并分类整理每日财经新闻
- 分类：AI与制造业、金融政策、国际动态、基建交通、消费内需、绿色发展等
- 30分钟缓存，支持手动刷新
- 关键词搜索过滤，展开/折叠分类显示
- 搜索无结果或失败时切换新浪真实财经新闻并保留警告；两处都失败则明确报错，不使用模板新闻替代

### 10. 股票池管理
- **波段监控股票池**：`/api/monitor/stocks`（GET/POST/PUT/DELETE），PUT 保存单股波段开关、成本价和最高价
- **量化分析股票池**：`/api/quant/stocks`（GET/POST/DELETE）
- 支持清空全部（`DELETE ?fullCode=all`）
- 使用JSON文件持久化存储（数据库不可用时）
- 不自动填充默认股票，清空后保持为空

### 11. 配置中心、AI 排雷与定时任务
- `/notify` 与 `notify-config.ts` 将钉钉和 DeepSeek 配置保存到 `.notify-config.json`，分字段优先于环境变量并热生效；敏感值只可脱敏回显
- `/api/ai/risk-check` 使用东方财富公告、新浪公告与可选 Web Search 的真实标题，本地关键词规则在无 Key 或模型失败时仍返回；有效 DeepSeek 仅以 25 秒超时流式叠加摘要，不预测涨跌或提供买卖建议
- `/api/notify/deepseek` 连通性测试与自动卡片摘要共用 Base URL 规范化和错误分类；自动摘要默认 20 次/日，手动排雷不占该额度
- `a-share.ts` 维护可扩展休市表；`monitor-scheduler.ts` 执行心跳、竞价/尾盘/盘后战报及策略结算，同日防重
- `.auction-watch.json` 保存两交易日竞价观察池；`.report-archive.json` 保存 30 天真实战报和预警；周五 15:30 备份到 `backups/YYYY-MM-DD/` 并保留 8 次
- 行情连续三轮全失败才告警，恢复后只发一条；做 T 失效信号按真实价格、低吸价和 VWAP 计算
- `.strategy-tracker.json` 保存策略前向账本，兼容旧可选字段；T+1 最高/收盘、T+3、T+5、三日极值与纪律结局仅按真实日 K 结算，15:10 结算并在 15:30 二次补算
- 追踪入选日由腾讯实时行情 `updateTime` 与最新日 K 的真实日期解析，禁止直接用服务器当前日期；09:30 前不生成今日记录，15:00 后同策略同股票同真实交易日允许用最终快照覆盖，初始化/结算时用真实日 K 校正历史串期记录
- `market-sentiment.ts` 的指数分时参考线使用真实分钟指数点位累计均值，禁止用指数成交额除以成交量

### 12. 模拟盘纪律与 Windows 守护
- 模拟账户版本 5 保存半仓止盈、时间止损阈值；持仓记录首次建仓、部分止盈、保本保护和 MA5 状态
- 底仓保本只允许在部分卖出后执行，止损线使用含费保本卖出价；MA5 提醒只使用真实日 K
- `position-calculator.tsx` 仅按输入资金和 A 股 100 股整手规则计算，不生成行情或交易记录
- `scripts/start-win.bat` 调用 `scripts/windows-supervisor.cjs`，后者实际运行 `node dist\\server.js`；异常退出 5 秒重启
- Windows 日志按天写入 `logs/app-YYYY-MM-DD.log`，启动及零点清理七天前日志；隐藏启动仍经由同一守护链路
- `install-autostart-win.bat` / `uninstall-autostart-win.bat` 管理当前用户 Run 注册项；`/api/system/network` 本地生成 SVG 二维码，不调用外网二维码服务

### 13. 持仓台账与技术锚点
- `support-calc.ts` 使用真实行情与近 30 个交易日日 K 计算 MA5/MA10/MA20、昨日低开、10 日箱体低点和 VWAP；历史换手率来自东方财富真实日 K，失败时明确返回警告，不用估计值补齐
- 核心参考位只在现价下方 -1.5%～-5.0% 内选择最贴近锚点，并下浮 0.3% 形成参考下限；成本对照仅按真实费用规则计算
- `.holdings-ledger.json` 服务端持久化，支持账户综合成本与原始成交价两种模式；账户模式只计卖出端费用，成交价模式计买卖双边费用
- `holdings-monitor.ts` 每分钟按真实行情、分钟量、VWAP 与真实日 K 更新绿/黄/红状态；红色状态同类事件 15 分钟冷却后推送钉钉
- 14:40 尾盘核验 MA5/MA10，12:05 与 15:30 对全台账执行真实公告关键词扫描；单股失败必须保留错误，不能视为无风险
- `/holdings` 提供技术测算、台账汇总、成本校准、阈值调整和高危公告标签；所有金额与股数使用 `tabular-nums`

## 数据来源说明
- 腾讯财经：真实单股/批量行情、日周月 K、当日分钟累计成交量和成交额、股票搜索；日 K 受限时切换新浪真实 K 线并按周/月聚合
- 新浪财经：全 A 股分页快照、公司上市资料、公开主力资金流；全市场分页使用最多 4 并发
- 东方财富：真实个股公告与历史日 K 换手率，仅用于排雷标题和技术位状态标记；请求失败必须显式展示
- 普通外部请求统一在 `a-share.ts` 中超时、重试并间隔 350ms；失败显式返回错误
- 主板代码仅保留 600/601/603/605/000/001/002/003，并排除 ST、退市标识和上市不足一年标的
- 新闻来自实时 Web Search 或带警告的新浪真实财经新闻，美股来自新浪美股快照；均不使用备用模板行情
- 钉钉只读取服务端 `DINGTALK_WEBHOOK` / `DINGTALK_SECRET`，严禁写入客户端环境变量或源码

## 量化选股与模拟交易
- `quant-strategies.ts` 保存主板破晓、半路起爆、尾盘狙击、涨停首阴、均线黏合、午盘回踩和红利避风港七套策略的纯常量定义，供客户端安全引用；`quant-api.ts` 负责真实行情复核，不得被客户端组件直接运行
- 红利策略使用真实区间涨幅、波动率、估值和行业，不伪造股息率
- 全市场真实快照初筛后，按策略使用真实日 K、VWAP、量比和上市日期复核；单股复核失败明确列出并跳过
- `quant-quality.ts` 提供五套策略默认开启的 20 日涨幅、上影线、VWAP、MA20 与短期均线质量滤网，以及 0–100 评分、真实行业共振和价格带；严格/温和档只调整真实策略阈值
- 涨停首阴低吸单独限制当日涨跌幅 -8%～-1%，严格/温和档换手率上限分别为 9%、12%；换手率 ≤9% 标记“缩量回调”，换手率 3%～9% 且跌幅 -7.5%～-2% 获得专属加分，其他策略与通用评分不变
- 量化前 15 只可复用本地公开公告规则，高危股可隐藏；公告抓取失败必须标记错误，不能视作无风险
- `strategy-tracker-panel.tsx` 提供策略/情绪/价格带筛选、收益/日期排序、分组汇总和手动结算；`strategy-replay-dialog.tsx` 只使用真实日 K 并标记入选日
- 结算时使用真实日 K 回补旧记录的入选日涨跌幅与换手率；历史换手率源不可用时保留缺失并明确警告，不使用估算值
- `export-formatter.ts` 统一生成选股扫描、策略追踪和持仓台账的 Markdown/CSV，CSV 自动带 BOM，剪贴板支持非 HTTPS 降级
- `use-sim-trading.ts` 默认佣金万 0.854、最低 1 元，可切换万 2.5、最低 5 元；卖出印花税 0.05%，双边过户费 0.001%
- 买入理由必填，默认止损 -5%、移动止盈 +8%；T+1、整手交易、费用明细和保本卖出价均在本地账户执行
- 模拟交易仅用于训练，不连接真实券商，不下真实订单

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
