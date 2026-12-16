import { describe, expect, test, vi } from 'vitest'

// Things we need to mock
const mockLogger = { info: vi.fn(), error: vi.fn() }
vi.mock('../../../src/logging/logger.js', () => ({
  createLogger: () => mockLogger
}))

// Thing under test
const { createIndex } = await import('../../../src/data/create-index.js')

const buildCollection = () => ({
  collectionName: 'mock-collection',
  createIndex: vi.fn().mockResolvedValue('mock_index')
})

describe('createIndex', () => {
  test('should pass index options separately from MongoDB command options', async () => {
    const collection = buildCollection()
    const options = { name: 'mock_index', unique: true, partialFilterExpression: { locked: true } }

    await createIndex(collection, { sbi: 1 }, options)

    expect(collection.createIndex).toHaveBeenCalledWith({ sbi: 1 }, options, {})
  })

  test('should log the collection and index name when the index is ready', async () => {
    await createIndex(buildCollection(), { sbi: 1 }, { name: 'mock_index' })

    expect(mockLogger.info).toHaveBeenCalledWith(
      {
        event: {
          type: 'mongodb_index',
          action: 'create_index',
          outcome: 'success',
          reference: 'mock_index',
          reason: 'collection: mock-collection'
        }
      },
      'MongoDB index ready'
    )
  })

  test('should reject with a generic error that does not carry the driver error when creation fails', async () => {
    const collection = buildCollection()
    collection.createIndex.mockRejectedValue(new Error('E11000 duplicate key error dup key: { sbi: "800000001" }'))

    const err = await createIndex(collection, { sbi: 1 }, { name: 'mock_index' }).catch((error) => error)

    expect(err.message).toBe('Failed to create MongoDB index mock_index')
    expect(err.cause).toBeUndefined()
    expect(mockLogger.info).not.toHaveBeenCalled()
  })

  test('should log a failed index without the driver message', async () => {
    const collection = buildCollection()
    const driverError = Object.assign(
      new Error('E11000 duplicate key error dup key: { sbi: "800000001" }'),
      { name: 'MongoServerError', code: 11000 }
    )
    collection.createIndex.mockRejectedValue(driverError)

    await expect(createIndex(collection, { sbi: 1 }, { name: 'mock_index' })).rejects.toThrow()

    expect(mockLogger.error).toHaveBeenCalledWith(
      {
        event: {
          type: 'mongodb_index',
          action: 'create_index',
          outcome: 'failure',
          reference: 'mock_index',
          reason: 'collection: mock-collection'
        },
        error: { code: 11000, type: 'MongoServerError' }
      },
      'Failed to create MongoDB index'
    )
    expect(JSON.stringify(mockLogger.error.mock.calls)).not.toContain('800000001')
  })
})
