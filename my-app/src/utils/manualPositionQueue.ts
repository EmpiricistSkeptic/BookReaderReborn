export interface ManualPositionQueueCallbacks {
  onPendingCount?: (count: number) => void;
  onFailure?: (count: number) => void;
  onSuccess?: () => void;
}

/**
 * In-memory ordered queue for manual position-change submissions.
 * No persistence/offline queue: if the Reader unmounts, pending items are lost.
 * The original payload (including event_id) is retained for every retry.
 */
export class ManualPositionChangeQueue<T> {
  private pending: T[] = [];
  private failed = false;
  private flushing = false;
  private flushPromise: Promise<void> = Promise.resolve();

  private readonly submit: (payload: T) => Promise<void>;
  private readonly callbacks: ManualPositionQueueCallbacks;

  constructor(
    submit: (payload: T) => Promise<void>,
    callbacks: ManualPositionQueueCallbacks = {}
  ) {
    this.submit = submit;
    this.callbacks = callbacks;
  }

  get pendingCount(): number {
    return this.pending.length;
  }

  get hasFailed(): boolean {
    return this.failed;
  }

  enqueue(payload: T): Promise<void> {
    this.pending.push(payload);
    this.callbacks.onPendingCount?.(this.pending.length);

    if (this.failed) {
      // Keep later events behind the failed head until retry or clear.
      return this.flushPromise;
    }

    return this.flush();
  }

  retry(): Promise<void> {
    if (this.pending.length === 0) {
      return this.flushPromise;
    }

    this.failed = false;
    return this.flush();
  }

  waitForIdle(): Promise<void> {
    return this.flushPromise;
  }

  clear(): void {
    this.pending = [];
    this.failed = false;
  }

  private flush(): Promise<void> {
    if (this.flushing) {
      return this.flushPromise;
    }

    const run = (async () => {
      this.flushing = true;
      try {
        while (this.pending.length > 0 && !this.failed) {
          const payload = this.pending[0];

          try {
            await this.submit(payload);
          } catch {
            this.failed = true;
            this.callbacks.onFailure?.(this.pending.length);
            return;
          }

          const index = this.pending.indexOf(payload);
          if (index >= 0) {
            this.pending.splice(index, 1);
          }
          this.callbacks.onPendingCount?.(this.pending.length);
        }

        this.failed = false;
        this.callbacks.onSuccess?.();
      } finally {
        this.flushing = false;
      }
    })();

    this.flushPromise = run;
    return run;
  }
}
