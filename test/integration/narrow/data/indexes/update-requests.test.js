import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest'

// Thing under test
import { createServer } from '../../../../../src/api/index.js'
import { config } from '../../../../../src/config/index.js'

// Test helpers
import { clearCollections, closeTestDb, connectTestDb, dropCollections } from '../../../../helpers/mongo.js'

const UPDATE_REQUESTS_COLLECTION = config.get('mongo.collections.updateRequests')
// The four update request indexes plus the _id index MongoDB always creates
const EXPECTED_INDEX_COUNT = 5

describe('update request indexes with a real MongoDB', () => {
  let server
  let testDb

  const listIndexes = () => testDb.collection(UPDATE_REQUESTS_COLLECTION).listIndexes().toArray()

  beforeAll(async () => {
    testDb = await connectTestDb()
  })

  beforeEach(async () => {
    await dropCollections(UPDATE_REQUESTS_COLLECTION)
    server = await createServer()
    await server.initialize()
  })

  afterEach(async () => {
    await server.stop()
    await clearCollections(UPDATE_REQUESTS_COLLECTION)
  })

  afterAll(async () => {
    await closeTestDb()
  })

  test('should create the update request indexes when the server starts', async () => {
    const indexes = await listIndexes()

    expect(indexes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'requestId_1', key: { requestId: 1 }, unique: true }),
        expect.objectContaining({
          name: 'sbi_1_locked',
          key: { sbi: 1 },
          unique: true,
          partialFilterExpression: { locked: true }
        }),
        expect.objectContaining({ name: 'status_1_nextAttemptAt_1', key: { status: 1, nextAttemptAt: 1 } }),
        expect.objectContaining({ name: 'expireAt_1', key: { expireAt: 1 }, expireAfterSeconds: 0 })
      ])
    )
    expect(indexes).toHaveLength(EXPECTED_INDEX_COUNT)
  })

  test('should keep the same update request indexes when the server restarts', async () => {
    const beforeRestart = await listIndexes()
    await server.stop()

    server = await createServer()
    await server.initialize()

    const afterRestart = await listIndexes()
    expect(afterRestart).toHaveLength(EXPECTED_INDEX_COUNT)
    expect(afterRestart).toEqual(expect.arrayContaining(beforeRestart))
  })
})
