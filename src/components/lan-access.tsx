'use client';

import { useState } from 'react';
import { Loader2, QrCode, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

interface NetworkData { url: string; addresses: string[]; svg: string }

export function LanAccess() {
  const [data, setData] = useState<NetworkData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const load = async () => {
    setLoading(true); setError('');
    try {
      const response = await fetch('/api/system/network', { cache: 'no-store' });
      const json = await response.json() as { success: boolean; data?: NetworkData; error?: string };
      if (!response.ok || !json.success || !json.data) throw new Error(json.error || '未找到局域网地址');
      setData(json.data);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '局域网信息读取失败'); }
    finally { setLoading(false); }
  };
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><QrCode className="h-4 w-4 text-primary" />手机局域网扫码访问</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-xs text-muted-foreground">二维码由本机生成，不经过外网服务。手机需与电脑连接同一 Wi-Fi，并允许 Windows 防火墙放行 Node.js 当前端口。</p>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}{data ? '刷新地址与二维码' : '生成局域网二维码'}</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {data && <div className="flex flex-wrap items-center gap-5 rounded-md border border-border/60 p-4"><div className="w-[180px] [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: data.svg }} /><div className="min-w-0 flex-1"><p className="text-xs text-muted-foreground">首选访问地址</p><a href={data.url} target="_blank" rel="noreferrer" className="mt-1 block break-all font-mono text-sm text-primary underline underline-offset-4">{data.url}</a>{data.addresses.length > 1 && <div className="mt-3 text-xs text-muted-foreground">其他网卡地址：{data.addresses.slice(1).join('、')}</div>}</div></div>}
      </CardContent>
    </Card>
  );
}
