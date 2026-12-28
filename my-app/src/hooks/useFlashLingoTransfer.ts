import { useCallback, useContext, useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AppAlertOptions } from "../components/AppAlert";
import { AuthContext } from "../contexts/AuthContext";
import {
  getFlashLingoDictionaryStatus,
  transferFlashLingoDictionaryEntry,
} from "../services/apiService";
import {
  getFlashLingoDuplicateEntries,
  getFlashLingoErrorMessage,
  isFlashLingoDuplicateError,
  isFlashLingoIdempotencyConflict,
} from "../utils/flashlingoErrors";
import { generateFlashLingoRequestId } from "../utils/flashlingoRequestId";
import {
  FlashLingoTransferCoordinator,
  normalizeFlashLingoAccountId,
  type PendingTransferOperation,
  type TransferOutcome,
} from "../utils/flashLingoTransferCoordinator";

const MAX_DICTIONARY_TEXT_LENGTH = 255;

export interface FlashLingoDictionaryTransferEntry {
  id: number;
  original_text: string;
}

interface UseFlashLingoTransferOptions {
  showAppAlert: (options: AppAlertOptions) => void;
}

const flashLingoTransferCoordinator = new FlashLingoTransferCoordinator({
  storage: AsyncStorage,
  executeTransfer: async (payload) => {
    const response = await transferFlashLingoDictionaryEntry(payload);
    return response ? { status: response.status } : null;
  },
  generateRequestId: () => generateFlashLingoRequestId(),
});

let nextHookId = 0;
function createHookId(): string {
  nextHookId += 1;
  return `flashlingo-transfer-hook-${nextHookId}`;
}

function truncateEntryText(text: string, maxLength = 48): string {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (normalized.length <= maxLength) {
    return normalized;
  }
  return `${normalized.slice(0, maxLength).trimEnd()}…`;
}

export function useFlashLingoTransfer({
  showAppAlert,
}: UseFlashLingoTransferOptions) {
  const [transferredIds, setTransferredIds] = useState<Set<number>>(
    () => new Set()
  );
  const [transferringIds, setTransferringIds] = useState<Set<number>>(
    () => new Set()
  );
  const [hookId] = useState<string>(() => createHookId());

  const authContext = useContext(AuthContext);
  const accountId = normalizeFlashLingoAccountId(authContext?.user?.id);
  const accountIdRef = useRef<string | null>(accountId);
  const statusRequestVersionRef = useRef(0);
  const mountedRef = useRef(true);
  const runTransferRef = useRef<
    (operation: PendingTransferOperation, displayText: string) => Promise<void>
  >(async () => {});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (accountIdRef.current === accountId) {
      return;
    }
    accountIdRef.current = accountId;
    statusRequestVersionRef.current += 1;
    if (mountedRef.current) {
      setTransferredIds(new Set());
      setTransferringIds(new Set());
    }
  }, [accountId]);

  useEffect(() => {
    if (!accountId) {
      return;
    }
    return flashLingoTransferCoordinator.subscribe({
      hookId,
      accountId,
      onTransferring: (translationId, transferring) => {
        if (!mountedRef.current || accountIdRef.current !== accountId) {
          return;
        }
        setTransferringIds((previous) => {
          const next = new Set(previous);
          if (transferring) {
            next.add(translationId);
          } else {
            next.delete(translationId);
          }
          return next;
        });
      },
      onTransferred: (translationId) => {
        if (!mountedRef.current || accountIdRef.current !== accountId) {
          return;
        }
        statusRequestVersionRef.current += 1;
        setTransferredIds((previous) => {
          const next = new Set(previous);
          next.add(translationId);
          return next;
        });
      },
    });
  }, [accountId, hookId]);

  const syncTransferredStatus = useCallback(
    async (translationIds: number[]) => {
      if (!accountId) {
        return;
      }
      const ids = Array.from(
        new Set(
          translationIds.filter(
            (id) => Number.isInteger(id) && id > 0
          )
        )
      );
      const requestVersion = ++statusRequestVersionRef.current;

      if (ids.length === 0) {
        if (mountedRef.current && accountIdRef.current === accountId) {
          setTransferredIds(new Set());
        }
        return;
      }

      try {
        const response = await getFlashLingoDictionaryStatus(ids);
        if (
          !mountedRef.current ||
          accountIdRef.current !== accountId ||
          requestVersion !== statusRequestVersionRef.current
        ) {
          return;
        }

        const validIds = new Set(ids);
        const next = new Set<number>();
        for (const id of response.transferred_translation_ids) {
          if (validIds.has(id)) {
            next.add(id);
          }
        }
        for (const id of next) {
          await flashLingoTransferCoordinator.clearPendingIfNotInFlight(
            accountId,
            id
          );
        }
        if (
          !mountedRef.current ||
          accountIdRef.current !== accountId ||
          requestVersion !== statusRequestVersionRef.current
        ) {
          return;
        }
        setTransferredIds(next);
      } catch (error) {
        if (
          accountIdRef.current !== accountId ||
          requestVersion !== statusRequestVersionRef.current
        ) {
          return;
        }
        // Keep entries available when status cannot be loaded. The backend
        // remains the source of truth and a later refresh can reconcile state.
        console.warn("Failed to load FlashLingo transfer status:", error);
      }
    },
    [accountId]
  );

  const processTransferOutcome = useCallback(
    async (outcome: TransferOutcome, displayText: string) => {
      if (
        !outcome.succeeded &&
        isFlashLingoIdempotencyConflict(outcome.error)
      ) {
        await flashLingoTransferCoordinator.clearPending(
          outcome.accountId,
          outcome.translationId,
          outcome.operation.requestId
        );
      }

      if (
        !mountedRef.current ||
        accountIdRef.current !== outcome.accountId ||
        outcome.alertHookId !== hookId
      ) {
        return;
      }

      if (outcome.succeeded) {
        const alreadyTransferred =
          outcome.response?.status === "already_transferred";
        showAppAlert({
          title: "Added to FlashLingo",
          message: alreadyTransferred
            ? `"${truncateEntryText(displayText)}" is already in FlashLingo.`
            : `"${truncateEntryText(displayText)}" was added to FlashLingo.`,
          type: "success",
        });
        return;
      }

      if (isFlashLingoDuplicateError(outcome.error)) {
        const duplicates = getFlashLingoDuplicateEntries(outcome.error);
        const existingTranslations = (
          duplicates[0]?.translations ?? []
        ).join(", ");
        const message =
          existingTranslations.length > 0
            ? `A flashcard for "${truncateEntryText(displayText)}" already exists in FlashLingo (${existingTranslations}). Add it anyway?`
            : `A flashcard for "${truncateEntryText(displayText)}" already exists in FlashLingo for this language pair. Add it anyway?`;

        showAppAlert({
          title: "Entry already in FlashLingo",
          message,
          type: "warning",
          buttons: [
            {
              text: "Cancel",
              style: "cancel",
              onPress: () => {
                if (
                  !mountedRef.current ||
                  accountIdRef.current !== outcome.accountId
                ) {
                  return;
                }
                void flashLingoTransferCoordinator.clearPending(
                  outcome.accountId,
                  outcome.translationId,
                  outcome.operation.requestId
                );
              },
            },
            {
              text: "Add anyway",
              style: "default",
              onPress: () => {
                void (async () => {
                  if (
                    !mountedRef.current ||
                    accountIdRef.current !== outcome.accountId
                  ) {
                    return;
                  }
                  const next =
                    await flashLingoTransferCoordinator.confirmDuplicate(
                      outcome.accountId,
                      outcome.translationId,
                      outcome.operation.requestId
                    );
                  if (!next) {
                    return;
                  }
                  await runTransferRef.current(next, displayText);
                })();
              },
            },
          ],
        });
      } else if (isFlashLingoIdempotencyConflict(outcome.error)) {
        showAppAlert({
          title: "Could not add to FlashLingo",
          message: getFlashLingoErrorMessage(
            outcome.error,
            "This request conflicts with an earlier operation. Try adding the entry again."
          ),
          type: "error",
        });
      } else {
        // Preserve the request ID so later retries reuse FlashLingo's
        // idempotency key. The backend remains the source of truth.
        showAppAlert({
          title: "Could not add to FlashLingo",
          message: getFlashLingoErrorMessage(
            outcome.error,
            "Could not add this entry to FlashLingo. Please try again."
          ),
          type: "error",
        });
      }
    },
    [hookId, showAppAlert]
  );

  const runTransfer = useCallback(
    async (operation: PendingTransferOperation, displayText: string) => {
      const { promise } = flashLingoTransferCoordinator.startTransfer(
        operation,
        hookId
      );
      const outcome = await promise;
      await processTransferOutcome(outcome, displayText);
    },
    [hookId, processTransferOutcome]
  );

  useEffect(() => {
    runTransferRef.current = runTransfer;
  }, [runTransfer]);

  const transferEntry = useCallback(
    async (entry: FlashLingoDictionaryTransferEntry): Promise<void> => {
      const currentAccountId = accountIdRef.current;
      if (!currentAccountId) {
        showAppAlert({
          title: "Cannot add to FlashLingo",
          message: "Sign in to add entries to FlashLingo.",
          type: "error",
        });
        return;
      }

      const translationId = entry.id;
      if (!Number.isInteger(translationId) || translationId <= 0) {
        return;
      }
      if (transferredIds.has(translationId)) {
        return;
      }

      const text = (entry.original_text ?? "").trim();
      if (!text) {
        showAppAlert({
          title: "Cannot add to FlashLingo",
          message: "This entry has no text to send. Add text and try again.",
          type: "error",
        });
        return;
      }

      if (text.length > MAX_DICTIONARY_TEXT_LENGTH) {
        showAppAlert({
          title: "Cannot add to FlashLingo",
          message:
            "This entry is longer than 255 characters and cannot be sent to FlashLingo.",
          type: "error",
        });
        return;
      }

      const existingInFlight = flashLingoTransferCoordinator.joinInFlight(
        currentAccountId,
        translationId
      );
      if (existingInFlight) {
        const outcome = await existingInFlight;
        await processTransferOutcome(outcome, text);
        return;
      }

      let operation: PendingTransferOperation;
      try {
        operation = await flashLingoTransferCoordinator.prepareOperation(
          currentAccountId,
          translationId,
          text,
          generateFlashLingoRequestId
        );
      } catch {
        if (
          mountedRef.current &&
          accountIdRef.current === currentAccountId
        ) {
          showAppAlert({
            title: "Cannot add to FlashLingo",
            message:
              "Secure request generation is unavailable on this device. Please try again.",
            type: "error",
          });
        }
        return;
      }

      if (
        !mountedRef.current ||
        accountIdRef.current !== currentAccountId
      ) {
        return;
      }

      await runTransfer(operation, text);
    },
    [processTransferOutcome, runTransfer, showAppAlert, transferredIds]
  );

  return {
    transferredIds,
    transferringIds,
    syncTransferredStatus,
    transferEntry,
  };
}
