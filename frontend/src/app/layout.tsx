import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { ClientProviders } from './providers';
import '@/styles/globals.css';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: {
    default: 'StockAI - AI-Powered Indian Stock Market Analysis',
    template: '%s | StockAI',
  },
  description: 'Advanced AI-powered stock market analysis platform for Indian markets (NSE/BSE). Real-time data, ML predictions, trading signals, paper trading, and portfolio analytics.',
  keywords: ['stock market', 'NSE', 'BSE', 'trading', 'AI predictions', 'technical analysis', 'paper trading', 'portfolio management', 'Indian stocks'],
  authors: [{ name: 'StockAI' }],
  creator: 'StockAI',
  publisher: 'StockAI',
  robots: 'index, follow',
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://stockai.example.com',
    siteName: 'StockAI',
    title: 'StockAI - AI-Powered Indian Stock Market Analysis',
    description: 'Advanced AI-powered stock market analysis platform for Indian markets (NSE/BSE).',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'StockAI Dashboard',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'StockAI - AI-Powered Indian Stock Market Analysis',
    description: 'Advanced AI-powered stock market analysis platform for Indian markets (NSE/BSE).',
    images: ['/og-image.png'],
  },
  verification: {
    google: 'google-site-verification-code',
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="icon" href="/favicon.ico" sizes="any" />
        <link rel="icon" href="/icon.svg" type="image/svg+xml" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <link rel="manifest" href="/manifest.json" />
      </head>
      <body className="min-h-screen bg-background font-sans antialiased">
        <ClientProviders>{children}</ClientProviders>
      </body>
    </html>
  );
}