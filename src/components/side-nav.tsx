'use client';

import { usePathname, useRouter } from 'next/navigation';
import { TrendingUp, LineChart, Activity, Menu, X, BarChart3, Bell, Calendar, Newspaper, Globe, WalletCards } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/hooks/use-theme';
import { Moon, Sun } from 'lucide-react';

interface NavItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

const navItems: NavItem[] = [
  { label: '行情分析', path: '/', icon: <TrendingUp className="w-5 h-5" /> },
  { label: '波段监控', path: '/monitor', icon: <Activity className="w-5 h-5" /> },
  { label: '持仓台账', path: '/holdings', icon: <WalletCards className="w-5 h-5" /> },
  { label: '量化分析', path: '/quant', icon: <BarChart3 className="w-5 h-5" /> },
  { label: '通知设置', path: '/notify', icon: <Bell className="w-5 h-5" /> },
  { label: '事件日历', path: '/events', icon: <Calendar className="w-5 h-5" /> },
  { label: '新闻联播', path: '/news', icon: <Newspaper className="w-5 h-5" /> },
  { label: '美股大盘', path: '/us-market', icon: <Globe className="w-5 h-5" /> },
];

export function SideNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleNav = (path: string) => {
    router.push(path);
    setMobileOpen(false);
  };

  return (
    <>
      {/* 移动端顶部菜单按钮 */}
      <div className="lg:hidden fixed top-4 left-4 z-50">
        <Button variant="ghost" size="icon" onClick={() => setMobileOpen(!mobileOpen)} className="bg-background/80 backdrop-blur border border-border">
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </Button>
      </div>

      {/* 移动端遮罩 */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* 侧边导航 */}
      <aside
        className={cn(
          'fixed left-0 top-0 h-full w-56 bg-card border-r border-border z-40',
          'flex flex-col transition-transform duration-200',
          'lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        )}
      >
        {/* Logo */}
        <div className="h-16 flex items-center gap-2 px-5 border-b border-border">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-500 to-blue-700 flex items-center justify-center">
            <LineChart className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-bold text-base">StockAI</div>
            <div className="text-[10px] text-muted-foreground">智能股票分析</div>
          </div>
        </div>

        {/* 导航菜单 */}
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map(item => (
            <button
              key={item.path}
              onClick={() => handleNav(item.path)}
              className={cn(
                'w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                'hover:bg-muted/70',
                pathname === item.path || (item.path !== '/' && pathname.startsWith(item.path))
                  ? 'bg-primary/10 text-primary'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {item.icon}
              {item.label}
            </button>
          ))}
        </nav>

        {/* 底部 */}
        <div className="p-3 border-t border-border">
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleTheme}
            className="w-full justify-start text-muted-foreground"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 mr-2" /> : <Moon className="w-4 h-4 mr-2" />}
            {theme === 'dark' ? '浅色主题' : '深色主题'}
          </Button>
        </div>
      </aside>
    </>
  );
}
