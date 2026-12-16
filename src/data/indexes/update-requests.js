import { config } from '../../config/index.js'
import { createIndex } from '../create-index.js'
import { getDb } from '../db.js'

/**
 * Creates the update request indexes. Run at startup, after connecting.
 *
 * @returns {Promise<void>}
 * @throws {Error} If any index cannot be created
 */
export const setupUpdateRequestIndexes = async () => {
  const collection = getDb().collection(config.get('mongo.collections.updateRequests'))

  // A resubmitted requestId is a replay of the original request, not a new one
  await createIndex(collection, { requestId: 1 }, { name: 'requestId_1', unique: true })

  // The Lock Record: the database allows only one locked request per SBI
  await createIndex(collection, { sbi: 1 }, {
    name: 'sbi_1_locked',
    unique: true,
    partialFilterExpression: { locked: true }
  })

  await createIndex(collection, { status: 1, nextAttemptAt: 1 }, { name: 'status_1_nextAttemptAt_1' })

  // Deletes a request once its expireAt has passed. Requests without expireAt never expire
  await createIndex(collection, { expireAt: 1 }, { name: 'expireAt_1', expireAfterSeconds: 0 })
}
