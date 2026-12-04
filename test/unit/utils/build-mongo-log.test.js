import { describe, expect, test } from 'vitest'

import {
  buildMongoCloseFailedLog,
  buildMongoConnectedLog,
  buildMongoConnectionFailedLog
} from '../../../src/utils/build-mongo-log.js'

const buildDriverError = (message) => {
  const err = new Error(message)
  err.name = 'MongoServerSelectionError'
  err.code = 'ECONNREFUSED'
  return err
}

describe('buildMongoConnectedLog', () => {
  test('should log a successful connect with the database name', () => {
    expect(buildMongoConnectedLog('mock-database')).toEqual({
      event: {
        type: 'mongodb_connection',
        action: 'connect',
        outcome: 'success',
        reason: 'database: mock-database'
      }
    })
  })
})

describe('buildMongoConnectionFailedLog', () => {
  test('should log the driver error type, code and message without a stack trace', () => {
    const log = buildMongoConnectionFailedLog(buildDriverError('connect ECONNREFUSED 127.0.0.1:27017'))

    expect(log).toEqual({
      event: {
        type: 'mongodb_connection',
        action: 'connect',
        outcome: 'failure'
      },
      error: {
        code: 'ECONNREFUSED',
        message: 'connect ECONNREFUSED 127.0.0.1:27017',
        type: 'MongoServerSelectionError'
      }
    })
  })

  test('should redact credentials from a connection string in the driver message', () => {
    const log = buildMongoConnectionFailedLog(
      buildDriverError('could not reach mongodb://fake-user:fake-password@mongo.example.com/ or mongodb+srv://other-user@mongo.example.com/') // pragma: allowlist secret
    )

    expect(log.error.message).toBe(
      'could not reach mongodb://[REDACTED]@mongo.example.com/ or mongodb+srv://[REDACTED]@mongo.example.com/'
    )
  })
})

describe('buildMongoCloseFailedLog', () => {
  test('should log a failed close with the redacted driver error', () => {
    const log = buildMongoCloseFailedLog(buildDriverError('failed for mongodb://fake-user:fake-password@mongo.example.com/')) // pragma: allowlist secret

    expect(log).toEqual({
      event: {
        type: 'mongodb_connection',
        action: 'close',
        outcome: 'failure'
      },
      error: {
        code: 'ECONNREFUSED',
        message: 'failed for mongodb://[REDACTED]@mongo.example.com/',
        type: 'MongoServerSelectionError'
      }
    })
  })
})
