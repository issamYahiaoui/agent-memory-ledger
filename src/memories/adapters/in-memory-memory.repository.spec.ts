import { memoryRepositoryContract } from '../testing/memory-repository.contract.js';
import { InMemoryMemoryRepository } from './in-memory-memory.repository.js';

memoryRepositoryContract('InMemoryMemoryRepository', () =>
  Promise.resolve(new InMemoryMemoryRepository()),
);
