import { describe, expect, test } from 'vitest'

import {
  buildMongoIndexFailedLog,
  buildMongoIndexReadyLog
} from '../../../src/utils/build-mongo-index-log.js'

describe('buildMongoIndexReadyLog', () => {
  test('should log a ready index with its name and collection', () => {
    expect(buildMongoIndexReadyLog('mock-collection', 'mock_index')).toEqual({
      event: {
        type: 'mongodb_index',
        action: 'create_index',
        outcome: 'success',
        reference: 'mock_index',
        reason: 'collection: mock-collection'
      }
    })
  })
})

describe('buildMongoIndexFailedLog', () => {
  test('should log the driver error type and code without its message or stack trace', () => {
    const driverError = Object.assign(
      new Error('E11000 duplicate key error dup key: { sbi: "800000001" }'),
      { name: 'MongoServerError', code: 11000 }
    )

    expect(buildMongoIndexFailedLog('mock-collection', 'mock_index', driverError)).toEqual({
      event: {
        type: 'mongodb_index',
        action: 'create_index',
        outcome: 'failure',
        reference: 'mock_index',
        reason: 'collection: mock-collection'
      },
      error: {
        code: 11000,
        type: 'MongoServerError'
      }
    })
  })
})
