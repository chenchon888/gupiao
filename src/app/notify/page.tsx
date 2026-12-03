'use client';

import { useCallback, useEffect, useState } from 'react';
import { StockHeader } from '@/components/stock-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Bell, CheckCircle, Loader2, Send, XCircle } from 'lucide-react';

interface NotifyStatus { configured: boolean; webhookConfigured: boolean; secretConfigured: boolean; keywordConfigured: boolean }

export default function NotifySettingsPage() {
  const [status, setStatus] = useState<NotifyStatus | null>(null);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/notify/dingtalk', { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: NotifyStatus };
      if (json.success && json.data) setStatus(json.data);
    } catch { setResult({ success: false, message: '无法读取服务端通知配置状态' }); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const test = async () => {
    setTesting(true); setResult(null);
    try {
      const response = await fetch('/api/notify/dingtalk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test' }) });
      const data = await response.json() as { success?: boolean; message?: string; error?: string };
      setResult({ success: Boolean(data.success), message: data.message || data.error || '请求失败' });
    } catch (cause) { setResult({ success: false, message: cause instanceof Error ? cause.message : '网络错误' }); }
    finally { setTesting(false); }
  };
  const rows = [
    ['DINGTALK_WEBHOOK', status?.webhookConfigured, '机器人完整 Webhook，必填'],
    ['DINGTALK_SECRET', status?.secretConfigured, '加签密钥，开启加签时必填'],
    ['DINGTALK_KEYWORD', status?.keywordConfigured, '自定义关键词，可选'],
  ] as const;
  return <div className="min-h-screen flex flex-col"><StockHeader onSelectStock={() => {}} /><main className="flex-1 p-6 max-w-3xl mx-auto w-full space-y-6">
    <div><h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-6 w-6" />通知设置</h1><p className="text-muted-foreground mt-1">仅展示服务端环境变量是否加载，不会向浏览器返回 Webhook、密钥或关键词明文。</p></div>
    <Card><CardHeader><CardTitle>钉钉机器人</CardTitle><CardDescription>修改项目根目录 .env.local 后重启服务生效</CardDescription></CardHeader><CardContent className="space-y-5">
      <div className="divide-y rounded border">{rows.map(([name, configured, hint]) => <div key={name} className="flex items-center justify-between gap-4 p-4 text-sm"><div><code>{name}</code><p className="mt-1 text-xs text-muted-foreground">{hint}</p></div><span className={`flex items-center gap-1 text-xs ${configured ? 'text-emerald-500' : 'text-muted-foreground'}`}>{configured ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{configured ? '已加载' : name === 'DINGTALK_WEBHOOK' ? '未配置' : '未设置'}</span></div>)}</div>
      <p className="text-xs text-muted-foreground">配置关键词后，如果真实推送正文未包含该词，服务端会自动补到正文开头。测试按钮会发起真实钉钉请求，不生成模拟成功结果。</p>
      <div className="flex flex-wrap items-center gap-3"><Button onClick={test} disabled={testing || !status?.webhookConfigured}>{testing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}发送真实测试消息</Button>{result && <span className={`flex items-center gap-1 text-sm ${result.success ? 'text-emerald-500' : 'text-red-500'}`}>{result.success ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{result.message}</span>}</div>
    </CardContent></Card>
  </main></div>;
}
