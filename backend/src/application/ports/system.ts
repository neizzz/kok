export interface Clock {
  now(): Date;
}

export interface IdGenerator {
  nextId(): string;
  shortHex(length: number): string;
}
