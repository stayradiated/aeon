import { assertOk } from '@stayradiated/error-boundary'
import { createFactory } from 'test-fixture-factory'

import type { ReplicacheClientViewId } from '#lib/ids.js'
import type { KyselyDb } from '#lib/server/db/types.js'
import type { CVR } from '#lib/server/replicache/cvr.js'
import type { ReplicacheClientView } from '#lib/server/types.js'

import { insertReplicacheClientView } from '#lib/server/db/replicache-client-view/insert-replicache-client-view.js'

import { EMPTY_CVR } from '#lib/server/replicache/cvr.js'

import { SCHEMA_VERSION } from '#lib/core/replicache/version.js'

import { genId } from '#lib/utils/gen-id.js'

const replicacheClientViewFactory = createFactory<ReplicacheClientView>(
  'ReplicacheClientView',
)
  .withContext<{ db: KyselyDb; now?: number }>()
  .withSchema((f) => ({
    db: f.type<KyselyDb>().from('db'),
    createdAt: f
      .type<number>()
      .maybeFrom('now', ({ now }) => now)
      .default(() => Date.now()),
    record: f.type<CVR>().default(() => structuredClone(EMPTY_CVR)),
    version: f.type<string>().default(SCHEMA_VERSION),
  }))
  .fixture(async ({ db, createdAt, record, version }, use) => {
    const id = genId<ReplicacheClientViewId>()
    const result = await insertReplicacheClientView({
      db,
      where: { replicacheClientViewId: id },
      set: { record, version },
      now: createdAt,
    })
    assertOk(result)

    await use({ id, createdAt, record, version })
  })

const useCreateReplicacheClientView = replicacheClientViewFactory.useCreateValue

export { useCreateReplicacheClientView }
