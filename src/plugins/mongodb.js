import { closeDb, connectDb } from '../data/db.js'
import { setupUpdateRequestIndexes } from '../data/indexes/update-requests.js'

/**
 * Connects to MongoDB and waits for the update request indexes before the server can start.
 * Registration fails if MongoDB cannot enforce the request ID and SBI uniqueness rules.
 *
 * Register after the secure context plugin: `server.secureContext` holds the CDP CA
 * certificates that the TLS connection to CDP MongoDB relies on.
 *
 * `onPostStop` runs on every `server.stop()`, including the one hapi-pulse makes on a
 * shutdown signal, so the connection is closed however the server stops.
 */
export const mongoDb = {
  plugin: {
    name: 'mongodb',
    register: async (server) => {
      await connectDb(server.secureContext)
      await setupUpdateRequestIndexes()

      server.ext('onPostStop', closeDb)
    }
  }
}
