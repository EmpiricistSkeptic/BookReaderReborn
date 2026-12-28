import test from "node:test";
import assert from "node:assert/strict";

import {
  FlashLingoTransferCoordinator,
  getPendingTransferStorageKey,
  normalizeFlashLingoAccountId,
} from "../src/utils/flashLingoTransferCoordinator.ts";

class MemoryStorage {
  constructor(initial = {}) {
    this.values = new Map(Object.entries(initial));
    this.readKeys = [];
    this.writes = [];
    this.removals = [];
  }

  async getItem(key) {
    this.readKeys.push(key);
    return this.values.has(key) ? this.values.get(key) : null;
  }

  async setItem(key, value) {
    this.writes.push([key, value]);
    this.values.set(key, value);
  }

  async removeItem(key) {
    this.removals.push(key);
    this.values.delete(key);
  }
}

function createCoordinator({
  storage = new MemoryStorage(),
  executeTransfer,
  requestIds = ["request-1"],
  logger = { warn() {} },
} = {}) {
  let index = 0;
  return {
    storage,
    coordinator: new FlashLingoTransferCoordinator({
      storage,
      executeTransfer,
      generateRequestId: () => {
        const value = requestIds[Math.min(index, requestIds.length - 1)];
        index += 1;
        return value;
      },
      logger,
    }),
  };
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

test("pending UUID is persisted before network request starts and cleared on success", async () => {
  const storage = new MemoryStorage();
  let storedBeforeRequest = null;
  const { coordinator } = createCoordinator({
    storage,
    executeTransfer: async () => {
      storedBeforeRequest = await storage.getItem(
        getPendingTransferStorageKey("7", 11)
      );
      return { status: "created" };
    },
  });

  const operation = await coordinator.prepareOperation("7", 11, "hello");
  assert.equal(operation.requestId, "request-1");

  const { promise } = coordinator.startTransfer(operation, "hook-a");
  const outcome = await promise;

  assert.equal(outcome.succeeded, true);
  assert.deepEqual(JSON.parse(storedBeforeRequest), {
    requestId: "request-1",
    allowDuplicate: false,
  });
  assert.equal(
    storage.values.has(getPendingTransferStorageKey("7", 11)),
    false
  );
  assert.equal(coordinator.getPending("7", 11), undefined);
});

test("remounted coordinator restores the same UUID from account-scoped storage", async () => {
  const storage = new MemoryStorage();
  const first = createCoordinator({
    storage,
    requestIds: ["request-from-first"],
    executeTransfer: async () => {
      throw new Error("Request timed out.");
    },
  });
  const firstOperation = await first.coordinator.prepareOperation(
    "42",
    5,
    "hello"
  );
  const firstOutcome = await first.coordinator.startTransfer(
    firstOperation,
    "hook-a"
  ).promise;
  assert.equal(firstOutcome.succeeded, false);

  const second = createCoordinator({
    storage,
    requestIds: ["request-should-not-generate"],
    executeTransfer: async () => ({ status: "created" }),
  });
  const restoredOperation = await second.coordinator.prepareOperation(
    "42",
    5,
    "hello"
  );
  assert.equal(restoredOperation.requestId, "request-from-first");
  assert.equal(
    second.storage.readKeys.includes(
      "booklingo.flashlingo_pending_transfer.5"
    ),
    false
  );
});

test("timeout and network errors preserve the pending UUID for retry", async () => {
  const storage = new MemoryStorage();
  const seenIds = [];
  let attempt = 0;
  const { coordinator } = createCoordinator({
    storage,
    executeTransfer: async (payload) => {
      seenIds.push(payload.request_id);
      attempt += 1;
      if (attempt === 1) {
        throw new Error("Request timed out.");
      }
      if (attempt === 2) {
        throw new Error("Network error. Please check your internet connection.");
      }
      return { status: "created" };
    },
  });

  const operation = await coordinator.prepareOperation("7", 11, "hello");
  const timeoutOutcome = await coordinator.startTransfer(
    operation,
    "hook-a"
  ).promise;
  assert.equal(timeoutOutcome.succeeded, false);
  assert.equal(
    coordinator.getPending("7", 11)?.requestId,
    "request-1"
  );
  assert.ok(storage.values.has(getPendingTransferStorageKey("7", 11)));

  const retryOne = await coordinator.prepareOperation("7", 11, "hello");
  const networkOutcome = await coordinator.startTransfer(
    retryOne,
    "hook-a"
  ).promise;
  assert.equal(networkOutcome.succeeded, false);
  assert.ok(storage.values.has(getPendingTransferStorageKey("7", 11)));

  const retryTwo = await coordinator.prepareOperation("7", 11, "hello");
  assert.equal(retryTwo.requestId, "request-1");
  const successOutcome = await coordinator.startTransfer(
    retryTwo,
    "hook-a"
  ).promise;
  assert.equal(successOutcome.succeeded, true);
  assert.deepEqual(seenIds, ["request-1", "request-1", "request-1"]);
});

test("duplicate confirmation reuses UUID and persists allow_duplicate=true", async () => {
  const storage = new MemoryStorage();
  const payloads = [];
  let attempt = 0;
  const { coordinator } = createCoordinator({
    storage,
    executeTransfer: async (payload) => {
      payloads.push(payload);
      attempt += 1;
      if (attempt === 1) {
        throw new Error("duplicate");
      }
      return { status: "created" };
    },
  });

  const operation = await coordinator.prepareOperation("7", 11, "hello");
  const duplicateOutcome = await coordinator.startTransfer(
    operation,
    "hook-a"
  ).promise;
  assert.equal(duplicateOutcome.succeeded, false);
  assert.equal(
    JSON.parse(storage.values.get(getPendingTransferStorageKey("7", 11)))
      .allowDuplicate,
    false
  );

  const next = await coordinator.confirmDuplicate(
    "7",
    11,
    operation.requestId
  );
  assert.equal(next?.requestId, "request-1");
  assert.equal(next?.allowDuplicate, true);
  assert.equal(
    JSON.parse(storage.values.get(getPendingTransferStorageKey("7", 11)))
      .allowDuplicate,
    true
  );

  const success = await coordinator.startTransfer(next, "hook-a").promise;
  assert.equal(success.succeeded, true);
  assert.deepEqual(payloads, [
    {
      translation_id: 11,
      request_id: "request-1",
      allow_duplicate: false,
    },
    {
      translation_id: 11,
      request_id: "request-1",
      allow_duplicate: true,
    },
  ]);
});

test("already_transferred is a success and removes the pending record", async () => {
  const storage = new MemoryStorage();
  const { coordinator } = createCoordinator({
    storage,
    executeTransfer: async () => ({ status: "already_transferred" }),
  });

  const operation = await coordinator.prepareOperation("7", 11, "hello");
  const outcome = await coordinator.startTransfer(operation, "hook-a").promise;

  assert.equal(outcome.succeeded, true);
  assert.equal(outcome.response?.status, "already_transferred");
  assert.equal(
    storage.values.has(getPendingTransferStorageKey("7", 11)),
    false
  );
  assert.equal(coordinator.getPending("7", 11), undefined);
});

test("two simultaneous users of the shared coordinator share one UUID and one request", async () => {
  const storage = new MemoryStorage();
  const gate = deferred();
  let executeCount = 0;
  const { coordinator } = createCoordinator({
    storage,
    executeTransfer: async () => {
      executeCount += 1;
      await gate.promise;
      return { status: "created" };
    },
  });

  const eventsA = [];
  const eventsB = [];
  coordinator.subscribe({
    hookId: "hook-a",
    accountId: "7",
    onTransferring: (id, active) => eventsA.push(["transferring", id, active]),
    onTransferred: (id) => eventsA.push(["transferred", id]),
  });
  coordinator.subscribe({
    hookId: "hook-b",
    accountId: "7",
    onTransferring: (id, active) => eventsB.push(["transferring", id, active]),
    onTransferred: (id) => eventsB.push(["transferred", id]),
  });

  const [operationA, operationB] = await Promise.all([
    coordinator.prepareOperation("7", 11, "hello"),
    coordinator.prepareOperation("7", 11, "hello"),
  ]);
  assert.equal(operationA.requestId, "request-1");
  assert.equal(operationB.requestId, "request-1");

  const first = coordinator.startTransfer(operationA, "hook-a");
  const second = coordinator.startTransfer(operationB, "hook-b");
  assert.equal(first.joined, false);
  assert.equal(second.joined, true);
  assert.strictEqual(first.promise, second.promise);

  gate.resolve();
  const [outcomeA, outcomeB] = await Promise.all([
    first.promise,
    second.promise,
  ]);
  assert.equal(executeCount, 1);
  assert.equal(outcomeA.alertHookId, "hook-a");
  assert.equal(outcomeB.alertHookId, "hook-a");
  assert.equal(outcomeA.succeeded, true);
  assert.deepEqual(eventsA, [
    ["transferring", 11, true],
    ["transferred", 11],
    ["transferring", 11, false],
  ]);
  assert.deepEqual(eventsB, [
    ["transferring", 11, true],
    ["transferred", 11],
    ["transferring", 11, false],
  ]);
});

test("different Translation IDs and different accounts remain independent", async () => {
  const storage = new MemoryStorage();
  const { coordinator } = createCoordinator({
    storage,
    requestIds: ["id-1", "id-2", "id-3", "id-4"],
    executeTransfer: async () => ({ status: "created" }),
  });

  const opA = await coordinator.prepareOperation("7", 11, "hello");
  const opB = await coordinator.prepareOperation("7", 12, "hello");
  const opC = await coordinator.prepareOperation("8", 11, "hello");

  assert.equal(opA.requestId, "id-1");
  assert.equal(opB.requestId, "id-2");
  assert.equal(opC.requestId, "id-3");

  assert.notEqual(
    getPendingTransferStorageKey("7", 11),
    getPendingTransferStorageKey("7", 12)
  );
  assert.notEqual(
    getPendingTransferStorageKey("7", 11),
    getPendingTransferStorageKey("8", 11)
  );

  await coordinator.clearPending("8", 11);
  assert.ok(storage.values.has(getPendingTransferStorageKey("7", 11)));
  assert.ok(storage.values.has(getPendingTransferStorageKey("7", 12)));
  assert.equal(
    storage.values.has(getPendingTransferStorageKey("8", 11)),
    false
  );
});

test("logout/login same account recovers UUID; another account cannot reuse it", async () => {
  const storage = new MemoryStorage();
  const first = createCoordinator({
    storage,
    requestIds: ["account-one-request", "account-two-request"],
    executeTransfer: async () => {
      throw new Error("Request timed out.");
    },
  });
  const operation = await first.coordinator.prepareOperation("1", 5, "hello");
  await first.coordinator.startTransfer(operation, "hook-a").promise;

  const afterFamilyLogin = createCoordinator({
    storage,
    requestIds: ["new-request"],
    executeTransfer: async () => ({ status: "created" }),
  });
  const restored = await afterFamilyLogin.coordinator.prepareOperation(
    "1",
    5,
    "hello"
  );
  assert.equal(restored.requestId, "account-one-request");

  const otherAccount = await afterFamilyLogin.coordinator.prepareOperation(
    "2",
    5,
    "hello"
  );
  assert.notEqual(otherAccount.requestId, restored.requestId);
  assert.notEqual(
    getPendingTransferStorageKey("1", 5),
    getPendingTransferStorageKey("2", 5)
  );
});

test("legacy unscoped storage keys are never read, reused, or deleted", async () => {
  const legacyKey = "booklingo.flashlingo_pending_transfer.11";
  const legacyValue = JSON.stringify({
    requestId: "legacy-request",
    allowDuplicate: false,
  });
  const storage = new MemoryStorage({ [legacyKey]: legacyValue });
  const { coordinator } = createCoordinator({
    storage,
    requestIds: ["scoped-request"],
    executeTransfer: async () => ({ status: "created" }),
  });

  const operation = await coordinator.prepareOperation("7", 11, "hello");
  assert.equal(operation.requestId, "scoped-request");
  assert.equal(storage.readKeys.includes(legacyKey), false);
  assert.equal(storage.removals.includes(legacyKey), false);
  assert.equal(storage.values.get(legacyKey), legacyValue);
});

test("account ID normalization rejects missing identities and accepts numeric/string IDs", () => {
  assert.equal(normalizeFlashLingoAccountId(7), "7");
  assert.equal(normalizeFlashLingoAccountId(" 7 "), "7");
  assert.equal(normalizeFlashLingoAccountId(null), null);
  assert.equal(normalizeFlashLingoAccountId(undefined), null);
  assert.equal(normalizeFlashLingoAccountId(""), null);
  assert.equal(normalizeFlashLingoAccountId(0), null);
  assert.equal(normalizeFlashLingoAccountId(-1), null);
});
