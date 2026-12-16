import { MongoClient } from 'mongodb'

import { config } from '../../src/config/index.js'

// Must match MONGO_DATABASE in vitest.config.js
const TEST_DATABASE = 'fcp-sfd-bank-details-test'
const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', 'mongodb'])

const testMongo = {
  client: undefined,
  db: undefined
}

const getHosts = (uri) => {
  const hostList = uri
    .replace(/^mongodb(\+srv)?:\/\//, '')
    .replace(/^[^@/]*@/, '')
    .split(/[/?]/)[0]

  return hostList.split(',').map((host) => host.split(':')[0])
}

// Refuses anything but the dedicated test database on a local container, so a
// misconfigured run can never clear the service's own or a deployed database.
const assertTestDatabase = () => {
  const database = config.get('mongo.database')
  const hosts = getHosts(config.get('mongo.uri'))

  if (database !== TEST_DATABASE) {
    throw new Error(`Tests must use the ${TEST_DATABASE} database, not ${database}`)
  }

  if (!hosts.every((host) => LOCAL_HOSTS.has(host))) {
    throw new Error('Tests must use a local MongoDB container')
  }
}

/**
 * Opens a test-only connection to the dedicated test database. It's separate from the
 * service's own connection, so tests can set up and check data whether or not the server
 * is running.
 *
 * @returns {Promise<import('mongodb').Db>} The test database
 */
export const connectTestDb = async () => {
  assertTestDatabase()

  if (!testMongo.client) {
    testMongo.client = await MongoClient.connect(config.get('mongo.uri'))
    testMongo.db = testMongo.client.db(TEST_DATABASE)
  }

  return testMongo.db
}

/**
 * Deletes every document in the named collections of the test database. Name only the
 * collections the test file writes to.
 *
 * @param {...string} collectionNames - Collections to clear
 * @returns {Promise<void>}
 */
export const clearCollections = async (...collectionNames) => {
  if (collectionNames.length === 0) {
    throw new Error('Name the collections to clear')
  }

  const db = await connectTestDb()

  await Promise.all(
    collectionNames.map((name) => db.collection(name).deleteMany({}))
  )
}

/**
 * Drops the named collections of the test database, including their indexes. Use it when a
 * test needs to see what the service creates from scratch. Name only collections the test
 * file owns.
 *
 * @param {...string} collectionNames - Collections to drop
 * @returns {Promise<void>}
 */
export const dropCollections = async (...collectionNames) => {
  if (collectionNames.length === 0) {
    throw new Error('Name the collections to drop')
  }

  const db = await connectTestDb()

  await Promise.all(
    collectionNames.map((name) => db.collection(name).drop())
  )
}

/**
 * Closes the test-only connection. Call it in `afterAll`.
 *
 * @returns {Promise<void>}
 */
export const closeTestDb = async () => {
  const { client } = testMongo

  testMongo.client = undefined
  testMongo.db = undefined

  await client?.close()
}
