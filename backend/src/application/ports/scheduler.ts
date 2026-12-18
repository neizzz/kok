export interface CronCalculator {
  validate(cronExpr: string, timezone: string): void;
  nextOccurrence(cronExpr: string, timezone: string, after: Date): Date;
}
