import { defineConfig, configDefaults } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    clearMocks: true,
    env: {
      // createServer registers the local auth plugin for tests by default
      JWT_AUTH_BYPASS: 'true',
      // Narrow integration tests connect to a real MongoDB. In Docker, compose.yaml sets
      // MONGO_URI to the test stack's own container. On the host, the default reaches the
      // shared local container directly, because its replica set member is only resolvable
      // as `mongodb:27017` inside Docker.
      MONGO_URI: process.env.MONGO_URI ?? 'mongodb://127.0.0.1:27017/?directConnection=true',
      // Always a dedicated database, so tests never touch the service's development data
      MONGO_DATABASE: 'fcp-sfd-bank-details-test'
    },
    fileParallelism: false,
    include: ['test/**/*.test.js'],
    setupFiles: ['test/setup.js'],
    coverage: {
      provider: 'v8',
      reportsDirectory: './coverage',
      reporter: ['text', 'lcov'],
      reportOnFailure: true,
      // coverage/ is a bind mount in compose.test.yaml, so it can't be deleted and recreated
      clean: false,
      include: ['src/**/*.js'],
      exclude: [...configDefaults.exclude, 'coverage']
    }
  }
})
