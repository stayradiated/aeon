import { assertOk } from '@stayradiated/error-boundary'
import { test as anyTest } from 'vitest'

import { useDb } from '#lib/test/use-db.js'
import { useNow } from '#lib/test/use-now.js'
import { useCreateReplicacheClientView } from '#lib/test/use-replicache-client-view.js'

import { garbageCollectReplicacheClientViews } from './garbage-collect-replicache-client-views.js'
import { getReplicacheClientView } from './get-replicache-client-view.js'

const test = anyTest.extend({
  db: useDb(),
  // Use the Unix epoch so the collector only sees the backdated test rows as old.
  now: useNow({ now: 0 }),
  createReplicacheClientView: useCreateReplicacheClientView(),
})

test('deletes all views older than 3 days in one run', async ({
  db,
  createReplicacheClientView,
  expect,
  now,
}) => {
  const cutoff = now - 3 * 24 * 60 * 60 * 1000
  const [older, expired, atCutoff, recent] = await Promise.all([
    createReplicacheClientView({ createdAt: cutoff - 2 }),
    createReplicacheClientView({ createdAt: cutoff - 1 }),
    createReplicacheClientView({ createdAt: cutoff }),
    createReplicacheClientView(),
  ])
  expect(recent.createdAt).toBe(now)

  const result = await garbageCollectReplicacheClientViews({ db, now })
  assertOk(result)
  expect(result.numDeletedRows).toBe(2n)

  const actual = await Promise.all(
    [older, expired, atCutoff, recent].map(({ id, version }) =>
      getReplicacheClientView({
        db,
        where: { replicacheClientViewId: id, version },
      }),
    ),
  )
  expect(actual).toEqual([undefined, undefined, atCutoff, recent])
})
