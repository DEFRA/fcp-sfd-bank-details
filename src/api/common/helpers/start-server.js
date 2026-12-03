import { config } from '../../../config/index.js'

import { createServer } from '../../index.js'

export const startServer = async () => {
  const server = await createServer()

  try {
    await server.start()
  } catch (err) {
    // Runs the onPostStop hooks, so the MongoDB connection is closed before the error escapes.
    await server.stop()
    throw err
  }

  server.logger.info('Server started successfully')
  server.logger.info(
    `Access your backend on http://localhost:${config.get('port')}`
  )

  return server
}
