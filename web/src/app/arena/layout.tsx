import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const title = 'Warrior Kings: Castle Arena', description = 'Benin’s warriors sail to London for revenge. Take a castle from its British garrison, alone or with others, in your browser.';
export const metadata: Metadata = { title, description, openGraph: { type: 'website', siteName: 'Warrior Kings', title, description, url: './' } };
export default function Layout({ children }: { children: ReactNode }) { return children; }
