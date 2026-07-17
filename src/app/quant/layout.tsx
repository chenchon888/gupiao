import { ThemeProvider } from '@/hooks/use-theme';

export default function QuantLayout({ children }: { children: React.ReactNode }) {
  return <ThemeProvider>{children}</ThemeProvider>;
}
