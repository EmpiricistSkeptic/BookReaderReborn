export interface FlashLingoTransferStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface FlashLingoTransferPayload {
  translation_id: number;
  request_id: string;
  allow_duplicate: boolean;
}

export interface FlashLingoTransferResponse {
  status?: string;
}

export type FlashLingoTransferExecutor = (
  payload: FlashLingoTransferPayload
) => Promise<FlashLingoTransferResponse | null>;

export type FlashLingoRequestIdGenerator = () => string;

export interface PendingTransferOperation {
  accountId: string;
  translationId: number;
  text: string | null;
  requestId: string;
  allowDuplicate: boolean;
}

export interface TransferOutcome {
  accountId: string;
  translationId: number;
  operation: PendingTransferOperation;
  response: FlashLingoTransferResponse | null;
  error: unknown;
  succeeded: boolean;
  alertHookId: string;
}

export interface TransferCoordinatorListener {
  hookId: string;
  accountId: string;
  onTransferring(translationId: number, transferring: boolean): void;
  onTransferred(translationId: number): void;
}

interface PersistedPendingTransfer {
  requestId: string;
  allowDuplicate: boolean;
}

export interface FlashLingoTransferCoordinatorOptions {
  storage: FlashLingoTransferStorage;
  executeTransfer: FlashLingoTransferExecutor;
  generateRequestId: FlashLingoRequestIdGenerator;
  logger?: Pick<Console, "warn">;
}

export const PENDING_TRANSFER_STORAGE_PREFIX =
  "booklingo.flashlingo_pending_transfer.";

export function normalizeFlashLingoAccountId(raw: unknown): string | null {
  if (typeof raw === "number") {
    return Number.isSafeInteger(raw) && raw > 0 ? String(raw) : null;
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    return trimmed.length > 0 && trimmed.length <= 128 ? trimmed : null;
  }
  return null;
}

export function getPendingTransferStorageKey(
  accountId: string,
  translationId: number
): string {
  return `${PENDING_TRANSFER_STORAGE_PREFIX}${encodeURIComponent(
    accountId
  )}.${translationId}`;
}

function isPersistedPendingTransfer(
  value: unknown
): value is PersistedPendingTransfer {
  if (!value || typeof value !== "object") {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.requestId === "string" &&
    record.requestId.trim().length > 0 &&
    record.requestId.length <= 128 &&
    typeof record.allowDuplicate === "boolean"
  );
}

export class FlashLingoTransferCoordinator {
  private readonly storage: FlashLingoTransferStorage;
  private readonly executeTransfer: FlashLingoTransferExecutor;
  private readonly generateRequestId: FlashLingoRequestIdGenerator;
  private readonly logger: Pick<Console, "warn">;

  private readonly pendingByKey = new Map<string, PendingTransferOperation>();
  private readonly loadPromises = new Map<
    string,
    Promise<PendingTransferOperation | null>
  >();
  private readonly preparePromises = new Map<
    string,
    Promise<PendingTransferOperation>
  >();
  private readonly inFlight = new Map<string, Promise<TransferOutcome>>();
  private readonly listeners = new Map<string, TransferCoordinatorListener>();

  constructor(options: FlashLingoTransferCoordinatorOptions) {
    this.storage = options.storage;
    this.executeTransfer = options.executeTransfer;
    this.generateRequestId = options.generateRequestId;
    this.logger = options.logger ?? console;
  }

  private operationKey(accountId: string, translationId: number): string {
    return `${encodeURIComponent(accountId)}:${translationId}`;
  }

  subscribe(listener: TransferCoordinatorListener): () => void {
    this.listeners.set(listener.hookId, listener);
    return () => {
      if (this.listeners.get(listener.hookId) === listener) {
        this.listeners.delete(listener.hookId);
      }
    };
  }

  getPending(
    accountId: string,
    translationId: number
  ): PendingTransferOperation | undefined {
    return this.pendingByKey.get(
      this.operationKey(accountId, translationId)
    );
  }

  joinInFlight(
    accountId: string,
    translationId: number
  ): Promise<TransferOutcome> | null {
    const promise = this.inFlight.get(
      this.operationKey(accountId, translationId)
    );
    if (!promise) {
      return null;
    }
    this.notifyTransferring(accountId, translationId, true);
    return promise;
  }

  async loadPendingOperation(
    accountId: string,
    translationId: number
  ): Promise<PendingTransferOperation | null> {
    const key = this.operationKey(accountId, translationId);
    if (this.pendingByKey.has(key)) {
      return this.pendingByKey.get(key) ?? null;
    }
    const existingLoad = this.loadPromises.get(key);
    if (existingLoad) {
      return existingLoad;
    }

    const loadPromise = (async (): Promise<PendingTransferOperation | null> => {
      const storageKey = getPendingTransferStorageKey(
        accountId,
        translationId
      );
      try {
        const raw = await this.storage.getItem(storageKey);
        if (!raw) {
          return null;
        }
        if (this.pendingByKey.has(key)) {
          return this.pendingByKey.get(key) ?? null;
        }
        const parsed: unknown = JSON.parse(raw);
        if (!isPersistedPendingTransfer(parsed)) {
          await this.storage.removeItem(storageKey);
          return null;
        }
        const operation: PendingTransferOperation = {
          accountId,
          translationId,
          text: null,
          requestId: parsed.requestId,
          allowDuplicate: parsed.allowDuplicate,
        };
        this.pendingByKey.set(key, operation);
        return operation;
      } catch (error) {
        this.logger.warn(
          "[FlashLingo] Failed to load pending transfer UUID:",
          error
        );
        return null;
      }
    })();

    this.loadPromises.set(key, loadPromise);
    try {
      return await loadPromise;
    } finally {
      this.loadPromises.delete(key);
    }
  }

  private async persistPendingOperation(
    accountId: string,
    translationId: number,
    operation: PendingTransferOperation | null
  ): Promise<void> {
    const storageKey = getPendingTransferStorageKey(
      accountId,
      translationId
    );
    try {
      if (operation === null) {
        await this.storage.removeItem(storageKey);
      } else {
        const persisted: PersistedPendingTransfer = {
          requestId: operation.requestId,
          allowDuplicate: operation.allowDuplicate,
        };
        await this.storage.setItem(storageKey, JSON.stringify(persisted));
      }
    } catch (error) {
      this.logger.warn(
        "[FlashLingo] Failed to persist pending transfer UUID:",
        error
      );
    }
  }

  async prepareOperation(
    accountId: string,
    translationId: number,
    text: string,
    generateRequestId: FlashLingoRequestIdGenerator = this.generateRequestId
  ): Promise<PendingTransferOperation> {
    const key = this.operationKey(accountId, translationId);
    const existingPrepare = this.preparePromises.get(key);
    if (existingPrepare) {
      return existingPrepare;
    }

    const preparePromise = (async (): Promise<PendingTransferOperation> => {
      await this.loadPendingOperation(accountId, translationId);
      let operation = this.pendingByKey.get(key);

      if (
        operation &&
        operation.text !== null &&
        operation.text !== text &&
        !this.inFlight.has(key)
      ) {
        this.pendingByKey.delete(key);
        await this.persistPendingOperation(accountId, translationId, null);
        operation = undefined;
      }

      if (operation && operation.text === null) {
        operation = { ...operation, text };
        this.pendingByKey.set(key, operation);
      }

      if (!operation) {
        const requestId = generateRequestId();
        operation = {
          accountId,
          translationId,
          text,
          requestId,
          allowDuplicate: false,
        };
        this.pendingByKey.set(key, operation);
      }

      await this.persistPendingOperation(accountId, translationId, operation);
      return operation;
    })();

    this.preparePromises.set(key, preparePromise);
    try {
      return await preparePromise;
    } finally {
      this.preparePromises.delete(key);
    }
  }

  async clearPending(
    accountId: string,
    translationId: number,
    expectedRequestId?: string
  ): Promise<boolean> {
    const key = this.operationKey(accountId, translationId);
    const current = this.pendingByKey.get(key);
    if (!current) {
      return false;
    }
    if (
      expectedRequestId !== undefined &&
      current.requestId !== expectedRequestId
    ) {
      return false;
    }
    this.pendingByKey.delete(key);
    await this.persistPendingOperation(accountId, translationId, null);
    return true;
  }

  async clearPendingIfNotInFlight(
    accountId: string,
    translationId: number
  ): Promise<boolean> {
    const key = this.operationKey(accountId, translationId);
    if (this.inFlight.has(key)) {
      return false;
    }
    if (!this.pendingByKey.has(key)) {
      return false;
    }
    this.pendingByKey.delete(key);
    await this.persistPendingOperation(accountId, translationId, null);
    return true;
  }

  async confirmDuplicate(
    accountId: string,
    translationId: number,
    requestId: string
  ): Promise<PendingTransferOperation | null> {
    const key = this.operationKey(accountId, translationId);
    const current = this.pendingByKey.get(key);
    if (!current || current.requestId !== requestId) {
      return null;
    }
    const next: PendingTransferOperation = {
      ...current,
      allowDuplicate: true,
    };
    this.pendingByKey.set(key, next);
    await this.persistPendingOperation(accountId, translationId, next);
    return next;
  }

  private notifyTransferring(
    accountId: string,
    translationId: number,
    transferring: boolean
  ): void {
    for (const listener of Array.from(this.listeners.values())) {
      if (listener.accountId === accountId) {
        listener.onTransferring(translationId, transferring);
      }
    }
  }

  private notifyTransferred(accountId: string, translationId: number): void {
    for (const listener of Array.from(this.listeners.values())) {
      if (listener.accountId === accountId) {
        listener.onTransferred(translationId);
      }
    }
  }

  private pickAlertHook(accountId: string, initiatorHookId: string): string {
    const initiator = this.listeners.get(initiatorHookId);
    if (initiator && initiator.accountId === accountId) {
      return initiatorHookId;
    }
    for (const listener of Array.from(this.listeners.values())) {
      if (listener.accountId === accountId) {
        return listener.hookId;
      }
    }
    return initiatorHookId;
  }

  startTransfer(
    operation: PendingTransferOperation,
    initiatorHookId: string
  ): { promise: Promise<TransferOutcome>; joined: boolean } {
    const key = this.operationKey(
      operation.accountId,
      operation.translationId
    );
    const existing = this.inFlight.get(key);
    if (existing) {
      return { promise: existing, joined: true };
    }

    let promise!: Promise<TransferOutcome>;
    promise = Promise.resolve().then(async (): Promise<TransferOutcome> => {
      this.notifyTransferring(
        operation.accountId,
        operation.translationId,
        true
      );
      try {
        const response = await this.executeTransfer({
          translation_id: operation.translationId,
          request_id: operation.requestId,
          allow_duplicate: operation.allowDuplicate,
        });
        const current = this.pendingByKey.get(key);
        if (current && current.requestId === operation.requestId) {
          this.pendingByKey.delete(key);
          await this.persistPendingOperation(
            operation.accountId,
            operation.translationId,
            null
          );
        }
        this.notifyTransferred(operation.accountId, operation.translationId);
        return {
          accountId: operation.accountId,
          translationId: operation.translationId,
          operation,
          response: response ?? null,
          error: null,
          succeeded: true,
          alertHookId: this.pickAlertHook(
            operation.accountId,
            initiatorHookId
          ),
        };
      } catch (error) {
        return {
          accountId: operation.accountId,
          translationId: operation.translationId,
          operation,
          response: null,
          error,
          succeeded: false,
          alertHookId: this.pickAlertHook(
            operation.accountId,
            initiatorHookId
          ),
        };
      } finally {
        if (this.inFlight.get(key) === promise) {
          this.inFlight.delete(key);
        }
        this.notifyTransferring(
          operation.accountId,
          operation.translationId,
          false
        );
      }
    });

    this.inFlight.set(key, promise);
    return { promise, joined: false };
  }
}
