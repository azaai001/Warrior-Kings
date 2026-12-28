import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="story grid h-full content-center overflow-y-auto justify-items-start gap-6 px-6 sm:px-14">
      <title>Page not found | Warrior Kings</title>
      <h1 className="font-display text-5xl leading-none sm:text-7xl">This road leads nowhere</h1>
      <p className="max-w-md text-xl text-frost/90">The page you asked for is not here. It may have moved, or the address may be mistyped.</p>
      <Link href="/" className="bg-(--color-coral) px-7 py-3 text-xl font-bold text-white hover:bg-[#a82a16]">Go to the story</Link>
      <Link href="/arena/" className="inline-flex min-h-11 items-center text-lg underline underline-offset-4 hover:text-ember">Go to the castle arena</Link>
    </main>
  );
}
