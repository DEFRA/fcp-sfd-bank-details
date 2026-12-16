import { describe, expect, test, vi } from 'vitest'

// Things we need to mock
const mockCollection = { collectionName: 'updateRequests' }
const mockDb = { collection: vi.fn(() => mockCollection) }
vi.mock('../../../../src/data/db.js', () => ({
  getDb: () => mockDb
}))

const mockCreateIndex = vi.fn()
vi.mock('../../../../src/data/create-index.js', () => ({
  createIndex: mockCreateIndex
}))

// Thing under test
const { setupUpdateRequestIndexes } = await import('../../../../src/data/indexes/update-requests.js')

describe('setupUpdateRequestIndexes', () => {
  test('should index the configured update requests collection', async () => {
    await setupUpdateRequestIndexes()

    expect(mockDb.collection).toHaveBeenCalledWith('updateRequests')
  })

  test('should create a unique request ID index for idempotent replay', async () => {
    await setupUpdateRequestIndexes()

    expect(mockCreateIndex).toHaveBeenCalledWith(
      mockCollection,
      { requestId: 1 },
      { name: 'requestId_1', unique: true }
    )
  })

  test('should create a unique SBI index that only applies to locked requests', async () => {
    await setupUpdateRequestIndexes()

    expect(mockCreateIndex).toHaveBeenCalledWith(
      mockCollection,
      { sbi: 1 },
      { name: 'sbi_1_locked', unique: true, partialFilterExpression: { locked: true } }
    )
  })

  test('should create a status and next attempt index for the worker claim query', async () => {
    await setupUpdateRequestIndexes()

    expect(mockCreateIndex).toHaveBeenCalledWith(
      mockCollection,
      { status: 1, nextAttemptAt: 1 },
      { name: 'status_1_nextAttemptAt_1' }
    )
  })

  test('should create a TTL index that expires requests at their expiry timestamp', async () => {
    await setupUpdateRequestIndexes()

    expect(mockCreateIndex).toHaveBeenCalledWith(
      mockCollection,
      { expireAt: 1 },
      { name: 'expireAt_1', expireAfterSeconds: 0 }
    )
  })

  test('should stop and reject when an index cannot be created', async () => {
    mockCreateIndex.mockRejectedValueOnce(new Error('Failed to create MongoDB index requestId_1'))

    await expect(setupUpdateRequestIndexes()).rejects.toThrow('Failed to create MongoDB index requestId_1')
    expect(mockCreateIndex).toHaveBeenCalledTimes(1)
  })
})
