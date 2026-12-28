'use client';
import dynamic from 'next/dynamic';

// The engine is a separate chunk, so the page itself paints before Three.js arrives.
const App = dynamic(() => import('@/ui/App'), { ssr: false, loading: () => <main className="grid h-full place-items-center"><h1 className="font-display text-6xl">Warrior Kings</h1></main> });
export default function Page() { return <App />; }
