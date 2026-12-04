# StockAI Windows 本地部署与局域网挂机

StockAI 使用同一个 Node.js 进程提供网页、API 和服务端常驻监控。监控股票池、监控状态与模拟账户直接写入项目根目录 JSON 文件，本地运行不需要安装 PostgreSQL。

## 1. 准备运行环境

1. 安装 Node.js 20 或更高版本，安装时勾选加入 PATH。
2. 打开“命令提示符”，执行：
   ```bat
   node -v
   corepack enable
   corepack prepare pnpm@9.0.0 --activate
   pnpm -v
   ```
3. 将完整项目文件夹复制到挂机电脑，路径建议不要包含特殊字符。不要只复制 `.next` 或 `dist`。

## 2. 配置钉钉与 DeepSeek（均可选）

1. 启动后访问 `/notify`，可直接填写并保存钉钉 Webhook、关键词、加签 Secret、DeepSeek API Key 和 Base URL。网页配置保存到 `.notify-config.json` 并立即热生效，无需重启。
2. 也可将 `.env.example` 复制为 `.env.local` 后填写同名环境变量。读取优先级为 `.notify-config.json` 中已保存的字段高于 `.env.local`，未保存字段继续使用环境变量。
3. 网页只显示脱敏状态，不会回传 Webhook token、Secret 或 API Key 明文。不要给这些变量添加 `NEXT_PUBLIC_` 前缀，也不要分享配置文件。
4. 钉钉消息统一支持关键词补全和加签，可在通知页发送真实测试。配置 DeepSeek 后，量化结果和监控卡片可使用“AI 排雷”；它只提炼公开材料中的风险，不预测涨跌或提供买卖建议。

不配置钉钉不影响网页和模拟交易，但服务端不会伪造推送成功结果。

## 3. 构建与启动

### 普通启动（推荐首次使用）

1. 双击 `scripts/build-win.bat`，等待显示构建完成。依赖安装或真实构建失败时窗口会保留错误，不要跳过。
2. 双击 `scripts/start-win.bat`。
3. 本机访问 `http://localhost:3000`。
4. 默认端口是 3000。需要修改时在启动前执行 `set PORT=3001`，或在系统环境变量中配置 PORT。

### 后台静默启动

构建成功后双击 `scripts/start-hidden.vbs`。脚本不会显示命令行窗口，实际仍调用 `scripts/start-win.bat` 和自定义服务守护器。

`start-win.bat` 启动 `scripts/windows-supervisor.cjs`，守护器实际执行 `node dist\server.js`；该文件由 `src/server.ts` 构建而来，包含 Next.js、API 与全部后台调度器，绝不使用裸 `next start`。服务异常退出后等待 5 秒自动重启，标准输出和错误写入 `logs/app-YYYY-MM-DD.log`，启动时及每日零点切换日志并清理七天前旧日志。

不要重复运行多个启动脚本。若需要重启，先在任务管理器结束该项目对应的 `node.exe`，再启动一次。服务端监控自身也有 `globalThis` 单例保护，但多个 Node 进程仍属于不同进程，不能互相去重。

## 4. 手机和其他电脑访问

1. 确保设备与挂机电脑连接同一局域网。
2. 在挂机电脑执行 `ipconfig`，找到当前网卡的 IPv4 地址，例如 `192.168.1.50`。
3. 手机访问 `http://192.168.1.50:3000`。
4. 如果本机能打开而手机不能打开，在 Windows“高级安全防火墙”中为 TCP 3000 添加入站允许规则，网络配置文件选择“专用网络”。不要把服务暴露到不受信任的公共网络。
5. 服务监听 `0.0.0.0`，不要改成 `localhost`，否则其他设备无法连接。

## 5. 常驻监控与数据文件

- 服务启动后自动启动单例调度器，交易时段每分钟读取 `.monitor-stocks.json`；09:30–09:35 开盘杂波、午休和非交易时段不扫描，周末及已配置的法定休市日不发送行情请求。
- 交易日 09:15 心跳、09:25:30 竞价、14:35 尾盘、15:05 复盘及 15:10 策略结算均由服务端执行并做同日防重，可在监控页独立开关关键节点战报。
- `/monitor` 页面只读取服务端状态、历史和保存配置。关闭全部网页后，服务端仍继续扫描并按配置直接推送钉钉。
- 手动刷新按钮会请求一次服务端真实扫描；浏览器不再每分钟触发行情计算。
- 模拟账户、持仓、费用、成交和纪律配置统一保存到 `.sim-trading.json`，多设备访问同一地址时读写同一份数据。半仓止盈、底仓保本和时间止损提醒使用真实行情；MA5 使用真实日 K。
- `.strategy-tracker.json` 保存策略前向追踪账本，T+1/T+3 只使用入选后的真实交易日 K 线结算。
- `.monitor-state.json` 保存监控配置、最近 200 条预警和同股同类信号冷却时间。

建议定期备份以下文件；模拟交易页也可以直接导出或导入账户 JSON：

```text
.monitor-stocks.json
.monitor-state.json
.sim-trading.json
.notify-config.json
.strategy-tracker.json
.env.local
```

升级项目前先停止服务并备份。恢复 `.sim-trading.json` 前建议再导出一次当前账户，避免覆盖新成交。

## 6. Linux / macOS

```bash
pnpm install
pnpm build
PORT=3000 HOSTNAME=0.0.0.0 NODE_ENV=production pnpm start
```

沙箱部署继续优先读取自动注入的 `DEPLOY_RUN_PORT`；本地未注入时读取 `PORT`，默认 3000。

## 7. 常见问题

- **页面能开但没有行情**：检查挂机电脑能否访问腾讯、新浪公开行情服务。外部请求失败会明确报错，不会回退到模拟价格。
- **钉钉提示关键词或签名错误**：在 `/notify` 核对并重新保存配置，再发送真实测试；使用环境变量时才需要重启。
- **手机数据不同步**：确认手机访问的是同一个电脑 IP 和端口，而不是另一台设备或旧部署。
- **模拟账户文件损坏**：服务会明确报读取错误。停止服务后，用模拟交易页此前导出的 JSON 恢复，不要手改成交数字。
- **重复钉钉预警**：检查是否启动了多个 StockAI Node 进程，并确保所有设备只访问同一实例。
