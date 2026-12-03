import Link from 'next/link';

export const metadata = { title: 'Not found · Ledger' };

export default function NotFound() {
  return (
    <div className="space-y-4 py-12">
      <p className="eyebrow">404</p>
      <h1 className="text-4xl">Nothing is stored here.</h1>
      <p className="lead">This page does not exist.</p>
      <Link className="btn arrow" href="/memories">
        Open the memories
      </Link>
    </div>
  );
}
