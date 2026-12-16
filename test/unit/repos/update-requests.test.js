import { beforeEach, describe, expect, test, vi } from 'vitest'

// Things we need to mock
const mockCollection = {
  findOne: vi.fn(),
  insertOne: vi.fn()
}
const mockDb = { collection: vi.fn(() => mockCollection) }
vi.mock('../../../src/data/db.js', () => ({
  getDb: () => mockDb
}))

// Thing under test
const { findUpdateRequestByRequestId, insertUpdateRequest } = await import(
  '../../../src/repos/update-requests.js'
)
const { UPDATE_REQUEST_STATUS } = await import(
  '../../../src/constants/update-request-status.js'
)

const DUPLICATE_KEY_ERROR = Object.assign(new Error('E11000 duplicate key error'), { code: 11000 })

const request = {
  requestId: '00000000-0000-4000-8000-000000000001',
  sbi: '800000001',
  crn: '9000000001',
  sourceSystem: 'fcp-sfd-frontend',
  account: {
    ukBusiness: {
      accountName: 'Example Business',
      accountNumber: '00000000',
      sortCode: '000000'
    }
  }
}

describe('update request repository', () => {
  beforeEach(() => {
    mockCollection.findOne.mockResolvedValue(null)
    mockCollection.insertOne.mockResolvedValue({ insertedId: 'mock-inserted-id' })
  })

  describe('insertUpdateRequest', () => {
    test('should insert into the configured update requests collection', async () => {
      await insertUpdateRequest(request)

      expect(mockDb.collection).toHaveBeenCalledWith('updateRequests')
    })

    test('should insert a request with its initial DAL status and worker fields', async () => {
      const result = await insertUpdateRequest(request)
      const stored = mockCollection.insertOne.mock.calls[0][0]

      expect(result.result).toBe('created')
      expect(result.updateRequest).not.toHaveProperty('account')
      expect(result.updateRequest).toMatchObject({
        _id: 'mock-inserted-id',
        requestId: request.requestId,
        accountType: 'ukBusiness',
        status: UPDATE_REQUEST_STATUS.DAL_PENDING
      })
      expect(stored).toMatchObject({
        ...request,
        status: UPDATE_REQUEST_STATUS.DAL_PENDING,
        locked: true,
        attempts: 0,
        claimedBy: null,
        claimedUntil: null,
        lastError: null
      })
      expect(stored.nextAttemptAt).toBeInstanceOf(Date)
      expect(stored.createdAt).toBe(stored.nextAttemptAt)
      expect(stored.updatedAt).toBe(stored.nextAttemptAt)
    })

    test('should set the account type from the account variant key', async () => {
      await insertUpdateRequest(request)

      expect(mockCollection.insertOne.mock.calls[0][0].accountType).toBe('ukBusiness')
    })

    test('should return the existing request without account details when the request ID is replayed', async () => {
      const existing = {
        _id: 'existing-id',
        requestId: request.requestId,
        sbi: request.sbi,
        accountType: 'ukBusiness',
        status: UPDATE_REQUEST_STATUS.DAL_PENDING
      }
      mockCollection.insertOne.mockRejectedValue(DUPLICATE_KEY_ERROR)
      mockCollection.findOne.mockResolvedValue(existing)

      const result = await insertUpdateRequest(request)

      expect(result).toEqual({ result: 'replay', updateRequest: existing })
      expect(mockCollection.findOne).toHaveBeenCalledWith(
        { requestId: request.requestId },
        { projection: { account: 0 } }
      )
    })

    test('should return locked when another request holds the SBI lock', async () => {
      mockCollection.insertOne.mockRejectedValue(DUPLICATE_KEY_ERROR)
      mockCollection.findOne.mockResolvedValue(null)

      await expect(insertUpdateRequest(request)).resolves.toEqual({ result: 'locked' })
    })

    test('should rethrow an insert failure that is not a duplicate key error', async () => {
      mockCollection.insertOne.mockRejectedValue(new Error('MongoDB unavailable'))

      await expect(insertUpdateRequest(request)).rejects.toThrow('MongoDB unavailable')
      expect(mockCollection.findOne).not.toHaveBeenCalled()
    })
  })

  describe('findUpdateRequestByRequestId', () => {
    test('should find a request without projecting its account details', async () => {
      const expected = { requestId: request.requestId, sbi: request.sbi }
      mockCollection.findOne.mockResolvedValue(expected)

      await expect(findUpdateRequestByRequestId(request.requestId)).resolves.toBe(expected)
      expect(mockCollection.findOne).toHaveBeenCalledWith(
        { requestId: request.requestId },
        { projection: { account: 0 } }
      )
    })
  })
})
