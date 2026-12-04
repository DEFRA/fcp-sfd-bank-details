import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

const FAKE_URI = 'mongodb://fake-user:fake-password@mongo.example.com:27017/' // pragma: allowlist secret

vi.stubEnv('MONGO_URI', FAKE_URI)
vi.stubEnv('MONGO_DATABASE', 'mock-database')

// Things we need to mock
const mockConnect = vi.fn()
vi.mock('mongodb', () => ({
  MongoClient: { connect: mockConnect }
}))

const mockLogger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() }
vi.mock('../../../src/logging/logger.js', () => ({
  createLogger: () => mockLogger
}))

// Thing under test
const { closeDb, connectDb, getDb } = await import('../../../src/data/db.js')

const buildClient = () => {
  const db = { databaseName: 'mock-database' }

  return {
    db: vi.fn().mockReturnValue(db),
    close: vi.fn().mockResolvedValue(),
    mockDb: db
  }
}

describe('MongoDB connection', () => {
  let client

  beforeEach(() => {
    client = buildClient()
    mockConnect.mockResolvedValue(client)
  })

  afterEach(async () => {
    await closeDb()
  })

  describe('connectDb', () => {
    test('should connect to the configured URI with the secure context and select the configured database', async () => {
      const secureContext = { context: 'mock-secure-context' }

      const db = await connectDb(secureContext)

      expect(mockConnect).toHaveBeenCalledWith(FAKE_URI, { secureContext })
      expect(client.db).toHaveBeenCalledWith('mock-database')
      expect(db).toBe(client.mockDb)
    })

    test('should leave read preference and write concern at the driver defaults', async () => {
      await connectDb({})

      const [, options] = mockConnect.mock.calls[0]

      expect(options).not.toHaveProperty('readPreference')
      expect(options).not.toHaveProperty('writeConcern')
      expect(options).not.toHaveProperty('w')
    })

    test('should connect without a secure context when none is supplied', async () => {
      await connectDb()

      expect(mockConnect).toHaveBeenCalledWith(FAKE_URI, {})
    })

    test('should log the connection with the database name only', async () => {
      await connectDb()

      expect(mockLogger.info).toHaveBeenCalledWith(
        {
          event: {
            type: 'mongodb_connection',
            action: 'connect',
            outcome: 'success',
            reason: 'database: mock-database'
          }
        },
        'Connected to MongoDB'
      )
    })

    test('should keep the open connection when called again', async () => {
      const first = await connectDb()
      const second = await connectDb({})

      expect(second).toBe(first)
      expect(mockConnect).toHaveBeenCalledTimes(1)
    })

    test('should reject with a generic error that does not carry the driver error when the connection fails', async () => {
      mockConnect.mockRejectedValue(new Error(`could not connect to ${FAKE_URI}`))

      const err = await connectDb().catch((error) => error)

      expect(err.message).toBe('Failed to connect to MongoDB')
      expect(err.cause).toBeUndefined()
      expect(err.stack).not.toContain('fake-password')
    })

    test('should log a failed connection without the credentials', async () => {
      const driverError = new Error(`could not connect to ${FAKE_URI}`)
      driverError.name = 'MongoServerSelectionError'
      mockConnect.mockRejectedValue(driverError)

      await expect(connectDb()).rejects.toThrow()

      const logged = JSON.stringify(mockLogger.error.mock.calls)

      expect(mockLogger.error).toHaveBeenCalledWith(
        expect.objectContaining({
          event: { type: 'mongodb_connection', action: 'connect', outcome: 'failure' },
          error: expect.objectContaining({ type: 'MongoServerSelectionError' })
        }),
        'Failed to connect to MongoDB'
      )
      expect(logged).not.toContain('fake-password')
      expect(logged).not.toContain('fake-user')
    })

    test('should leave the service disconnected when the connection fails', async () => {
      mockConnect.mockRejectedValue(new Error('connection refused'))

      await expect(connectDb()).rejects.toThrow()

      expect(() => getDb()).toThrow('MongoDB is not connected')
    })
  })

  describe('getDb', () => {
    test('should throw before a connection has been opened', () => {
      expect(() => getDb()).toThrow('MongoDB is not connected')
    })

    test('should return the connected database', async () => {
      await connectDb()

      expect(getDb()).toBe(client.mockDb)
    })
  })

  describe('closeDb', () => {
    test('should close the client so the database is no longer available', async () => {
      await connectDb()

      await closeDb()

      expect(client.close).toHaveBeenCalledTimes(1)
      expect(() => getDb()).toThrow('MongoDB is not connected')
    })

    test('should only close the client once when called more than once', async () => {
      await connectDb()

      await closeDb()
      await closeDb()

      expect(client.close).toHaveBeenCalledTimes(1)
    })

    test('should do nothing when no connection is open', async () => {
      await expect(closeDb()).resolves.toBeUndefined()
    })

    test('should log rather than throw when the client fails to close', async () => {
      client.close.mockRejectedValue(new Error(`close failed for ${FAKE_URI}`))
      await connectDb()

      await expect(closeDb()).resolves.toBeUndefined()

      expect(mockLogger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: { type: 'mongodb_connection', action: 'close', outcome: 'failure' }
        }),
        'Failed to close the MongoDB connection'
      )
      expect(JSON.stringify(mockLogger.warn.mock.calls)).not.toContain('fake-password')
    })

    test('should allow a new connection after closing', async () => {
      await connectDb()
      await closeDb()

      await connectDb()

      expect(mockConnect).toHaveBeenCalledTimes(2)
    })
  })
})
