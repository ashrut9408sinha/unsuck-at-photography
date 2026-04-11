import type { Metadata, Viewport } from 'next';
import { Bangers, Nunito } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { AnalysisProvider } from '@/context/AnalysisContext';
import './globals.css';

const bangers = Bangers({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-bangers',
  display: 'swap',
});

const nunito = Nunito({
  weight: ['400', '600', '700', '800'],
  subsets: ['latin'],
  variable: '--font-nunito',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Unsuck at Photography',
  description: 'Upload your photos. Get roasted. Get better.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Unsuck',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#FFE000',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${bangers.variable} ${nunito.variable}`}>
      <body>
        <AnalysisProvider>
          <main className="max-w-lg mx-auto min-h-dvh">
            {children}
          </main>
        </AnalysisProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}
