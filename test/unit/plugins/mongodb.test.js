import { describe, expect, test, vi } from 'vitest'

// Things we need to mock
const mockConnectDb = vi.fn()
const mockCloseDb = vi.fn()
vi.mock('../../../src/data/db.js', () => ({
  connectDb: mockConnectDb,
  closeDb: mockCloseDb
}))

// Thing under test
const { mongoDb } = await import('../../../src/plugins/mongodb.js')

const buildServer = () => ({
  secureContext: { context: 'mock-secure-context' },
  ext: vi.fn()
})

describe('mongoDb plugin', () => {
  test('should connect with the server secure context when registered', async () => {
    const server = buildServer()

    await mongoDb.plugin.register(server)

    expect(mockConnectDb).toHaveBeenCalledWith(server.secureContext)
  })

  test('should close the connection after the server stops', async () => {
    const server = buildServer()

    await mongoDb.plugin.register(server)

    expect(server.ext).toHaveBeenCalledWith('onPostStop', mockCloseDb)
  })

  test('should fail registration without a stop hook when the connection fails', async () => {
    mockConnectDb.mockRejectedValue(new Error('Failed to connect to MongoDB'))
    const server = buildServer()

    await expect(mongoDb.plugin.register(server)).rejects.toThrow('Failed to connect to MongoDB')
    expect(server.ext).not.toHaveBeenCalled()
  })
})
