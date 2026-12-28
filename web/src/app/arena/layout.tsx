import type { Metadata } from 'next';
import type { ReactNode } from 'react';

const title = 'Warrior Kings: Castle Arena', description = 'A medieval first-person shooter in the browser. Powder, bows and blades inside a winter castle.';
export const metadata: Metadata = { title, description, openGraph: { type: 'website', siteName: 'Warrior Kings', title, description, url: './' } };
export default function Layout({ children }: { children: ReactNode }) { return children; }
