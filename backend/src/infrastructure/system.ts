import { randomBytes, randomUUID } from 'node:crypto';
import type { Clock, IdGenerator } from '../application/ports/system.js';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export class CryptoIdGenerator implements IdGenerator {
  nextId(): string {
    return randomUUID();
  }

  shortHex(length: number): string {
    return randomBytes(Math.ceil(length / 2))
      .toString('hex')
      .slice(0, length);
  }
}
