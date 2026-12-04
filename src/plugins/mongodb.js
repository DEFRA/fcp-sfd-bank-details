import { closeDb, connectDb } from '../data/db.js'

/**
 * Connects to MongoDB when the server is created and closes the connection when it stops.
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

      server.ext('onPostStop', closeDb)
    }
  }
}
