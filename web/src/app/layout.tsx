import type { Metadata, Viewport } from 'next';
import { Alegreya_Sans, Yeseva_One } from 'next/font/google';
import type { ReactNode } from 'react';
import { SITE } from '@/lib/site';
import { Stage } from '@/ui/Stage';
import './globals.css';

const body = Alegreya_Sans({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-body-src' });
const story = Yeseva_One({ subsets: ['latin'], weight: '400', variable: '--font-story-src' });

const title = 'Warrior Kings', description = 'A story adventure through five centuries of the Benin Kingdom, told from Benin’s side.';
export const metadata: Metadata = { metadataBase: new URL(SITE), title, description, appleWebApp: { capable: true, title, statusBarStyle: 'black-translucent' }, alternates: { canonical: './' }, openGraph: { type: 'website', siteName: title, title, description, url: './' }, twitter: { card: 'summary_large_image' } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover', themeColor: '#1c0f0c' };

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${body.variable} ${story.variable}`}><body><Stage>{children}</Stage></body></html>;
}
