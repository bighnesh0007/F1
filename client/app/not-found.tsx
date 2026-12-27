import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="font-display text-6xl font-bold text-accent">404</p>
      <p className="mt-3 font-display text-2xl font-bold">Page not found</p>
      <p className="mt-2 text-muted">This page doesn&apos;t exist — it may have been moved or removed.</p>
      <Link href="/" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-sm font-semibold text-accent-ink">
        Back to home
      </Link>
    </div>
  );
}
