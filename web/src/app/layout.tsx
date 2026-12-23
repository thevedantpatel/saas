import type { Metadata, Viewport } from 'next';
import { ToastProvider } from '@/components/ui/ToastContext';
import { InstallAppBanner } from '@/components/pwa/InstallAppBanner';
import './globals.css';

export const metadata: Metadata = {
  title: 'TradeFlow — Inventory & Dispatch',
  description:
    'Inventory, Shade/Batch Locking, WhatsApp AI Orders, Per-Client MRP Pricing, Delivery Challans & Tally Export',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'TradeFlow',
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
  themeColor: '#0B1221',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-[100dvh] bg-[#F6F8FB] font-sans text-slate-900 antialiased">
        <ToastProvider>
          {children}
          <InstallAppBanner />
        </ToastProvider>
      </body>
    </html>
  );
}
