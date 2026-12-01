import { randomUUID } from 'node:crypto';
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
    return randomUUID();
  }
}
