'use client';

import { useState, useEffect } from 'react';
import { StockHeader } from '@/components/stock-header';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Bell, BellOff, Send, CheckCircle, XCircle, Loader2 } from 'lucide-react';

interface NotifyConfig {
  enabled: boolean;
  webhook: string;
  stockAlert: boolean;
  tradeNotify: boolean;
  strategySignal: boolean;
  systemNotify: boolean;
}

export default function NotifySettingsPage() {
  const [config, setConfig] = useState<NotifyConfig>({
    enabled: true,
    webhook: '',
    stockAlert: true,
    tradeNotify: true,
    strategySignal: true,
    systemNotify: true,
  });

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);
  const [saving, setSaving] = useState(false);

  // 从 localStorage 加载配置
  useEffect(() => {
    const saved = localStorage.getItem('dingtalk_config');
    if (saved) {
      try {
        setConfig(JSON.parse(saved));
      } catch (e) {
        console.error('加载配置失败:', e);
      }
    }
  }, []);

  // 保存配置到 localStorage
  const handleSave = async () => {
    setSaving(true);
    try {
      localStorage.setItem('dingtalk_config', JSON.stringify(config));
      alert('配置已保存！');
    } catch (error) {
      console.error('保存失败:', error);
      alert('保存失败');
    } finally {
      setSaving(false);
    }
  };

  // 测试发送
  const handleTest = async () => {
    if (!config.webhook) {
      alert('请先填写 Webhook 地址');
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      const response = await fetch(
        `/api/notify/dingtalk?webhook=${encodeURIComponent(config.webhook)}`
      );
      const data = await response.json();

      if (data.success) {
        setTestResult('success');
      } else {
        setTestResult('error');
      }
    } catch (error) {
      console.error('测试失败:', error);
      setTestResult('error');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <StockHeader onSelectStock={() => {}} />
      <div className="flex-1 p-6 max-w-4xl mx-auto w-full">
        <div className="mb-6">
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Bell className="h-6 w-6" />
            通知设置
          </h1>
          <p className="text-muted-foreground mt-1">
            配置钉钉机器人，接收股票预警、交易通知等消息
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>钉钉机器人配置</CardTitle>
            <CardDescription>
              在钉钉群中添加自定义机器人，获取 Webhook 地址
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* 启用开关 */}
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label className="text-base">启用钉钉通知</Label>
                <p className="text-sm text-muted-foreground">
                  开启后将通过钉钉接收各类通知消息
                </p>
              </div>
              <Switch
                checked={config.enabled}
                onCheckedChange={(checked) =>
                  setConfig({ ...config, enabled: checked })
                }
              />
            </div>

            {/* Webhook 地址 */}
            <div className="space-y-2">
              <Label htmlFor="webhook">Webhook 地址</Label>
              <Input
                id="webhook"
                placeholder="https://oapi.dingtalk.com/robot/send?access_token=..."
                value={config.webhook}
                onChange={(e) =>
                  setConfig({ ...config, webhook: e.target.value })
                }
              />
              <p className="text-xs text-muted-foreground">
                在钉钉群设置 → 智能群助手 → 添加机器人 → 自定义，获取 Webhook 地址
              </p>
            </div>

            {/* 通知类型 */}
            <div className="space-y-4">
              <Label className="text-base">通知类型</Label>
              <p className="text-sm text-muted-foreground">
                选择需要接收的通知类型
              </p>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>股票预警通知</Label>
                    <p className="text-xs text-muted-foreground">
                      低吸/高抛/超跌/超涨预警
                    </p>
                  </div>
                  <Switch
                    checked={config.stockAlert}
                    onCheckedChange={(checked) =>
                      setConfig({ ...config, stockAlert: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>交易成交通知</Label>
                    <p className="text-xs text-muted-foreground">
                      模拟盘买卖成交通知
                    </p>
                  </div>
                  <Switch
                    checked={config.tradeNotify}
                    onCheckedChange={(checked) =>
                      setConfig({ ...config, tradeNotify: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>策略信号通知</Label>
                    <p className="text-xs text-muted-foreground">
                      策略回测产生的买卖信号
                    </p>
                  </div>
                  <Switch
                    checked={config.strategySignal}
                    onCheckedChange={(checked) =>
                      setConfig({ ...config, strategySignal: checked })
                    }
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <Label>系统通知</Label>
                    <p className="text-xs text-muted-foreground">
                      系统消息、重要提醒
                    </p>
                  </div>
                  <Switch
                    checked={config.systemNotify}
                    onCheckedChange={(checked) =>
                      setConfig({ ...config, systemNotify: checked })
                    }
                  />
                </div>
              </div>
            </div>

            {/* 测试和保存按钮 */}
            <div className="flex gap-3 pt-4">
              <Button
                onClick={handleTest}
                disabled={testing || !config.webhook}
                variant="outline"
              >
                {testing ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    发送中...
                  </>
                ) : (
                  <>
                    <Send className="mr-2 h-4 w-4" />
                    测试发送
                  </>
                )}
              </Button>

              <Button onClick={handleSave} disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    保存中...
                  </>
                ) : (
                  '保存配置'
                )}
              </Button>
            </div>

            {/* 测试结果 */}
            {testResult && (
              <div
                className={`flex items-center gap-2 p-3 rounded-lg ${
                  testResult === 'success'
                    ? 'bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300'
                    : 'bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300'
                }`}
              >
                {testResult === 'success' ? (
                  <>
                    <CheckCircle className="h-5 w-5" />
                    测试消息已发送到钉钉群，请查看
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5" />
                    发送失败，请检查 Webhook 地址是否正确
                  </>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* 使用说明 */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>使用说明</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div>
              <h4 className="font-semibold mb-2">1. 创建钉钉机器人</h4>
              <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                <li>打开钉钉，进入要接收通知的群聊</li>
                <li>点击右上角「群设置」</li>
                <li>选择「智能群助手」→「添加机器人」</li>
                <li>选择「自定义」机器人</li>
                <li>安全设置选择「自定义关键词」，填入「预警」</li>
                <li>复制 Webhook 地址</li>
              </ol>
            </div>

            <div>
              <h4 className="font-semibold mb-2">2. 配置本系统</h4>
              <ol className="list-decimal list-inside space-y-1 text-muted-foreground">
                <li>将 Webhook 地址粘贴到上方输入框</li>
                <li>选择需要接收的通知类型</li>
                <li>点击「测试发送」验证配置</li>
                <li>点击「保存配置」完成设置</li>
              </ol>
            </div>

            <div>
              <h4 className="font-semibold mb-2">3. 通知类型说明</h4>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                <li><strong>股票预警</strong>：波段监控触发的低吸/高抛/超跌/超涨预警</li>
                <li><strong>交易通知</strong>：模拟盘买卖成交通知</li>
                <li><strong>策略信号</strong>：策略回测产生的买卖信号</li>
                <li><strong>系统通知</strong>：系统消息、重要提醒</li>
              </ul>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
