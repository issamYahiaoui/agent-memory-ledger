/**
 * The service's own Drizzle migrations, bundled as text and applied in order, so the playground
 * database has exactly the production schema (pgvector column, append-only triggers included).
 */
const files = import.meta.glob<string>('../../../drizzle/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const MIGRATIONS: readonly string[] = Object.keys(files)
  .sort()
  .map((name) => files[name] ?? '');

/** drizzle-kit separates statements with this marker. */
export function statements(migration: string): string[] {
  return migration
    .split('--> statement-breakpoint')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
