import { describe, expect, test, vi } from 'vitest'

// Nothing listens on port 1, so the real driver fails to connect. The short server selection
// timeout keeps the test fast.
vi.stubEnv(
  'MONGO_URI',
  'mongodb://fake-user:fake-password@127.0.0.1:1/?directConnection=true&serverSelectionTimeoutMS=500' // pragma: allowlist secret
)

// Thing under test
const { createServer } = await import('../../../../src/api/index.js')

// Test helpers
const { createLogger } = await import('../../../../src/logging/logger.js')

describe('server startup without MongoDB', () => {
  test('should refuse to start and log the failure without the credentials', async () => {
    const errorSpy = vi.spyOn(createLogger(), 'error')

    const err = await createServer().catch((error) => error)

    expect(err.message).toBe('Failed to connect to MongoDB')
    expect(errorSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        event: { type: 'mongodb_connection', action: 'connect', outcome: 'failure' }
      }),
      'Failed to connect to MongoDB'
    )
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain('fake-password')
    expect(err.stack).not.toContain('fake-password')

    errorSpy.mockRestore()
  })
})
