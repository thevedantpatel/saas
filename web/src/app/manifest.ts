import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TradeFlow — Interior Distribution SaaS',
    short_name: 'TradeFlow',
    description: 'Inventory, Shade/Batch Locking, Dual-Channel Orders & Delivery Challans',
    start_url: '/orders',
    display: 'standalone',
    background_color: '#F6F8FB',
    theme_color: '#0B1221',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
