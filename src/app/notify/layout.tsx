import { ThemeProvider } from '@/hooks/use-theme';

export default function NotifyLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      {children}
    </ThemeProvider>
  );
}
