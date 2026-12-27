import { useCallback, useEffect, useRef, useState } from "react";

import type { AppAlertOptions } from "../components/AppAlert";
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

const MAX_DICTIONARY_TEXT_LENGTH = 255;

export interface FlashLingoDictionaryTransferEntry {
  id: number;
  original_text: string;
}

interface PendingDictionaryTransfer {
  translationId: number;
  text: string;
  requestId: string;
  allowDuplicate: boolean;
}

interface UseFlashLingoTransferOptions {
  showAppAlert: (options: AppAlertOptions) => void;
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

  const pendingRequestsRef = useRef<Map<number, PendingDictionaryTransfer>>(
    new Map()
  );
  const inFlightRef = useRef<Set<number>>(new Set());
  const statusRequestVersionRef = useRef(0);
  const mountedRef = useRef(true);
  const performTransferRef = useRef<
    (operation: PendingDictionaryTransfer) => Promise<void>
  >(async () => {});

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const syncTransferredStatus = useCallback(
    async (translationIds: number[]) => {
      const ids = Array.from(
        new Set(
          translationIds.filter(
            (id) => Number.isInteger(id) && id > 0
          )
        )
      );
      const requestVersion = ++statusRequestVersionRef.current;

      if (ids.length === 0) {
        if (mountedRef.current) {
          setTransferredIds(new Set());
        }
        return;
      }

      try {
        const response = await getFlashLingoDictionaryStatus(ids);
        if (
          !mountedRef.current ||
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
        setTransferredIds(next);
      } catch (error) {
        if (requestVersion !== statusRequestVersionRef.current) {
          return;
        }
        // Keep entries available when status cannot be loaded. The backend
        // remains the source of truth and a later refresh can reconcile state.
        console.warn("Failed to load FlashLingo transfer status:", error);
      }
    },
    []
  );

  const performTransfer = useCallback(
    async (operation: PendingDictionaryTransfer) => {
      const { translationId, requestId, allowDuplicate, text } = operation;

      if (inFlightRef.current.has(translationId)) {
        return;
      }

      inFlightRef.current.add(translationId);
      if (mountedRef.current) {
        setTransferringIds((previous) => {
          const next = new Set(previous);
          next.add(translationId);
          return next;
        });
      }

      try {
        const response = await transferFlashLingoDictionaryEntry({
          translation_id: translationId,
          request_id: requestId,
          allow_duplicate: allowDuplicate,
        });

        pendingRequestsRef.current.delete(translationId);
        // Invalidate any older status snapshot that predates this success.
        statusRequestVersionRef.current += 1;

        if (mountedRef.current) {
          setTransferredIds((previous) => {
            const next = new Set(previous);
            next.add(translationId);
            return next;
          });

          const alreadyTransferred =
            response?.status === "already_transferred";
          showAppAlert({
            title: "Added to FlashLingo",
            message: alreadyTransferred
              ? `"${truncateEntryText(text)}" is already in FlashLingo.`
              : `"${truncateEntryText(text)}" was added to FlashLingo.`,
            type: "success",
          });
        }
      } catch (error) {
        if (isFlashLingoDuplicateError(error)) {
          const duplicates = getFlashLingoDuplicateEntries(error);
          const existingTranslations = (
            duplicates[0]?.translations ?? []
          ).join(", ");
          const message =
            existingTranslations.length > 0
              ? `A flashcard for "${truncateEntryText(text)}" already exists in FlashLingo (${existingTranslations}). Add it anyway?`
              : `A flashcard for "${truncateEntryText(text)}" already exists in FlashLingo for this language pair. Add it anyway?`;

          if (mountedRef.current) {
            showAppAlert({
              title: "Entry already in FlashLingo",
              message,
              type: "warning",
              buttons: [
                {
                  text: "Cancel",
                  style: "cancel",
                  onPress: () => {
                    const current = pendingRequestsRef.current.get(
                      translationId
                    );
                    if (current?.requestId === requestId) {
                      pendingRequestsRef.current.delete(translationId);
                    }
                  },
                },
                {
                  text: "Add anyway",
                  style: "default",
                  onPress: () => {
                    const current = pendingRequestsRef.current.get(
                      translationId
                    );
                    if (!current || current.requestId !== requestId) {
                      return;
                    }
                    const next: PendingDictionaryTransfer = {
                      ...current,
                      allowDuplicate: true,
                    };
                    pendingRequestsRef.current.set(translationId, next);
                    void performTransferRef.current(next);
                  },
                },
              ],
            });
          }
        } else if (isFlashLingoIdempotencyConflict(error)) {
          const current = pendingRequestsRef.current.get(translationId);
          if (current?.requestId === requestId) {
            pendingRequestsRef.current.delete(translationId);
          }
          if (mountedRef.current) {
            showAppAlert({
              title: "Could not add to FlashLingo",
              message: getFlashLingoErrorMessage(
                error,
                "This request conflicts with an earlier operation. Try adding the entry again."
              ),
              type: "error",
            });
          }
        } else {
          // Preserve the request ID while this screen is mounted so retrying
          // the operation safely reuses FlashLingo's idempotency key.
          if (mountedRef.current) {
            showAppAlert({
              title: "Could not add to FlashLingo",
              message: getFlashLingoErrorMessage(
                error,
                "Could not add this entry to FlashLingo. Please try again."
              ),
              type: "error",
            });
          }
        }
      } finally {
        inFlightRef.current.delete(translationId);
        if (mountedRef.current) {
          setTransferringIds((previous) => {
            const next = new Set(previous);
            next.delete(translationId);
            return next;
          });
        }
      }
    },
    [showAppAlert]
  );

  useEffect(() => {
    performTransferRef.current = performTransfer;
  }, [performTransfer]);

  const transferEntry = useCallback(
    (entry: FlashLingoDictionaryTransferEntry) => {
      const translationId = entry.id;
      if (!Number.isInteger(translationId) || translationId <= 0) {
        return;
      }
      if (
        transferredIds.has(translationId) ||
        inFlightRef.current.has(translationId)
      ) {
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

      let operation = pendingRequestsRef.current.get(translationId);
      if (operation && operation.text !== text) {
        pendingRequestsRef.current.delete(translationId);
        operation = undefined;
      }

      if (!operation) {
        let requestId: string;
        try {
          requestId = generateFlashLingoRequestId();
        } catch {
          showAppAlert({
            title: "Cannot add to FlashLingo",
            message:
              "Secure request generation is unavailable on this device. Please try again.",
            type: "error",
          });
          return;
        }
        operation = {
          translationId,
          text,
          requestId,
          allowDuplicate: false,
        };
        pendingRequestsRef.current.set(translationId, operation);
      }

      void performTransfer(operation);
    },
    [performTransfer, showAppAlert, transferredIds]
  );

  return {
    transferredIds,
    transferringIds,
    syncTransferredStatus,
    transferEntry,
  };
}
