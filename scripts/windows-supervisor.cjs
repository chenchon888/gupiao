const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const logsDir = path.join(projectRoot, 'logs');
const serverEntry = path.join(projectRoot, 'dist', 'server.js');
fs.mkdirSync(logsDir, { recursive: true });

let child;
let logStream;
let currentDate = '';
let midnightTimer;
let stopping = false;

function dateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function cleanOldLogs() {
  const cutoff = Date.now() - 7 * 24 * 60 * 60 * 1000;
  for (const name of fs.readdirSync(logsDir)) {
    if (!/^app-\d{4}-\d{2}-\d{2}\.log$/.test(name)) continue;
    const file = path.join(logsDir, name);
    try {
      if (fs.statSync(file).mtimeMs < cutoff && name !== `app-${dateKey()}.log`) fs.unlinkSync(file);
    } catch (error) {
      process.stderr.write(`[supervisor] 无法清理旧日志 ${name}: ${error.message}\n`);
    }
  }
}

function openDailyLog() {
  const nextDate = dateKey();
  if (logStream && currentDate === nextDate) return;
  if (logStream) logStream.end();
  currentDate = nextDate;
  const file = path.join(logsDir, `app-${currentDate}.log`);
  logStream = fs.createWriteStream(file, { flags: 'a' });
  logStream.on('error', (error) => process.stderr.write(`[supervisor] 日志写入失败: ${error.message}\n`));
  if (child) {
    child.stdout.pipe(logStream, { end: false });
    child.stderr.pipe(logStream, { end: false });
  }
  writeBoth(`[supervisor] 日志切换至 ${file}\n`);
}

function writeBoth(text) {
  process.stdout.write(text);
  if (logStream && !logStream.destroyed) logStream.write(text);
}

function scheduleMidnightRotation() {
  clearTimeout(midnightTimer);
  const next = new Date();
  next.setHours(24, 0, 1, 0);
  midnightTimer = setTimeout(() => {
    openDailyLog();
    cleanOldLogs();
    scheduleMidnightRotation();
  }, Math.max(1000, next.getTime() - Date.now()));
}

function startServer() {
  if (stopping) return;
  openDailyLog();
  writeBoth(`[supervisor] ${new Date().toISOString()} 启动 node dist\\server.js\n`);
  child = spawn(process.execPath, [serverEntry], {
    cwd: projectRoot,
    env: process.env,
    stdio: ['ignore', 'pipe', 'pipe'],
    windowsHide: true,
  });
  child.stdout.pipe(process.stdout);
  child.stderr.pipe(process.stderr);
  child.stdout.pipe(logStream, { end: false });
  child.stderr.pipe(logStream, { end: false });
  child.once('exit', (code, signal) => {
    writeBoth(`[supervisor] 服务退出 code=${code ?? 'null'} signal=${signal ?? 'null'}\n`);
    if (!stopping) {
      writeBoth('[supervisor] 5 秒后自动重启\n');
      setTimeout(startServer, 5000);
    }
  });
  child.once('error', (error) => writeBoth(`[supervisor] 无法启动服务: ${error.message}\n`));
}

function stop(signal) {
  stopping = true;
  clearTimeout(midnightTimer);
  if (child && !child.killed) child.kill(signal);
  if (logStream) logStream.end();
  setTimeout(() => process.exit(0), 500).unref();
}

process.once('SIGINT', () => stop('SIGINT'));
process.once('SIGTERM', () => stop('SIGTERM'));
cleanOldLogs();
scheduleMidnightRotation();
startServer();
