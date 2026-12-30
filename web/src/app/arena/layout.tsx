import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const title = 'Warrior Kings: Outpost Arena', description = 'Benin’s warriors come for the bronzes. Take a red-earth outpost from its British garrison, alone or with friends, in your browser.';
export const metadata: Metadata = { title, description, openGraph: { type: 'website', siteName: 'Warrior Kings', title, description, url: './' } };
export default function Layout({ children }: { children: ReactNode }) { return children; }
