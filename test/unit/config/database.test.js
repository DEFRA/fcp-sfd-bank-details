import { describe, expect, test, vi } from 'vitest'

vi.stubEnv('MONGO_URI', 'mongodb://fake-user:fake-password@mongo.example.com:27017/') // pragma: allowlist secret
vi.stubEnv('MONGO_DATABASE', 'mock-database')

const { config } = await import('../../../src/config/index.js')

describe('database config', () => {
  test('should read the connection string from MONGO_URI', () => {
    expect(config.get('mongo.uri')).toBe('mongodb://fake-user:fake-password@mongo.example.com:27017/') // pragma: allowlist secret
  })

  test('should read the database name from MONGO_DATABASE', () => {
    expect(config.get('mongo.database')).toBe('mock-database')
  })

  test('should mask the connection string when the config is printed', () => {
    const printed = config.toString()

    expect(printed).not.toContain('fake-password')
    expect(printed).not.toContain('mongo.example.com')
  })
})
