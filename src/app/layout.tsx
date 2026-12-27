import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import '@xyflow/react/dist/style.css';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'LogicDiff — AI-Native Digital Hardware IDE',
  description:
    'Instrument-grade digital logic and modular 8-bit CPU hardware IDE with deterministic 4-state simulation, verified visual diffs, and time-travel debugging.',
  applicationName: 'LogicDiff',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'LogicDiff',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F7F7F5' },
    { media: '(prefers-color-scheme: dark)', color: '#111315' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <body
        className={`${inter.variable} ${jetbrainsMono.variable} font-sans antialiased overflow-hidden`}
      >
        {children}
      </body>
    </html>
  );
}
