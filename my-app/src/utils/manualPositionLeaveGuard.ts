export const MANUAL_POSITION_LEAVE_GRACE_MS = 1500;

export interface ManualPositionLeaveQueue {
  readonly pendingCount: number;
  readonly hasFailed: boolean;
  waitForIdle(): Promise<void>;
  clear(): void;
}

export interface ManualPositionBeforeRemoveEvent<TAction = unknown> {
  preventDefault(): void;
  data?: {
    action?: TAction;
  };
}

export interface ManualPositionLeaveWarningHandlers {
  leaveAnyway(): void;
  retry?(): void;
}

export interface ManualPositionLeaveGuardOptions<TAction = unknown> {
  getQueue(): ManualPositionLeaveQueue | null;
  isActive(): boolean;
  dispatchAction(action: TAction | undefined): void;
  showSavingWarning(
    pendingCount: number,
    handlers: ManualPositionLeaveWarningHandlers
  ): void;
  showFailedWarning(
    pendingCount: number,
    handlers: Required<ManualPositionLeaveWarningHandlers>
  ): void;
  onLeaveAnyway(): void;
  onRetry(): void;
  timeoutMs?: number;
}

/**
 * Coordinates the Reader's beforeRemove guard with the in-memory manual
 * position queue. It waits briefly for pending writes to drain, but never
 * starts more than one wait at a time and never duplicates the original
 * navigation action.
 */
export class ManualPositionLeaveGuard<TAction = unknown> {
  private readonly getQueue: () => ManualPositionLeaveQueue | null;
  private readonly isActive: () => boolean;
  private readonly dispatchAction: (action: TAction | undefined) => void;
  private readonly showSavingWarning: (
    pendingCount: number,
    handlers: ManualPositionLeaveWarningHandlers
  ) => void;
  private readonly showFailedWarning: (
    pendingCount: number,
    handlers: Required<ManualPositionLeaveWarningHandlers>
  ) => void;
  private readonly onLeaveAnyway: () => void;
  private readonly onRetry: () => void;
  private readonly timeoutMs: number;

  private waiting = false;
  private operationId = 0;
  private timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  private cancelActiveWait: (() => void) | null = null;
  private activeAction: TAction | undefined = undefined;
  private hasActiveAction = false;
  private dispatching = false;

  constructor(options: ManualPositionLeaveGuardOptions<TAction>) {
    this.getQueue = options.getQueue;
    this.isActive = options.isActive;
    this.dispatchAction = options.dispatchAction;
    this.showSavingWarning = options.showSavingWarning;
    this.showFailedWarning = options.showFailedWarning;
    this.onLeaveAnyway = options.onLeaveAnyway;
    this.onRetry = options.onRetry;
    this.timeoutMs = options.timeoutMs ?? MANUAL_POSITION_LEAVE_GRACE_MS;
  }

  handleBeforeRemove(
    event: ManualPositionBeforeRemoveEvent<TAction>
  ): void {
    // This is our own re-dispatch of the preserved action. Let it through
    // without starting another wait or preventing it again.
    if (this.dispatching) {
      return;
    }

    const queue = this.getQueue();
    const pendingCount = queue?.pendingCount ?? 0;
    if (pendingCount === 0) {
      return;
    }

    event.preventDefault();

    if (this.waiting) {
      // A queue-drain wait is already in progress. Repeated back presses must
      // not start another wait or show another alert.
      return;
    }

    if (!queue || !this.isActive()) {
      return;
    }

    const action = event.data?.action;

    if (queue.hasFailed) {
      this.presentFailedWarning(queue, action);
      return;
    }

    this.startWait(queue, action);
  }

  dispose(): void {
    this.resetWaitState();
  }

  private resetWaitState(): void {
    this.operationId += 1;
    this.waiting = false;
    this.hasActiveAction = false;
    this.activeAction = undefined;
    this.cancelActiveWait?.();
    this.cancelActiveWait = null;
    if (this.timeoutHandle !== null) {
      clearTimeout(this.timeoutHandle);
      this.timeoutHandle = null;
    }
  }

  private startWait(queue: ManualPositionLeaveQueue, action: TAction | undefined): void {
    const operationId = ++this.operationId;
    this.waiting = true;
    this.activeAction = action;
    this.hasActiveAction = true;

    let settled = false;

    const settle = () => {
      if (settled) {
        return;
      }
      settled = true;
      if (this.timeoutHandle !== null) {
        clearTimeout(this.timeoutHandle);
        this.timeoutHandle = null;
      }
      this.cancelActiveWait = null;
    };

    const finish = (result: "idle" | "failed" | "timeout") => {
      if (settled) {
        return;
      }
      settle();

      if (operationId !== this.operationId || !this.waiting) {
        return;
      }

      this.waiting = false;
      const capturedAction = this.hasActiveAction
        ? this.activeAction
        : undefined;
      this.hasActiveAction = false;
      this.activeAction = undefined;

      if (!this.isActive()) {
        return;
      }

      if (queue.hasFailed) {
        this.presentFailedWarning(queue, capturedAction);
        return;
      }

      if (result === "failed") {
        this.presentFailedWarning(queue, capturedAction);
        return;
      }

      if (result === "idle") {
        if (queue.pendingCount === 0) {
          this.dispatchOriginalAction(capturedAction);
        } else {
          this.presentSavingWarning(queue.pendingCount, capturedAction);
        }
        return;
      }

      if (queue.pendingCount === 0) {
        this.dispatchOriginalAction(capturedAction);
      } else {
        this.presentSavingWarning(queue.pendingCount, capturedAction);
      }
    };

    this.cancelActiveWait = () => {
      settled = true;
      if (this.timeoutHandle !== null) {
        clearTimeout(this.timeoutHandle);
        this.timeoutHandle = null;
      }
    };

    this.timeoutHandle = setTimeout(() => {
      finish("timeout");
    }, this.timeoutMs);

    let idlePromise: Promise<void>;
    try {
      idlePromise = queue.waitForIdle();
    } catch {
      finish("failed");
      return;
    }

    Promise.resolve(idlePromise).then(
      () => {
        if (this.getQueue()?.hasFailed) {
          finish("failed");
        } else if (this.getQueue()?.pendingCount === 0) {
          finish("idle");
        } else {
          finish("timeout");
        }
      },
      () => {
        finish("failed");
      }
    );
  }

  private presentFailedWarning(
    queue: ManualPositionLeaveQueue,
    action: TAction | undefined
  ): void {
    const pendingCount = Math.max(1, queue.pendingCount);
    this.showFailedWarning(pendingCount, {
      retry: () => {
        if (!this.isActive()) {
          return;
        }
        this.onRetry();
      },
      leaveAnyway: () => {
        this.leaveAnyway(action);
      },
    });
  }

  private presentSavingWarning(
    pendingCount: number,
    action: TAction | undefined
  ): void {
    this.showSavingWarning(Math.max(1, pendingCount), {
      leaveAnyway: () => {
        this.leaveAnyway(action);
      },
    });
  }

  private leaveAnyway(action: TAction | undefined): void {
    if (!this.isActive()) {
      return;
    }
    this.resetWaitState();
    this.onLeaveAnyway();
    this.dispatchOriginalAction(action);
  }

  private dispatchOriginalAction(action: TAction | undefined): void {
    if (!this.isActive()) {
      return;
    }

    this.dispatching = true;
    try {
      this.dispatchAction(action);
    } finally {
      this.dispatching = false;
    }
  }
}
