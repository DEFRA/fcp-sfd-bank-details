import { MongoClient } from 'mongodb'

import { config } from '../config/index.js'
import { createLogger } from '../logging/logger.js'
import {
  buildMongoCloseFailedLog,
  buildMongoConnectedLog,
  buildMongoConnectionFailedLog
} from '../utils/build-mongo-log.js'

const logger = createLogger()

// Set by connectDb() and cleared by closeDb(). Nothing connects when this module is imported.
const mongo = {
  client: undefined,
  db: undefined
}

/**
 * Returns the connected database.
 *
 * @returns {import('mongodb').Db} The database selected by `mongo.database`
 * @throws {Error} If connectDb() has not been called, or the connection has been closed
 */
export const getDb = () => {
  if (!mongo.db) {
    throw new Error('MongoDB is not connected')
  }

  return mongo.db
}

/**
 * Opens the MongoDB connection and selects the configured database.
 *
 * Connects once per process: a later call returns the open connection instead of replacing
 * a client that other modules already use. Read preference and write concern are left at
 * the driver defaults (`primary` and `majority`), so a write is only acknowledged once it is
 * safely stored and an immediate read sees it.
 *
 * @param {import('node:tls').SecureContext} [secureContext] - TLS context holding the CDP CA
 * certificates, from the secure context plugin
 * @returns {Promise<import('mongodb').Db>} The connected database
 * @throws {Error} If the connection cannot be opened. The error message never contains the
 * connection string or the driver's message
 */
export const connectDb = async (secureContext) => {
  if (mongo.db) {
    return mongo.db
  }

  const database = config.get('mongo.database')

  try {
    mongo.client = await MongoClient.connect(config.get('mongo.uri'), {
      ...(secureContext && { secureContext })
    })
  } catch (err) {
    logger.error(buildMongoConnectionFailedLog(err), 'Failed to connect to MongoDB')
    // A new error, without the driver error as its cause, so nothing that prints it can
    // expose connection details.
    throw new Error('Failed to connect to MongoDB')
  }

  mongo.db = mongo.client.db(database)
  logger.info(buildMongoConnectedLog(database), 'Connected to MongoDB')

  return mongo.db
}

/**
 * Closes the MongoDB connection. Safe to call when no connection is open, and more than once.
 *
 * A failure to close is logged rather than thrown, because this runs during shutdown and the
 * connection is being discarded anyway.
 *
 * @returns {Promise<void>}
 */
export const closeDb = async () => {
  const { client } = mongo

  mongo.client = undefined
  mongo.db = undefined

  if (!client) {
    return
  }

  try {
    await client.close()
  } catch (err) {
    logger.warn(buildMongoCloseFailedLog(err), 'Failed to close the MongoDB connection')
  }
}
