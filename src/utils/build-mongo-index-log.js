/**
 * Structured log context for MongoDB index creation, nested under the ECS `event` and `error`
 * namespaces so the OpenSearch ingestion pipeline keeps it.
 */

const MONGO_INDEX_EVENT = 'mongodb_index'
const CREATE_INDEX_ACTION = 'create_index'

/**
 * Builds the log context for an index that is in place, whether it was just created or
 * already existed.
 *
 * @param {string} collectionName - Collection the index belongs to
 * @param {string} indexName - Name of the index
 * @returns {object} ECS log context
 */
export const buildMongoIndexReadyLog = (collectionName, indexName) => {
  return {
    event: {
      type: MONGO_INDEX_EVENT,
      action: CREATE_INDEX_ACTION,
      outcome: 'success',
      reference: indexName,
      reason: `collection: ${collectionName}`
    }
  }
}

/**
 * Builds the log context for an index that could not be created.
 *
 * Only the driver error's type and code are logged. Its message is left out because a
 * duplicate key error raised while building a unique index quotes the duplicated value,
 * which can be an SBI or other identifier.
 *
 * @param {string} collectionName - Collection the index belongs to
 * @param {string} indexName - Name of the index
 * @param {Error & { code?: number | string }} err - The error thrown by the MongoDB driver
 * @returns {object} ECS log context
 */
export const buildMongoIndexFailedLog = (collectionName, indexName, err) => {
  return {
    event: {
      type: MONGO_INDEX_EVENT,
      action: CREATE_INDEX_ACTION,
      outcome: 'failure',
      reference: indexName,
      reason: `collection: ${collectionName}`
    },
    error: {
      code: err.code,
      type: err.name
    }
  }
}
