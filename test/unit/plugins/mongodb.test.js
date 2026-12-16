import { describe, expect, test, vi } from 'vitest'

// Things we need to mock
const mockConnectDb = vi.fn()
const mockCloseDb = vi.fn()
const mockSetupUpdateRequestIndexes = vi.fn()
vi.mock('../../../src/data/db.js', () => ({
  connectDb: mockConnectDb,
  closeDb: mockCloseDb
}))
vi.mock('../../../src/data/indexes/update-requests.js', () => ({
  setupUpdateRequestIndexes: mockSetupUpdateRequestIndexes
}))

// Thing under test
const { mongoDb } = await import('../../../src/plugins/mongodb.js')

const buildServer = () => ({
  secureContext: { context: 'mock-secure-context' },
  ext: vi.fn()
})

describe('mongoDb plugin', () => {
  test('should set up update request indexes after connecting with the server secure context', async () => {
    const server = buildServer()

    await mongoDb.plugin.register(server)

    expect(mockConnectDb).toHaveBeenCalledWith(server.secureContext)
    expect(mockSetupUpdateRequestIndexes).toHaveBeenCalledOnce()
    expect(mockConnectDb.mock.invocationCallOrder[0]).toBeLessThan(
      mockSetupUpdateRequestIndexes.mock.invocationCallOrder[0]
    )
  })

  test('should close the connection after the server stops', async () => {
    const server = buildServer()

    await mongoDb.plugin.register(server)

    expect(server.ext).toHaveBeenCalledWith('onPostStop', mockCloseDb)
  })

  test('should skip index setup and fail registration when the connection fails', async () => {
    mockConnectDb.mockRejectedValueOnce(new Error('Failed to connect to MongoDB'))
    const server = buildServer()

    await expect(mongoDb.plugin.register(server)).rejects.toThrow('Failed to connect to MongoDB')
    expect(mockSetupUpdateRequestIndexes).not.toHaveBeenCalled()
    expect(server.ext).not.toHaveBeenCalled()
  })

  test('should fail registration when update request indexes cannot be created', async () => {
    mockSetupUpdateRequestIndexes.mockRejectedValueOnce(
      new Error('Failed to create update request indexes')
    )
    const server = buildServer()

    await expect(mongoDb.plugin.register(server)).rejects.toThrow(
      'Failed to create update request indexes'
    )
    expect(server.ext).not.toHaveBeenCalled()
  })
})
