'use client';
import { useEconomy } from '@/economy/store';

/** Hand-drawn cowrie: a ridged oval shell, not a generated picture. */
export function CowrieIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <ellipse cx="12" cy="12" rx="7.2" ry="10" fill="#f3e2b8" stroke="#6a3a18" strokeWidth="1.4" />
      <path d="M12 3.4c-1.6 2.4-1.6 14.8 0 17.2" fill="none" stroke="#8a4a22" strokeWidth="1.3" />
      <path d="M9.2 6.2c.8 1.4.8 10.2 0 11.6M14.8 6.2c-.8 1.4-.8 10.2 0 11.6" fill="none" stroke="#c4a46a" strokeWidth="1" />
      <ellipse cx="12" cy="12" rx="1.5" ry="3.4" fill="#5a3018" />
    </svg>
  );
}

/** Hand-drawn brass manilla: an open cuff, the old bracelet money. */
export function ManillaIcon({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <path d="M7.2 6.2c-3.4 2.2-4.4 8.2-1.6 11.4 2.2 2.5 6.4 2.8 9.2.6" fill="none" stroke="#c4923a" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M16.8 17.8c3.2-2.1 4.2-8 1.5-11.2C16.2 4.2 12.2 3.8 9.4 5.8" fill="none" stroke="#8e5628" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="7.4" cy="6.4" r="1.5" fill="#e0b45a" />
      <circle cx="16.6" cy="17.6" r="1.5" fill="#e0b45a" />
    </svg>
  );
}

export function Purse({ compact = false }: { compact?: boolean }) {
  const w = useEconomy((s) => s.wallet);
  return (
    <p className={`flex items-center gap-3 tabular-nums ${compact ? 'text-base' : 'text-lg'}`} aria-label={`${w.cowries} cowries, ${w.manillas} manillas`}>
      <span className="inline-flex items-center gap-1.5"><CowrieIcon className={compact ? 'size-4' : 'size-5'} /><b>{w.cowries}</b>{!compact && <span className="text-ash">cowries</span>}</span>
      <span className="inline-flex items-center gap-1.5"><ManillaIcon className={compact ? 'size-4' : 'size-5'} /><b>{w.manillas}</b>{!compact && <span className="text-ash">manillas</span>}</span>
    </p>
  );
}

export function RewardFlash() {
  const flash = useEconomy((s) => s.flash);
  if (!flash) return null;
  return (
    <p key={flash.key} role="status" className="story-toast pointer-events-none absolute inset-x-6 top-[18%] z-20 text-center font-display text-2xl">
      {flash.cowries > 0 && <span className="mr-3 inline-flex items-center gap-1"><CowrieIcon className="size-6" />+{flash.cowries}</span>}
      {flash.manillas > 0 && <span className="inline-flex items-center gap-1"><ManillaIcon className="size-6" />+{flash.manillas}</span>}
      <span className="mt-1 block text-lg text-frost/90">{flash.why}</span>
    </p>
  );
}

export function RewardSummary() {
  const lines = useEconomy((s) => s.summary), unsaved = useEconomy((s) => s.unsaved);
  if (unsaved) return <p role="status" className="mb-8 max-w-xl border-2 border-[#8e5628] bg-[#3a2418]/80 px-5 py-4 text-lg">These rewards could not be saved to your account. Check your connection before you play on.</p>;
  if (!lines?.length) return null;
  const cowries = lines.reduce((n, l) => n + l.cowries, 0), manillas = lines.reduce((n, l) => n + l.manillas, 0);
  return (
    <section className="mb-8 border-2 border-[#8e5628] bg-[#3a2418]/80 px-5 py-4" aria-label="Rewards">
      <h3 className="mb-3 font-display text-2xl text-ember">Rewards</h3>
      <ul className="grid gap-2 text-lg">{lines.map((l, i) => <li key={i} className="flex justify-between gap-4"><span>{l.why}</span><span className="tabular-nums">{l.cowries ? `+${l.cowries} cowries` : ''}{l.cowries && l.manillas ? ' · ' : ''}{l.manillas ? `+${l.manillas} manillas` : ''}{!l.cowries && !l.manillas ? '—' : ''}</span></li>)}</ul>
      <p className="mt-3 flex gap-4 font-bold"><span className="inline-flex items-center gap-1"><CowrieIcon />{cowries} cowries</span><span className="inline-flex items-center gap-1"><ManillaIcon />{manillas} manillas</span></p>
    </section>
  );
}
