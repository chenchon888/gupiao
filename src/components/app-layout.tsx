'use client';

import { SideNav } from '@/components/side-nav';
import { ThemeProvider } from '@/hooks/use-theme';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <div className="min-h-screen bg-background text-foreground">
        <SideNav />
        <main className="lg:pl-56 min-h-screen">
          {children}
        </main>
      </div>
    </ThemeProvider>
  );
}
