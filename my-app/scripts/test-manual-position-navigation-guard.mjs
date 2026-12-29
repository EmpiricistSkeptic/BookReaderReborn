import test from 'node:test';
import assert from 'node:assert/strict';

import { ManualPositionChangeQueue } from '../src/utils/manualPositionQueue.ts';
import {
  ManualPositionLeaveGuard,
  MANUAL_POSITION_LEAVE_GRACE_MS,
} from '../src/utils/manualPositionLeaveGuard.ts';

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntil(predicate, timeoutMs = 200) {
  const startedAt = Date.now();
  while (!predicate()) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error('Timed out waiting for test condition');
    }
    await delay(2);
  }
}

function makeEvent(action, guard) {
  let prevented = false;
  const event = {
    preventDefault() {
      prevented = true;
    },
    data: { action },
  };

  return {
    event,
    wasPrevented: () => prevented,
    dispatch: () => guard.handleBeforeRemove(event),
  };
}

function createHarness({ submit, timeoutMs = 100 }) {
  const rawQueue = new ManualPositionChangeQueue(submit);
  let waitCalls = 0;

  const queue = {
    get pendingCount() {
      return rawQueue.pendingCount;
    },
    get hasFailed() {
      return rawQueue.hasFailed;
    },
    waitForIdle() {
      waitCalls += 1;
      return rawQueue.waitForIdle();
    },
    clear() {
      rawQueue.clear();
    },
  };

  const state = {
    active: true,
    alerts: [],
    dispatches: [],
    retries: 0,
    cleanups: 0,
    onDispatch: null,
  };

  const guard = new ManualPositionLeaveGuard({
    getQueue: () => queue,
    isActive: () => state.active,
    timeoutMs,
    dispatchAction: (action) => {
      state.dispatches.push(action);
      state.onDispatch?.(action);
    },
    showSavingWarning: (pendingCount, handlers) => {
      state.alerts.push({ kind: 'saving', pendingCount, ...handlers });
    },
    showFailedWarning: (pendingCount, handlers) => {
      state.alerts.push({ kind: 'failed', pendingCount, ...handlers });
    },
    onLeaveAnyway: () => {
      state.cleanups += 1;
      rawQueue.clear();
    },
    onRetry: () => {
      state.retries += 1;
    },
  });

  return {
    rawQueue,
    guard,
    state,
    getWaitCalls: () => waitCalls,
  };
}

test('uses the 1500 ms grace-period constant', () => {
  assert.equal(MANUAL_POSITION_LEAVE_GRACE_MS, 1500);
});

test('no pending events allows navigation immediately without an alert', () => {
  const harness = createHarness({
    submit: async () => {},
  });
  const action = { type: 'GO_BACK', source: 'header' };
  const nav = makeEvent(action, harness.guard);

  nav.dispatch();

  assert.equal(nav.wasPrevented(), false);
  assert.equal(harness.state.alerts.length, 0);
  assert.deepEqual(harness.state.dispatches, []);
  assert.equal(harness.getWaitCalls(), 0);
});

test('one pending event drains within grace and dispatches the original action once', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 150,
    submit: async () => {
      await gate.promise;
    },
  });
  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const action = { type: 'GO_BACK', source: 'gesture' };
  const nav = makeEvent(action, harness.guard);

  nav.dispatch();

  assert.equal(nav.wasPrevented(), true);
  assert.equal(harness.getWaitCalls(), 1);
  assert.equal(harness.state.alerts.length, 0);

  gate.resolve();
  await enqueuePromise;
  await delay(0);

  assert.equal(harness.state.alerts.length, 0);
  assert.equal(harness.state.dispatches.length, 1);
  assert.strictEqual(harness.state.dispatches[0], action);
  assert.equal(harness.rawQueue.pendingCount, 0);
});

test('multiple pending events drain in order within grace without an alert', async () => {
  const firstGate = deferred();
  const secondGate = deferred();
  const submitted = [];
  const harness = createHarness({
    timeoutMs: 300,
    submit: async (payload) => {
      submitted.push(payload.event_id);
      await (payload.event_id === 'event-1'
        ? firstGate.promise
        : secondGate.promise);
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  harness.rawQueue.enqueue({ event_id: 'event-2' });
  const action = { type: 'GO_BACK', source: 'button' };
  const nav = makeEvent(action, harness.guard);

  nav.dispatch();
  assert.equal(nav.wasPrevented(), true);

  firstGate.resolve();
  await waitUntil(() => submitted.length === 2);
  secondGate.resolve();
  await enqueuePromise;
  await delay(0);

  assert.deepEqual(submitted, ['event-1', 'event-2']);
  assert.equal(harness.state.alerts.length, 0);
  assert.equal(harness.state.dispatches.length, 1);
  assert.strictEqual(harness.state.dispatches[0], action);
  assert.equal(harness.rawQueue.pendingCount, 0);
});

test('queue still pending after the grace period shows the existing saving warning', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 20,
    submit: async () => {
      await gate.promise;
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const action = { type: 'GO_BACK' };
  const nav = makeEvent(action, harness.guard);

  nav.dispatch();
  await delay(40);

  assert.equal(nav.wasPrevented(), true);
  assert.equal(harness.state.alerts.length, 1);
  assert.equal(harness.state.alerts[0].kind, 'saving');
  assert.equal(harness.state.alerts[0].pendingCount, 1);
  assert.equal(harness.state.dispatches.length, 0);
  assert.equal(harness.rawQueue.pendingCount, 1);

  gate.resolve();
  await enqueuePromise;
});

test('queue failure during the grace wait stops waiting and shows the failed warning', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 300,
    submit: async () => {
      await gate.promise;
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const action = { type: 'GO_BACK' };
  const nav = makeEvent(action, harness.guard);

  nav.dispatch();
  assert.equal(nav.wasPrevented(), true);

  gate.reject(new Error('Network error. Please check your internet connection.'));
  await enqueuePromise;
  await delay(0);

  assert.equal(harness.rawQueue.hasFailed, true);
  assert.equal(harness.state.alerts.length, 1);
  assert.equal(harness.state.alerts[0].kind, 'failed');
  assert.equal(harness.state.alerts[0].pendingCount, 1);
  assert.equal(harness.state.dispatches.length, 0);

  harness.state.alerts[0].retry?.();
  assert.equal(harness.state.retries, 1);
});

test('already failed queue shows the failed warning immediately without waiting', async () => {
  const harness = createHarness({
    timeoutMs: 1000,
    submit: async () => {
      throw new Error('Request timed out.');
    },
  });

  await harness.rawQueue.enqueue({ event_id: 'event-1' });
  assert.equal(harness.rawQueue.hasFailed, true);

  const action = { type: 'GO_BACK' };
  const nav = makeEvent(action, harness.guard);
  nav.dispatch();

  assert.equal(nav.wasPrevented(), true);
  assert.equal(harness.getWaitCalls(), 0);
  assert.equal(harness.state.alerts.length, 1);
  assert.equal(harness.state.alerts[0].kind, 'failed');
  assert.equal(harness.state.alerts[0].pendingCount, 1);
  assert.equal(harness.state.dispatches.length, 0);
});

test('repeated back presses do not start duplicate waits or duplicate navigation', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 200,
    submit: async () => {
      await gate.promise;
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const action = { type: 'GO_BACK' };
  const first = makeEvent(action, harness.guard);
  const second = makeEvent({ type: 'GO_BACK' }, harness.guard);
  const third = makeEvent({ type: 'GO_BACK' }, harness.guard);

  first.dispatch();
  second.dispatch();
  third.dispatch();

  assert.equal(first.wasPrevented(), true);
  assert.equal(second.wasPrevented(), true);
  assert.equal(third.wasPrevented(), true);
  assert.equal(harness.getWaitCalls(), 1);
  assert.equal(harness.state.alerts.length, 0);

  gate.resolve();
  await enqueuePromise;
  await delay(0);

  assert.equal(harness.state.dispatches.length, 1);
  assert.strictEqual(harness.state.dispatches[0], action);
  assert.equal(harness.state.alerts.length, 0);
});

test('cancelling the warning preserves the queue and saving continues', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 20,
    submit: async () => {
      await gate.promise;
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const nav = makeEvent({ type: 'GO_BACK' }, harness.guard);
  nav.dispatch();
  await delay(40);

  assert.equal(harness.state.alerts.length, 1);
  assert.equal(harness.state.alerts[0].kind, 'saving');
  // Staying on the warning performs no cleanup/clear.
  assert.equal(harness.state.cleanups, 0);
  assert.equal(harness.rawQueue.pendingCount, 1);

  gate.resolve();
  await enqueuePromise;
  await delay(0);

  assert.equal(harness.rawQueue.pendingCount, 0);
  assert.equal(harness.rawQueue.hasFailed, false);

  const retryNavigation = makeEvent(
    { type: 'GO_BACK' },
    harness.guard
  );
  retryNavigation.dispatch();
  assert.equal(retryNavigation.wasPrevented(), false);
  assert.equal(harness.state.alerts.length, 1);
});

test('leave anyway clears the queue and dispatches the preserved action once', async () => {
  const savingGate = deferred();
  const savingHarness = createHarness({
    timeoutMs: 20,
    submit: async () => {
      await savingGate.promise;
    },
  });
  const savingAction = { type: 'GO_BACK', source: 'saving-timeout' };
  const savingEnqueue = savingHarness.rawQueue.enqueue({
    event_id: 'event-saving',
  });
  const savingNav = makeEvent(savingAction, savingHarness.guard);
  savingNav.dispatch();
  await delay(40);

  assert.equal(savingHarness.state.alerts[0].kind, 'saving');
  savingHarness.state.alerts[0].leaveAnyway();

  assert.equal(savingHarness.state.cleanups, 1);
  assert.equal(savingHarness.rawQueue.pendingCount, 0);
  assert.equal(savingHarness.state.dispatches.length, 1);
  assert.strictEqual(savingHarness.state.dispatches[0], savingAction);

  savingGate.resolve();
  await savingEnqueue;

  const failedHarness = createHarness({
    timeoutMs: 100,
    submit: async () => {
      throw new Error('offline');
    },
  });
  await failedHarness.rawQueue.enqueue({ event_id: 'event-failed' });
  const failedAction = { type: 'GO_BACK', source: 'failed-alert' };
  const failedNav = makeEvent(failedAction, failedHarness.guard);
  failedNav.dispatch();

  assert.equal(failedHarness.state.alerts[0].kind, 'failed');
  failedHarness.state.alerts[0].leaveAnyway();

  assert.equal(failedHarness.state.cleanups, 1);
  assert.equal(failedHarness.rawQueue.pendingCount, 0);
  assert.equal(failedHarness.rawQueue.hasFailed, false);
  assert.deepEqual(failedHarness.state.dispatches, [failedAction]);
});

test('late promise resolution after timeout does not navigate or alert twice', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 20,
    submit: async () => {
      await gate.promise;
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const action = { type: 'GO_BACK' };
  const nav = makeEvent(action, harness.guard);
  nav.dispatch();
  await delay(40);

  assert.equal(harness.state.alerts.length, 1);
  assert.equal(harness.state.dispatches.length, 0);

  gate.resolve();
  await enqueuePromise;
  await delay(20);

  assert.equal(harness.state.alerts.length, 1);
  assert.equal(harness.state.dispatches.length, 0);
  assert.equal(harness.rawQueue.pendingCount, 0);
});

test('re-dispatched action is allowed through without starting another wait', async () => {
  const harness = createHarness({
    submit: async () => {},
  });
  const action = { type: 'GO_BACK', source: 'header' };
  const reDispatchEvent = makeEvent(action, harness.guard);

  harness.state.onDispatch = () => {
    reDispatchEvent.dispatch();
  };

  const original = makeEvent(action, harness.guard);
  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  original.dispatch();
  await enqueuePromise;
  await delay(0);

  assert.equal(harness.state.dispatches.length, 1);
  assert.strictEqual(harness.state.dispatches[0], action);
  assert.equal(reDispatchEvent.wasPrevented(), false);
  assert.equal(harness.getWaitCalls(), 1);
});

test('disposed guard ignores late resolutions and does not navigate', async () => {
  const gate = deferred();
  const harness = createHarness({
    timeoutMs: 20,
    submit: async () => {
      await gate.promise;
    },
  });

  const enqueuePromise = harness.rawQueue.enqueue({ event_id: 'event-1' });
  const nav = makeEvent({ type: 'GO_BACK' }, harness.guard);
  nav.dispatch();

  harness.guard.dispose();
  await delay(40);
  gate.resolve();
  await enqueuePromise;
  await delay(10);

  assert.equal(harness.state.alerts.length, 0);
  assert.equal(harness.state.dispatches.length, 0);
});
