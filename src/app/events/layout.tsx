import { ThemeProvider } from '@/hooks/use-theme';

export default function EventsLayout({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      {children}
    </ThemeProvider>
  );
}
