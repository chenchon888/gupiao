'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ThemeProvider, useTheme } from '@/hooks/use-theme';
import { StockHeader } from '@/components/stock-header';
import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';

function QuantHeader() {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  const tabs = [
    { href: '/quant', label: '策略回测 & 选股' },
    { href: '/quant/sim-trading', label: '模拟交易' },
  ];

  return (
    <div className="flex-shrink-0 bg-background border-b border-border">
      <StockHeader onSelectStock={() => {}} currentStock={null} />
      <div className="px-4 flex items-center justify-between">
        <div className="flex gap-1">
          {tabs.map(tab => {
            const isActive = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`px-4 py-2.5 text-sm font-medium transition-colors border-b-2 ${
                  isActive
                    ? 'text-primary border-primary'
                    : 'text-muted-foreground border-transparent hover:text-foreground'
                }`}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleTheme}
          className="h-8 px-2"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
}

export default function QuantLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <div className="min-h-screen flex flex-col bg-background text-foreground">
        <QuantHeader />
        <div className="flex-1 min-h-0 overflow-hidden">{children}</div>
      </div>
    </ThemeProvider>
  );
}
