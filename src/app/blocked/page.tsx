import { AlertCircle } from 'lucide-react';

export default function BlockedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--paper)] px-4">
      <div className="w-full max-w-md rounded-surface border border-[var(--card-edge)] bg-[var(--card)] p-8 text-center [box-shadow:var(--inner),var(--shadow-s)]">
        <div className="mb-6 flex justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-pill bg-[var(--danger-soft)]">
            <AlertCircle className="h-8 w-8 text-[var(--danger-text)]" strokeWidth={1.8} />
          </span>
        </div>

        <h1 className="mb-2 t-h3 font-semibold leading-[30px] tracking-[-.012em] text-[var(--ink)]">
          Service not available
        </h1>
        <p className="t-small leading-[22px] text-[var(--ink-2)]">
          Access from this region is blocked. Contact support if you need an exception.
        </p>
      </div>
    </div>
  );
}
