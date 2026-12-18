import type { RunDueSchedulesUseCase } from '../../application/useCases/schedules.js';

export class PollingScheduleRunner {
  private timer: ReturnType<typeof setInterval> | null = null;
  private runningTick = false;

  constructor(
    private readonly runDueSchedules: RunDueSchedulesUseCase,
    private readonly intervalMs: number = 15_000,
    private readonly onError: (err: unknown) => void = (err) => {
      console.error('[kok-scheduler] Tick failed:', err);
    },
  ) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, this.intervalMs);
    this.timer.unref?.();
    void this.tick();
  }

  async stop(): Promise<void> {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  async tick(): Promise<void> {
    if (this.runningTick) return;
    this.runningTick = true;
    try {
      await this.runDueSchedules.execute();
    } catch (err) {
      this.onError(err);
    } finally {
      this.runningTick = false;
    }
  }
}
