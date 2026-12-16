import { config } from '../config/index.js'
import { UPDATE_REQUEST_STATUS } from '../constants/update-request-status.js'
import { getDb } from '../data/db.js'

// MongoDB's DuplicateKey error ("E11000 duplicate key error"): a write broke a unique index
const DUPLICATE_KEY_ERROR_CODE = 11000

const getUpdateRequestsCollection = () =>
  getDb().collection(config.get('mongo.collections.updateRequests'))

/**
 * Inserts an update request or identifies an idempotent replay or SBI lock conflict.
 * The stored document includes the bank account for DAL processing. The returned request
 * omits it, matching replays and findUpdateRequestByRequestId. The variant name is stored
 * separately as accountType so it survives removal of the account after DAL processing.
 *
 * @param {object} request - The validated update request submitted by a caller
 * @param {string} request.requestId - The caller-provided idempotency key
 * @param {string} request.sbi - The Single Business Identifier
 * @param {string} request.crn - The Customer Reference Number
 * @param {string} request.sourceSystem - The submitting frontend
 * @param {Record<string, object>} request.account - The bank account, keyed by its single
 * variant, e.g. `{ ukBusiness: { ... } }`
 * @returns {Promise<{result: 'created' | 'replay', updateRequest: object} | {result: 'locked'}>}
 */
export const insertUpdateRequest = async (request) => {
  const now = new Date()
  const [accountType] = Object.keys(request.account)
  const updateRequest = {
    requestId: request.requestId,
    sbi: request.sbi,
    crn: request.crn,
    sourceSystem: request.sourceSystem,
    accountType,
    status: UPDATE_REQUEST_STATUS.DAL_PENDING,
    locked: true,
    attempts: 0,
    nextAttemptAt: now,
    claimedBy: null,
    claimedUntil: null,
    lastError: null,
    createdAt: now,
    updatedAt: now
  }
  const collection = getUpdateRequestsCollection()

  try {
    const { insertedId } = await collection.insertOne({ ...updateRequest, account: request.account })

    return {
      result: 'created',
      updateRequest: { ...updateRequest, _id: insertedId }
    }
  } catch (err) {
    if (err.code !== DUPLICATE_KEY_ERROR_CODE) {
      throw err
    }

    const existing = await findUpdateRequestByRequestId(request.requestId)

    if (existing) {
      return { result: 'replay', updateRequest: existing }
    }

    return { result: 'locked' }
  }
}

/**
 * Finds an update request without returning its sensitive bank account details.
 *
 * @param {string} requestId - The caller-provided idempotency key
 * @returns {Promise<object | null>} The update request, or null when it does not exist
 */
export const findUpdateRequestByRequestId = async (requestId) =>
  getUpdateRequestsCollection().findOne(
    { requestId },
    { projection: { account: 0 } }
  )
