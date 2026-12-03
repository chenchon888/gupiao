'use client';

import { Building2, FileText, TrendingUp } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import type { Fundamentals } from '@/types/stock';
import { formatNumber } from '@/lib/stock-indicators';

// 解码可能的Unicode转义（如 \u4eac\u4e1c\u65b9A → 京东方A）
export function decodeName(str: string): string {
  try {
    return JSON.parse('"' + str.replace(/"/g, '\\"') + '"');
  } catch {
    return str;
  }
}

interface FundamentalsPanelProps {
  data: Fundamentals;
  loading?: boolean;
}

export function FundamentalsPanel({ data, loading }: FundamentalsPanelProps) {
  if (loading) {
    return (
      <Card className="overflow-hidden">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">基本面</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">加载中...</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          <Building2 className="w-4 h-4" /> 基本面
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-0 space-y-6">
        {/* 公司信息 */}
        <div>
          <h3 className="text-sm font-medium mb-3 flex items-center gap-2 text-muted-foreground">
            <FileText className="w-4 h-4" /> 公司信息
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-muted-foreground text-xs mb-1">公司名称</div>
              <div className="font-medium">{decodeName(data.companyName)}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs mb-1">所属行业</div>
              <div className="font-medium">{data.industry || '-'}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs mb-1">上市日期</div>
              <div className="font-medium">{data.registrationDate || '-'}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs mb-1">总股本</div>
              <div className="font-medium tabular-nums">{data.totalShares ? formatNumber(data.totalShares) : '-'}</div>
            </div>
          </div>
          {data.businessScope && (
            <div className="mt-3">
              <div className="text-muted-foreground text-xs mb-1">经营范围</div>
              <p className="text-sm text-muted-foreground leading-relaxed">{data.businessScope}</p>
            </div>
          )}
        </div>

        {/* 估值指标 */}
        <div>
          <h3 className="text-sm font-medium mb-3 flex items-center gap-2 text-muted-foreground">
            <TrendingUp className="w-4 h-4" /> 估值指标
          </h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <div className="text-muted-foreground text-xs mb-1">市盈率(PE)</div>
              <div className="font-medium text-lg tabular-nums">{data.pe > 0 ? data.pe.toFixed(2) : '-'}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs mb-1">市净率(PB)</div>
              <div className="font-medium text-lg tabular-nums">{data.pb > 0 ? data.pb.toFixed(2) : '-'}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs mb-1">总市值</div>
              <div className="font-medium text-lg tabular-nums">{formatNumber(data.marketCap)}</div>
            </div>
            <div>
              <div className="text-muted-foreground text-xs mb-1">流通股本</div>
              <div className="font-medium tabular-nums">{data.floatShares ? formatNumber(data.floatShares) : '-'}</div>
            </div>
          </div>
        </div>

        {/* 财务数据 */}
        {(!data.financial || data.financial.length === 0) && <div className="rounded-md border border-border/60 bg-muted/20 p-3 text-xs text-muted-foreground">当前公开接口未提供可核验的营收、净利润、ROE 等财务报表数据，因此此处不展示，也不使用估算值补齐。</div>}
        {data.financial && data.financial.length > 0 && (
          <div>
            <h3 className="text-sm font-medium mb-3 text-muted-foreground">财务数据</h3>
            <div className="overflow-x-auto -mx-6 px-6">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs whitespace-nowrap">报告期</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">营业收入</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">净利润</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">每股收益</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">ROE</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">毛利率</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">营收增长</TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-right">利润增长</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.financial.map((item, idx) => (
                    <TableRow key={idx}>
                      <TableCell className="text-xs font-medium whitespace-nowrap">{item.reportDate}</TableCell>
                      <TableCell className="text-xs text-right tabular-nums whitespace-nowrap">
                        {item.totalRevenue ? formatNumber(item.totalRevenue) : '-'}
                      </TableCell>
                      <TableCell className="text-xs text-right tabular-nums whitespace-nowrap">
                        {item.netProfit ? formatNumber(item.netProfit) : '-'}
                      </TableCell>
                      <TableCell className="text-xs text-right tabular-nums whitespace-nowrap">
                        {item.eps ? item.eps.toFixed(2) : '-'}
                      </TableCell>
                      <TableCell className="text-xs text-right tabular-nums whitespace-nowrap">
                        {item.roe ? `${item.roe.toFixed(2)}%` : '-'}
                      </TableCell>
                      <TableCell className="text-xs text-right tabular-nums whitespace-nowrap">
                        {item.grossMargin ? `${item.grossMargin.toFixed(2)}%` : '-'}
                      </TableCell>
                      <TableCell className={`text-xs text-right tabular-nums whitespace-nowrap ${
                        item.revenueGrowth && item.revenueGrowth >= 0 ? 'text-red-500' : 'text-green-500'
                      }`}>
                        {item.revenueGrowth !== undefined ? `${item.revenueGrowth >= 0 ? '+' : ''}${item.revenueGrowth.toFixed(2)}%` : '-'}
                      </TableCell>
                      <TableCell className={`text-xs text-right tabular-nums whitespace-nowrap ${
                        item.profitGrowth && item.profitGrowth >= 0 ? 'text-red-500' : 'text-green-500'
                      }`}>
                        {item.profitGrowth !== undefined ? `${item.profitGrowth >= 0 ? '+' : ''}${item.profitGrowth.toFixed(2)}%` : '-'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
