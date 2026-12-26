import type { Metadata, Viewport } from 'next';
import { ToastProvider } from '@/components/ui/ToastContext';
import { InstallAppBanner } from '@/components/pwa/InstallAppBanner';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL('https://saas-rabk.vercel.app'),
  title: 'CounterSlate — Orders, Stock & Accounts for Indian Distributors',
  description:
    'Clean counter billing, WhatsApp AI orders, shade/batch stock locking, 2-copy A4 delivery challans, Tally GST invoices & exports.',
  openGraph: {
    title: 'CounterSlate — Orders, Stock & Accounts',
    description:
      'Clean counter billing, WhatsApp AI orders, shade/batch stock locking, 2-copy A4 delivery challans & Tally GST exports.',
    url: 'https://saas-rabk.vercel.app',
    siteName: 'CounterSlate',
    type: 'website',
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CounterSlate',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#111827',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-[100dvh] bg-[#FAF9F6] font-sans text-[#151921] antialiased">
        <ToastProvider>
          {children}
          <InstallAppBanner />
        </ToastProvider>
      </body>
    </html>
  );
}
