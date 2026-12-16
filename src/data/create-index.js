import { createLogger } from '../logging/logger.js'
import {
  buildMongoIndexFailedLog,
  buildMongoIndexReadyLog
} from '../utils/build-mongo-index-log.js'

const logger = createLogger()

/**
 * Creates an index on a collection. Safe to run on every startup: MongoDB does nothing when an
 * identical index already exists.
 *
 * A failure is thrown so the service doesn't start without the index. Some indexes enforce
 * rules, such as the one-locked-request-per-SBI Lock Record, that nothing else checks.
 *
 * @param {import('mongodb').Collection} collection - Collection to index
 * @param {import('mongodb').IndexSpecification} key - Indexed fields and their sort directions
 * @param {import('mongodb').IndexOptions & { name: string }} indexOptions - Index options, including its name
 * @returns {Promise<void>}
 * @throws {Error} If the index cannot be created. The error never carries the driver's message
 */
export const createIndex = async (collection, key, indexOptions) => {
  try {
    await collection.createIndex(key, indexOptions, {})
  } catch (err) {
    logger.error(
      buildMongoIndexFailedLog(collection.collectionName, indexOptions.name, err),
      'Failed to create MongoDB index'
    )
    throw new Error(`Failed to create MongoDB index ${indexOptions.name}`)
  }

  logger.info(
    buildMongoIndexReadyLog(collection.collectionName, indexOptions.name),
    'MongoDB index ready'
  )
}
