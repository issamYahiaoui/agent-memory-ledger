import { PrismaMemoryRepository } from '../src/memories/adapters/prisma-memory.repository.js';
import { Memory } from '../src/memories/domain/memory.js';
import { FixedClock, newMemory, SequentialIds, stamp } from '../src/memories/testing/fixtures.js';
import { memoryRepositoryContract } from '../src/memories/testing/memory-repository.contract.js';
import type { PrismaService } from '../src/shared/prisma.service.js';
import { connectPrisma, resetDatabase } from './support/database.js';

let prisma: PrismaService;

beforeAll(() => {
  prisma = connectPrisma();
});

afterAll(async () => {
  await prisma.$disconnect();
});

memoryRepositoryContract('PrismaMemoryRepository', async () => {
  await resetDatabase(prisma);
  return new PrismaMemoryRepository(prisma);
});

describe('ledger_events table', () => {
  beforeEach(async () => {
    await resetDatabase(prisma);
    const ids = new SequentialIds();
    await new PrismaMemoryRepository(prisma).save(
      Memory.add(newMemory(ids), stamp(ids, new FixedClock())),
    );
  });

  it('refuses UPDATE: the ledger is append-only', async () => {
    await expect(
      prisma.$executeRawUnsafe(`UPDATE ledger_events SET type = 'Tampered'`),
    ).rejects.toThrow(/append-only/);
  });

  it('refuses DELETE: the ledger is append-only', async () => {
    await expect(prisma.$executeRawUnsafe('DELETE FROM ledger_events')).rejects.toThrow(
      /append-only/,
    );
    expect(await prisma.ledgerEvent.count()).toBe(1);
  });

  it('has the pgvector extension installed for the retrieval context', async () => {
    const rows = await prisma.$queryRaw<{ extname: string }[]>`
      SELECT extname FROM pg_extension WHERE extname = 'vector'`;
    expect(rows).toHaveLength(1);
  });
});
