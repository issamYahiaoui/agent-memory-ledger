import Link from 'next/link';

export const metadata = { title: 'Not found · Ledger' };

export default function NotFound() {
  return (
    <section className="gone">
      <p className="eyebrow">404</p>
      <h1>Nothing is stored here.</h1>
      <p className="lead">This page does not exist.</p>
      <Link className="btn arrow" href="/memories">
        Open the memories
      </Link>
    </section>
  );
}
