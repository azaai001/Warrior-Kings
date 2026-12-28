'use client';
import dynamic from 'next/dynamic';

// The engine is a separate chunk, so the page itself paints before Three.js arrives.
const Story = dynamic(() => import('@/story/ui/Story'), { ssr: false, loading: () => <main className="story grid h-full place-items-center"><h1 className="font-display text-6xl">Warrior Kings</h1></main> });
export default function Page() { return <Story />; }
