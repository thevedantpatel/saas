import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Nagpur Interior Distribution SaaS',
    short_name: 'InteriorOps',
    description: 'Inventory, Shade/Batch Locking, Dual-Channel Orders & Delivery Challans',
    start_url: '/orders',
    display: 'standalone',
    background_color: '#f8fafc',
    theme_color: '#0f172a',
  };
}
