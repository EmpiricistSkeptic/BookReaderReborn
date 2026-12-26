import { uuid } from "expo";

/**
 * Generates the idempotency request_id for a FlashLingo word transfer.
 *
 * `expo` re-exports the Expo Modules Core UUID v4 generator, which is backed
 * by a native cryptographically secure random source:
 *   - Android: java.util.UUID.randomUUID() (SecureRandom)
 *   - iOS: UUID()
 *   - Web: crypto.randomUUID()
 *
 * If the native generator is unavailable the underlying call throws instead
 * of silently falling back to Math.random().
 */
export function generateFlashLingoRequestId(): string {
  return uuid.v4();
}
