import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'vitest'

// Thing under test
import { createServer } from '../../../../src/api/index.js'
import { findUpdateRequestByRequestId, insertUpdateRequest } from '../../../../src/repos/update-requests.js'
import { UPDATE_REQUEST_STATUS } from '../../../../src/constants/update-request-status.js'
import { config } from '../../../../src/config/index.js'

// Test helpers
import { clearCollections, closeTestDb, connectTestDb } from '../../../helpers/mongo.js'

const UPDATE_REQUESTS_COLLECTION = config.get('mongo.collections.updateRequests')
const FAKE_ACCOUNT = {
  ukBusiness: {
    accountName: 'Example Business',
    accountNumber: '00000000',
    sortCode: '000000'
  }
}

const buildRequest = (overrides = {}) => ({
  requestId: '00000000-0000-4000-8000-000000000001',
  sbi: '800000001',
  crn: '9000000001',
  sourceSystem: 'fcp-sfd-frontend',
  account: FAKE_ACCOUNT,
  ...overrides
})

describe('update request repository with a real MongoDB', () => {
  let server
  let testDb

  beforeAll(async () => {
    testDb = await connectTestDb()
  })

  beforeEach(async () => {
    server = await createServer()
    await server.initialize()
    await clearCollections(UPDATE_REQUESTS_COLLECTION)
  })

  afterEach(async () => {
    await server.stop()
    await clearCollections(UPDATE_REQUESTS_COLLECTION)
  })

  afterAll(async () => {
    await closeTestDb()
  })

  test('should store a new request with its initial status and worker fields', async () => {
    const result = await insertUpdateRequest(buildRequest())
    const stored = await testDb
      .collection(UPDATE_REQUESTS_COLLECTION)
      .findOne({ requestId: result.updateRequest.requestId })

    expect(result.result).toBe('created')
    expect(stored).toMatchObject({
      requestId: '00000000-0000-4000-8000-000000000001',
      sbi: '800000001',
      crn: '9000000001',
      accountType: 'ukBusiness',
      account: FAKE_ACCOUNT,
      status: UPDATE_REQUEST_STATUS.DAL_PENDING,
      locked: true,
      attempts: 0,
      claimedBy: null,
      claimedUntil: null,
      lastError: null,
      nextAttemptAt: expect.any(Date),
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date)
    })
    expect(stored.createdAt).toEqual(stored.nextAttemptAt)
    expect(stored.updatedAt).toEqual(stored.nextAttemptAt)
    expect(result.updateRequest).not.toHaveProperty('account')
    expect(result.updateRequest).toEqual(await findUpdateRequestByRequestId(stored.requestId))
  })

  test('should return the existing request when the request ID is replayed', async () => {
    const request = buildRequest()
    const created = await insertUpdateRequest(request)
    const replay = await insertUpdateRequest(request)

    expect(created.result).toBe('created')
    expect(replay.result).toBe('replay')
    expect(replay.updateRequest.requestId).toBe(request.requestId)
    expect(replay.updateRequest).not.toHaveProperty('account')
    await expect(testDb.collection(UPDATE_REQUESTS_COLLECTION).countDocuments()).resolves.toBe(1)
  })

  test('should reject a different request for an SBI with a locked request', async () => {
    await insertUpdateRequest(buildRequest())

    const second = await insertUpdateRequest(
      buildRequest({ requestId: '00000000-0000-4000-8000-000000000002' })
    )

    expect(second).toEqual({ result: 'locked' })
    await expect(testDb.collection(UPDATE_REQUESTS_COLLECTION).countDocuments()).resolves.toBe(1)
  })

  test('should allow only one of two concurrent requests for the same SBI', async () => {
    const results = await Promise.all([
      insertUpdateRequest(buildRequest()),
      insertUpdateRequest(buildRequest({ requestId: '00000000-0000-4000-8000-000000000002' }))
    ])

    expect(results.map(({ result }) => result).sort()).toEqual(['created', 'locked'])
    await expect(testDb.collection(UPDATE_REQUESTS_COLLECTION).countDocuments()).resolves.toBe(1)
  })

  test('should allow a new request when the previous request for the SBI is unlocked', async () => {
    const first = await insertUpdateRequest(buildRequest())
    await testDb.collection(UPDATE_REQUESTS_COLLECTION).updateOne(
      { requestId: first.updateRequest.requestId },
      { $set: { locked: false, status: UPDATE_REQUEST_STATUS.COMPLETE } }
    )

    const second = await insertUpdateRequest(
      buildRequest({ requestId: '00000000-0000-4000-8000-000000000002' })
    )

    expect(second.result).toBe('created')
  })

  test('should not return bank account details from the request lookup', async () => {
    const request = buildRequest()
    await insertUpdateRequest(request)

    const found = await findUpdateRequestByRequestId(request.requestId)

    expect(found).toMatchObject({ requestId: request.requestId, sbi: request.sbi })
    expect(found).not.toHaveProperty('account')
  })
})
