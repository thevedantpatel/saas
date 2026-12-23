import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TradeFlow — Inventory & Dispatch',
    short_name: 'TradeFlow',
    description: 'Inventory, Shade/Batch Locking, WhatsApp AI Orders & Delivery Challans',
    start_url: '/orders',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0B1221',
    theme_color: '#0B1221',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
