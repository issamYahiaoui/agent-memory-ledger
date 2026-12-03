import { Injectable } from '@nestjs/common';
import { Clock, IdGenerator } from '../application/ports.js';

@Injectable()
export class SystemClock extends Clock {
  now(): Date {
    return new Date();
  }
}

@Injectable()
export class RandomUuidGenerator extends IdGenerator {
  next(): string {
    // Web Crypto: the same in Node 22 and in browsers.
    return globalThis.crypto.randomUUID();
  }
}
