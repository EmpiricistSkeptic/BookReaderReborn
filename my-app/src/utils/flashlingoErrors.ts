import {
  ApiRequestError,
  FlashLingoDuplicateEntry,
} from "../services/apiService";

export function getFlashLingoErrorCode(error: unknown): string | undefined {
  return error instanceof ApiRequestError ? error.code : undefined;
}

export function isFlashLingoDuplicateError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 409 &&
    error.code === "duplicate_exists"
  );
}

export function isFlashLingoIdempotencyConflict(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    error.status === 409 &&
    error.code === "idempotency_conflict"
  );
}

export function getFlashLingoDuplicateEntries(
  error: unknown
): FlashLingoDuplicateEntry[] {
  if (!isFlashLingoDuplicateError(error) || !(error instanceof ApiRequestError)) {
    return [];
  }

  const payload = error.payload;

  if (
    !payload ||
    typeof payload !== "object" ||
    !("duplicates" in payload) ||
    !Array.isArray((payload as { duplicates?: unknown }).duplicates)
  ) {
    return [];
  }

  const rawEntries = (payload as { duplicates: unknown[] }).duplicates;
  const safeEntries: FlashLingoDuplicateEntry[] = [];

  for (const rawEntry of rawEntries) {
    if (!rawEntry || typeof rawEntry !== "object") {
      continue;
    }

    const entry: FlashLingoDuplicateEntry = {};
    const text = (rawEntry as { text?: unknown }).text;
    if (typeof text === "string") {
      entry.text = text;
    }

    const translations = (rawEntry as { translations?: unknown }).translations;
    if (
      Array.isArray(translations) &&
      translations.every((value) => typeof value === "string")
    ) {
      entry.translations = [...translations];
    }

    if (entry.text !== undefined || entry.translations !== undefined) {
      safeEntries.push(entry);
    }
  }

  return safeEntries;
}

export function getFlashLingoErrorMessage(
  error: unknown,
  fallback = "Could not complete the FlashLingo request. Please try again."
): string {
  if (!(error instanceof ApiRequestError)) {
    if (
      error instanceof Error &&
      (error.message.includes("Network error") ||
        error.message.includes("Request timed out"))
    ) {
      return "Could not reach the server. Check your connection and try again.";
    }

    return fallback;
  }

  switch (error.code) {
    case "flashlingo_not_connected":
      return "Connect FlashLingo in your Profile before adding entries.";
    case "google_account_not_connected":
      return "Connect your Google account in your BookLingo profile first.";
    case "flashlingo_account_not_linked":
      return "Connect the same Google account in FlashLingo settings, then try again.";
    case "flashlingo_account_inactive":
      return "Your FlashLingo account is inactive.";
    case "flashlingo_language_pair_not_found":
      return "Create the exact language pair in FlashLingo for these languages, then try again.";
    case "flashlingo_language_not_supported":
      return "One of this entry's languages is not supported by FlashLingo. Update the entry's languages or choose supported languages.";
    case "translation_language_not_configured":
      return "This entry has an invalid saved language configuration and cannot be sent to FlashLingo.";
    case "translation_text_invalid":
      return "This entry has no text to send. Add text and try again.";
    case "translation_too_long":
      return "This entry is longer than 255 characters and cannot be sent to FlashLingo.";
    case "translation_not_found":
      return "This dictionary entry no longer exists.";
    case "flashlingo_not_configured":
    case "integration_not_configured":
      return "FlashLingo integration is not configured. Please try again later.";
    case "flashlingo_unavailable":
      return "FlashLingo is temporarily unavailable. Please try again.";
    case "flashcard_generation_failed":
      return "FlashLingo could not generate this flashcard. Please try again.";
    case "duplicate_exists":
      return "A flashcard for this text already exists in this language pair.";
    case "idempotency_conflict":
      return "This request conflicts with an earlier operation. Try again.";
    case "book_not_found":
      return "Book not found or no longer available.";
    case "book_language_not_configured":
      return "This book's language is not supported by FlashLingo.";
    case "native_language_not_configured":
      return "Set your native language in your BookLingo profile first.";
    case "invalid_request":
      return "Invalid request. Check the entry and try again.";
    default:
      break;
  }

  if (error.status >= 500) {
    return "FlashLingo is temporarily unavailable. Please try again.";
  }

  return fallback;
}
