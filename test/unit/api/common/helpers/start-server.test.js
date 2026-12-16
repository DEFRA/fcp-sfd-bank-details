// Test framework dependencies
import { vi, describe, test, expect, beforeAll, afterAll } from 'vitest'
import hapi from '@hapi/hapi'

// Things we need to mock
const mockSetupUpdateRequestIndexes = vi.fn()
vi.mock('../../../../../src/data/db.js', () => ({
  connectDb: vi.fn(),
  closeDb: vi.fn()
}))
vi.mock('../../../../../src/data/indexes/update-requests.js', () => ({
  setupUpdateRequestIndexes: mockSetupUpdateRequestIndexes
}))

describe('#startServer', () => {
  let createServerSpy
  let hapiServerSpy
  let startServerImport
  let createServerImport

  beforeAll(async () => {
    vi.stubEnv('PORT', '3098')
    createServerImport = await import('../../../../../src/api/index.js')
    startServerImport =
      await import('../../../../../src/api/common/helpers/start-server.js')

    createServerSpy = vi.spyOn(createServerImport, 'createServer')
    hapiServerSpy = vi.spyOn(hapi, 'server')
  })

  afterAll(() => {
    vi.resetAllMocks()
  })

  describe('When server starts', () => {
    test('Should start up server as expected', async () => {
      const server = await startServerImport.startServer()

      expect(createServerSpy).toHaveBeenCalled()
      expect(hapiServerSpy).toHaveBeenCalled()

      await server.stop()
    })
  })

  describe('When server start fails', () => {
    test('Should log failed startup message', async () => {
      createServerSpy.mockRejectedValue(new Error('Server failed to start'))

      await expect(startServerImport.startServer()).rejects.toThrow(
        'Server failed to start'
      )
    })

    test('Should stop the server so its MongoDB connection is closed', async () => {
      const server = {
        start: vi.fn().mockRejectedValue(new Error('Port in use')),
        stop: vi.fn()
      }
      createServerSpy.mockResolvedValue(server)

      await expect(startServerImport.startServer()).rejects.toThrow('Port in use')
      expect(server.stop).toHaveBeenCalledTimes(1)
    })
  })
})
