import test from 'node:test';
import assert from 'node:assert/strict';

import { ManualPositionChangeQueue } from '../src/utils/manualPositionQueue.ts';

test('failed manual submission keeps payload and retries with original event UUID', async () => {
  const attempts = [];
  let shouldFail = true;

  const queue = new ManualPositionChangeQueue(async (payload) => {
    attempts.push(payload);
    if (shouldFail) {
      shouldFail = false;
      throw new Error('Network error. Please check your internet connection.');
    }
  });

  const firstPayload = {
    event_id: '11111111-1111-4111-8111-111111111111',
    chapter_order: 1,
    last_read_page: 12,
  };

  await queue.enqueue(firstPayload);

  assert.equal(queue.hasFailed, true);
  assert.equal(queue.pendingCount, 1);
  assert.equal(attempts.length, 1);

  shouldFail = false;
  await queue.retry();

  assert.equal(queue.hasFailed, false);
  assert.equal(queue.pendingCount, 0);
  assert.equal(attempts.length, 2);
  assert.equal(attempts[0].event_id, firstPayload.event_id);
  assert.equal(attempts[1].event_id, firstPayload.event_id);
  assert.strictEqual(attempts[1], attempts[0]);
});

test('pending events stay ordered behind a failed head until retry', async () => {
  const submittedIds = [];
  let failFirst = true;

  const queue = new ManualPositionChangeQueue(async (payload) => {
    submittedIds.push(payload.event_id);
    if (payload.event_id === 'event-1' && failFirst) {
      failFirst = false;
      throw new Error('Request timed out.');
    }
  });

  const event1 = { event_id: 'event-1' };
  const event2 = { event_id: 'event-2' };

  await queue.enqueue(event1);
  assert.deepEqual(submittedIds, ['event-1']);
  assert.equal(queue.hasFailed, true);
  assert.equal(queue.pendingCount, 1);

  await queue.enqueue(event2);
  // event2 must not bypass the unconfirmed event1.
  assert.deepEqual(submittedIds, ['event-1']);
  assert.equal(queue.pendingCount, 2);

  await queue.retry();
  assert.deepEqual(submittedIds, ['event-1', 'event-1', 'event-2']);
  assert.equal(queue.pendingCount, 0);
  assert.equal(queue.hasFailed, false);
});

test('retry after ambiguous response reuses the same event_id', async () => {
  const seen = [];
  let failOnce = true;

  const queue = new ManualPositionChangeQueue(async (payload) => {
    seen.push(payload.event_id);
    if (failOnce) {
      failOnce = false;
      // Simulates server processed the request but response was lost.
      throw new Error('Network error. Please check your internet connection.');
    }
  });

  const payload = { event_id: 'event-ambiguous' };
  await queue.enqueue(payload);
  assert.equal(queue.hasFailed, true);

  await queue.retry();
  assert.deepEqual(seen, ['event-ambiguous', 'event-ambiguous']);
  assert.equal(queue.pendingCount, 0);
});

test('clear drops unconfirmed in-memory events', async () => {
  const queue = new ManualPositionChangeQueue(async () => {
    throw new Error('offline');
  });

  await queue.enqueue({ event_id: 'event-x' });
  assert.equal(queue.pendingCount, 1);
  queue.clear();
  assert.equal(queue.pendingCount, 0);
  assert.equal(queue.hasFailed, false);
});
