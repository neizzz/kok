export interface Clock {
  now(): Date;
}

export interface HostEnvironment {
  getCurrentHostname(): string;
}
