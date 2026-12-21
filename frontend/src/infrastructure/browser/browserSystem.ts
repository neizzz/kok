import type { Clock, HostEnvironment } from '../../application/ports/system.ts';

export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

export class BrowserHostEnvironment implements HostEnvironment {
  getCurrentHostname(): string {
    return typeof window !== 'undefined' ? window.location.hostname : '';
  }
}
