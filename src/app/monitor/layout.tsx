import { ThemeProvider } from '@/hooks/use-theme';

export default function MonitorLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      {children}
    </ThemeProvider>
  );
}
