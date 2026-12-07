'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { StockHeader } from '@/components/stock-header';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Bell, CheckCircle, Loader2, Save, Send, ShieldCheck, XCircle } from 'lucide-react';
import { LanAccess } from '@/components/lan-access';

interface NotifyStatus {
  configured: boolean;
  webhookConfigured: boolean;
  secretConfigured: boolean;
  keywordConfigured: boolean;
  deepSeekConfigured: boolean;
  webhookMasked: string;
  secretMasked: string;
  deepSeekKeyMasked: string;
  keyword: string;
  deepSeekBaseUrl: string;
  deepSeekAutoEnabled: boolean;
  deepSeekDailyLimit: number;
  deepSeekUsedToday: number;
}

type ConfigField = 'webhook' | 'secret' | 'keyword' | 'deepSeekKey' | 'deepSeekBaseUrl';

export default function NotifySettingsPage() {
  const [status, setStatus] = useState<NotifyStatus | null>(null);
  const [form, setForm] = useState({ webhook: '', secret: '', keyword: '', deepSeekKey: '', deepSeekBaseUrl: '' });
  const [testing, setTesting] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<{ success: boolean; message: string } | null>(null);
  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/notify/dingtalk', { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: NotifyStatus; error?: string };
      if (json.success && json.data) {
        setStatus(json.data);
        setForm((current) => ({ ...current, keyword: json.data?.keyword || '', deepSeekBaseUrl: json.data?.deepSeekBaseUrl || '' }));
      } else setResult({ success: false, message: json.error || '无法读取服务端通知配置' });
    } catch { setResult({ success: false, message: '无法读取服务端通知配置状态' }); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true); setResult(null);
    try {
      const response = await fetch('/api/notify/dingtalk', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, deepSeekAutoEnabled: status?.deepSeekAutoEnabled ?? false, deepSeekDailyLimit: status?.deepSeekDailyLimit ?? 20 }) });
      const data = await response.json() as { success?: boolean; data?: NotifyStatus; message?: string; error?: string };
      if (data.data) setStatus(data.data);
      setResult({ success: Boolean(data.success), message: data.message || data.error || '保存失败' });
      if (data.success) setForm((current) => ({ ...current, webhook: '', secret: '', deepSeekKey: '' }));
    } catch (cause) { setResult({ success: false, message: cause instanceof Error ? cause.message : '网络错误' }); }
    finally { setSaving(false); }
  };

  const clearField = async (field: ConfigField) => {
    const response = await fetch('/api/notify/dingtalk', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ clearFields: [field] }) });
    const data = await response.json() as { success?: boolean; data?: NotifyStatus; error?: string };
    if (data.data) setStatus(data.data);
    setResult({ success: Boolean(data.success), message: data.success ? '已清除该项网页配置并立即生效' : data.error || '清除失败' });
  };

  const test = async () => {
    setTesting(true); setResult(null);
    try {
      const response = await fetch('/api/notify/dingtalk', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test' }) });
      const data = await response.json() as { success?: boolean; message?: string; error?: string };
      setResult({ success: Boolean(data.success), message: data.message || data.error || '请求失败' });
    } catch (cause) { setResult({ success: false, message: cause instanceof Error ? cause.message : '网络错误' }); }
    finally { setTesting(false); }
  };
  const testAi = async () => {
    setTestingAi(true); setResult(null);
    try {
      const response = await fetch('/api/notify/deepseek', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: form.deepSeekKey || undefined, baseUrl: form.deepSeekBaseUrl || undefined }) });
      const data = await response.json() as { success?: boolean; data?: { message?: string; latencyMs?: number }; error?: string };
      setResult({ success: Boolean(data.success), message: data.data?.message ? `${data.data.message}（${data.data.latencyMs || 0}ms）` : data.error || 'DeepSeek 连通性测试失败' });
    } catch (cause) { setResult({ success: false, message: cause instanceof Error ? cause.message : '网络错误' }); }
    finally { setTestingAi(false); }
  };

  const toggleAutoAi = async (enabled: boolean) => {
    if (!status) return;
    const response = await fetch('/api/notify/dingtalk', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ deepSeekAutoEnabled: enabled, deepSeekDailyLimit: status.deepSeekDailyLimit }) });
    const data = await response.json() as { success?: boolean; data?: NotifyStatus; error?: string };
    if (data.data) setStatus(data.data);
    setResult({ success: Boolean(data.success), message: data.success ? `自动排雷已${enabled ? '开启' : '关闭'}` : data.error || '设置失败' });
  };

  const rows = [
    ['钉钉 Webhook', status?.webhookConfigured, status?.webhookMasked || '未配置'],
    ['加签 Secret', status?.secretConfigured, status?.secretMasked || '未设置'],
    ['安全关键词', status?.keywordConfigured, status?.keyword || '未设置'],
    ['DeepSeek API Key', status?.deepSeekConfigured, status?.deepSeekKeyMasked || '未配置'],
  ] as const;
  const update = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  return <div className="min-h-screen flex flex-col"><StockHeader onSelectStock={() => {}} /><main className="flex-1 p-6 max-w-4xl mx-auto w-full space-y-6">
    <div><h1 className="text-2xl font-bold flex items-center gap-2"><Bell className="h-6 w-6" />通知与 AI 配置中心</h1><p className="text-muted-foreground mt-1">网页配置保存到服务端 .notify-config.json，优先于环境变量并立即热生效。</p></div>
    <Card><CardHeader><CardTitle>当前加载状态</CardTitle><CardDescription>敏感字段只显示脱敏结果，密钥不会明文下发到浏览器</CardDescription></CardHeader><CardContent>
      <div className="grid gap-3 sm:grid-cols-2">{rows.map(([name, configured, value]) => <div key={name} className="rounded border p-3 text-sm"><div className="flex items-center justify-between gap-3"><span>{name}</span><span className={`flex items-center gap-1 text-xs ${configured ? 'text-emerald-500' : 'text-muted-foreground'}`}>{configured ? <CheckCircle className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}{configured ? '已加载' : '未配置'}</span></div><p className="mt-2 truncate font-mono text-xs text-muted-foreground" title={value}>{value}</p></div>)}</div>
    </CardContent></Card>
    <form onSubmit={save}><Card><CardHeader><CardTitle>网页配置</CardTitle><CardDescription>密钥输入框留空表示保留原值；点击清除可用空值覆盖对应环境变量</CardDescription></CardHeader><CardContent className="space-y-5">
      <div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="webhook">钉钉 Webhook URL</Label><Button type="button" variant="ghost" size="sm" onClick={() => void clearField('webhook')}>清除</Button></div><Input id="webhook" type="password" autoComplete="off" value={form.webhook} onChange={(event) => update('webhook', event.target.value)} placeholder={status?.webhookMasked || 'https://oapi.dingtalk.com/robot/send?access_token=...'} /></div>
      <div className="grid gap-5 md:grid-cols-2"><div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="secret">加签 Secret（可选）</Label><Button type="button" variant="ghost" size="sm" onClick={() => void clearField('secret')}>清除</Button></div><Input id="secret" type="password" autoComplete="new-password" value={form.secret} onChange={(event) => update('secret', event.target.value)} placeholder={status?.secretMasked || '留空保留原值'} /></div><div className="space-y-2"><Label htmlFor="keyword">安全关键词（可选）</Label><Input id="keyword" value={form.keyword} onChange={(event) => update('keyword', event.target.value)} placeholder="例如：波动" /></div></div>
      <div className="grid gap-5 md:grid-cols-2"><div className="space-y-2"><div className="flex items-center justify-between"><Label htmlFor="deepseek">DeepSeek API Key（可选）</Label><Button type="button" variant="ghost" size="sm" onClick={() => void clearField('deepSeekKey')}>清除</Button></div><Input id="deepseek" type="password" autoComplete="new-password" value={form.deepSeekKey} onChange={(event) => update('deepSeekKey', event.target.value)} placeholder={status?.deepSeekKeyMasked || '配置后启用 AI 排雷'} /></div><div className="space-y-2"><Label htmlFor="baseurl">DeepSeek Base URL（可选）</Label><Input id="baseurl" value={form.deepSeekBaseUrl} onChange={(event) => update('deepSeekBaseUrl', event.target.value)} placeholder="https://api.deepseek.com" /></div></div>
      <div className="rounded-md border border-border/70 p-3 space-y-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={status?.deepSeekAutoEnabled || false} disabled={!status?.deepSeekConfigured} onChange={(event) => void toggleAutoAi(event.target.checked)} />在竞价战报或有效放量报警底部附带 2 行 AI 排雷摘要</label>
        <div className="flex flex-wrap items-center gap-3"><Label htmlFor="ai-limit">每日模型调用上限</Label><Input id="ai-limit" type="number" min={1} max={200} className="w-24" value={status?.deepSeekDailyLimit ?? 20} onChange={(event) => setStatus((current) => current ? { ...current, deepSeekDailyLimit: Number(event.target.value) } : current)} /><span className="text-xs text-muted-foreground">今日已用 {status?.deepSeekUsedToday ?? 0} 次；保存后生效</span></div>
      </div>
      <p className="text-xs text-muted-foreground">所有钉钉消息统一执行关键词补全与可选加签。无 Key 或模型失败时仍展示本地规则排雷；模型摘要不输出涨跌预测或买卖建议。</p>
      <div className="flex flex-wrap items-center gap-3"><Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}保存并热生效</Button><Button type="button" variant="outline" onClick={test} disabled={testing || !status?.webhookConfigured}>{testing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}发送真实测试消息</Button><Button type="button" variant="outline" onClick={testAi} disabled={testingAi || (!form.deepSeekKey && !status?.deepSeekConfigured)}>{testingAi ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ShieldCheck className="h-4 w-4 mr-2" />}测试 DeepSeek 连通性</Button>{result && <span className={`text-sm ${result.success ? 'text-emerald-500' : 'text-red-500'}`}>{result.message}</span>}</div>
    </CardContent></Card></form>
    <LanAccess />
  </main></div>;
}
