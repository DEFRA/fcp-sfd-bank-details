import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest'

// Thing under test
import { createServer } from '../../../../src/api/index.js'
import { getDb } from '../../../../src/data/db.js'

// Test helpers
import { clearCollections, closeTestDb, connectTestDb } from '../../../helpers/mongo.js'

const TEST_COLLECTION = 'connection-check'

describe('mongoDb plugin with a real MongoDB', () => {
  let server
  let testDb

  beforeAll(async () => {
    testDb = await connectTestDb()
  })

  beforeEach(async () => {
    server = await createServer()
    await server.initialize()
  })

  afterEach(async () => {
    await server.stop()
    await clearCollections(TEST_COLLECTION)
  })

  afterAll(async () => {
    await closeTestDb()
  })

  test('should connect to the dedicated test database when the server is created', async () => {
    const db = getDb()

    expect(db.databaseName).toBe('fcp-sfd-bank-details-test')
    expect(await db.command({ ping: 1 })).toEqual(expect.objectContaining({ ok: 1 }))
  })

  test('should store writes that are immediately readable', async () => {
    await getDb().collection(TEST_COLLECTION).insertOne({ check: 'mock-value' })

    const stored = await testDb.collection(TEST_COLLECTION).findOne({}, { projection: { _id: 0 } })

    expect(stored).toEqual({ check: 'mock-value' })
  })

  test('should close the connection when the server stops', async () => {
    const db = getDb()

    await server.stop()

    expect(() => getDb()).toThrow('MongoDB is not connected')
    await expect(db.command({ ping: 1 })).rejects.toThrow()
  })
})
