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

const mockRegisterRouter = vi.fn()
vi.mock('../../../src/api/router.js', () => ({
  router: { plugin: { name: 'router', register: mockRegisterRouter } }
}))

// Thing under test
const { createServer } = await import('../../../src/api/index.js')

describe('createServer', () => {
  test('should connect to MongoDB while registering plugins', async () => {
    const server = await createServer()

    expect(mockConnectDb).toHaveBeenCalledWith(server.secureContext)
    expect(mockCloseDb).not.toHaveBeenCalled()
  })

  test('should close the MongoDB connection when a later plugin fails to register', async () => {
    mockRegisterRouter.mockRejectedValue(new Error('router failed'))

    await expect(createServer()).rejects.toThrow('router failed')
    expect(mockConnectDb).toHaveBeenCalled()
    expect(mockCloseDb).toHaveBeenCalledTimes(1)
  })
})
