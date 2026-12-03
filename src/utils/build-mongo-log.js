/**
 * Structured log context for the MongoDB connection, nested under the ECS `event` and `error`
 * namespaces.
 *
 * CDP formats logs with `@elastic/ecs-pino-format` and the OpenSearch ingestion pipeline
 * silently drops any flat top-level key, so fields have to be nested under an approved
 * namespace to be searchable.
 */

const MONGO_CONNECTION_EVENT = 'mongodb_connection'

// Matches the user info in a connection string, e.g. `//user:password@`
const CONNECTION_STRING_CREDENTIALS = /\/\/[^/@\s]+@/g

const redactCredentials = (message) => {
  return String(message).replaceAll(CONNECTION_STRING_CREDENTIALS, '//[REDACTED]@')
}

const buildError = (err) => {
  return {
    code: err.code,
    message: redactCredentials(err.message),
    type: err.name
  }
}

/**
 * Builds the log context for a successful connection.
 *
 * @param {string} database - Name of the database selected on the connection
 * @returns {object} ECS log context
 */
export const buildMongoConnectedLog = (database) => {
  return {
    event: {
      type: MONGO_CONNECTION_EVENT,
      action: 'connect',
      outcome: 'success',
      reason: `database: ${database}`
    }
  }
}

/**
 * Builds the log context for a connection that could not be opened.
 *
 * The connection string is never included. Driver messages normally hold only the host, but
 * any credentials in them are redacted, and the stack trace is left out because it repeats
 * the message.
 *
 * @param {Error} err - The error thrown by the MongoDB driver
 * @returns {object} ECS log context
 */
export const buildMongoConnectionFailedLog = (err) => {
  return {
    event: {
      type: MONGO_CONNECTION_EVENT,
      action: 'connect',
      outcome: 'failure'
    },
    error: buildError(err)
  }
}

/**
 * Builds the log context for a connection that could not be closed cleanly.
 *
 * @param {Error} err - The error thrown by the MongoDB driver
 * @returns {object} ECS log context
 */
export const buildMongoCloseFailedLog = (err) => {
  return {
    event: {
      type: MONGO_CONNECTION_EVENT,
      action: 'close',
      outcome: 'failure'
    },
    error: buildError(err)
  }
}
