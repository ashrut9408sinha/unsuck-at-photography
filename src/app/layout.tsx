import type { Metadata, Viewport } from 'next';
import { Zilla_Slab, Archivo } from 'next/font/google';
import { Analytics } from '@vercel/analytics/react';
import { AnalysisProvider } from '@/context/AnalysisContext';
import TapFeedback from '@/components/ui/TapFeedback';
import PreviewReset from '@/components/ui/PreviewReset';
import { THEME_SCRIPT } from '@/components/ui/ThemeToggle';
import './globals.css';

const zillaSlab = Zilla_Slab({
  weight: ['400', '700'],
  subsets: ['latin'],
  variable: '--font-zilla-slab',
  display: 'swap',
});

const archivo = Archivo({
  weight: ['400', '600', '700', '800', '900'],
  subsets: ['latin'],
  variable: '--font-archivo',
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
  themeColor: '#E14A1E',
  viewportFit: 'cover', // lets the sheet pad for the iPhone home indicator / Safari toolbar
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${zillaSlab.variable} ${archivo.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <AnalysisProvider>
          <main className="max-w-lg mx-auto min-h-dvh">
            {children}
          </main>
        </AnalysisProvider>
        <TapFeedback />
        <PreviewReset />
        <Analytics />
      </body>
    </html>
  );
}
