/** Base class for every rule the memory domain refuses to break. */
export abstract class MemoryDomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidMemoryValueError extends MemoryDomainError {
  readonly code = 'invalid_value';
}

export class MemoryNotActiveError extends MemoryDomainError {
  readonly code = 'memory_not_active';

  constructor(memoryId: string, status: string) {
    super(`Memory ${memoryId} is ${status} and cannot change`);
  }
}

export class CrossTenantOperationError extends MemoryDomainError {
  readonly code = 'cross_tenant';

  constructor() {
    super('Memories from different tenants cannot be combined');
  }
}

export class SelfReferenceError extends MemoryDomainError {
  readonly code = 'self_reference';

  constructor(memoryId: string, operation: string) {
    super(`Memory ${memoryId} cannot ${operation} itself`);
  }
}

export class InvalidEventStreamError extends MemoryDomainError {
  readonly code = 'invalid_event_stream';
}
