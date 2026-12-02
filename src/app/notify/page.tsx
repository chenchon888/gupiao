'use client';

import { useState } from 'react';
import { StockHeader } from '@/components/stock-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Bell, CheckCircle, Loader2, Send, XCircle } from 'lucide-react';

export default function NotifySettingsPage() {
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      const response = await fetch('/api/notify/dingtalk');
      const data = await response.json() as { success?: boolean; message?: string; error?: string; data?: { configured?: boolean } };
      const delivered = Boolean(data.success) && data.data?.configured !== false;
      setResult({ success: delivered, message: data.message || data.error || (delivered ? '测试消息已发送' : '请求失败') });
    } catch (cause) {
      setResult({ success: false, message: cause instanceof Error ? cause.message : '网络错误' });
    } finally { setTesting(false); }
  };
  return <div className="min-h-screen flex flex-col"><StockHeader onSelectStock={() => {}} /><main className="flex-1 p-6 max-w-3xl mx-auto w-full space-y-6">
    <div><h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-6 w-6" />通知设置</h1><p className="text-muted-foreground mt-1">Webhook 与加签密钥仅保存在服务端，不会下发到浏览器。</p></div>
    <Card><CardHeader><CardTitle>钉钉机器人</CardTitle><CardDescription>在部署环境中配置 DINGTALK_WEBHOOK 和可选的 DINGTALK_SECRET</CardDescription></CardHeader><CardContent className="space-y-5">
      <div className="rounded border bg-muted/20 p-4 text-sm space-y-2"><p><code>DINGTALK_WEBHOOK</code>：自定义机器人完整 Webhook 地址。</p><p><code>DINGTALK_SECRET</code>：机器人开启加签时填写 SEC 开头的密钥。</p><p className="text-muted-foreground">修改环境变量后需要重启服务。监控与模拟交易页可分别开关对应推送。</p></div>
      <div className="flex items-center gap-3"><Button onClick={test} disabled={testing}>{testing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}发送测试消息</Button>{result && <span className={`flex items-center gap-1 text-sm ${result.success ? 'text-emerald-500' : 'text-red-500'}`}>{result.success ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{result.message}</span>}</div>
    </CardContent></Card>
  </main></div>;
}
