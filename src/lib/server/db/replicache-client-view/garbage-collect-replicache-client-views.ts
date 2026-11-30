import { errorBoundary } from '@stayradiated/error-boundary'
import type { DeleteResult } from 'kysely'

import type { KyselyDb } from '#lib/server/db/types.js'

const RETENTION_MS = 3 * 24 * 60 * 60 * 1000

type GarbageCollectReplicacheClientViewsOptions = {
  db: KyselyDb
  now?: number
}

const garbageCollectReplicacheClientViews = async (
  options: GarbageCollectReplicacheClientViewsOptions,
): Promise<DeleteResult | Error> => {
  const { db, now = Date.now() } = options

  return errorBoundary(() =>
    db
      .deleteFrom('replicacheClientView')
      .where('createdAt', '<', now - RETENTION_MS)
      .executeTakeFirstOrThrow(),
  )
}

export { garbageCollectReplicacheClientViews }
