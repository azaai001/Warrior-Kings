import type { MetadataRoute } from 'next';

export const dynamic = 'force-static';
const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
/** Lets Android offer "Install app", which opens the game fullscreen in landscape. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Warrior Kings', short_name: 'Warrior Kings', description: 'A story adventure through five centuries of the Benin Kingdom, told from Benin’s side.',
    id: `${base}/`, start_url: `${base}/`, scope: `${base}/`, display: 'fullscreen', orientation: 'landscape', background_color: '#1c0f0c', theme_color: '#1c0f0c', categories: ['games'],
    icons: [{ src: `${base}/icon-192.png`, sizes: '192x192', type: 'image/png' }, { src: `${base}/icon-512.png`, sizes: '512x512', type: 'image/png' }, { src: `${base}/icon-maskable.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' }],
  };
}
