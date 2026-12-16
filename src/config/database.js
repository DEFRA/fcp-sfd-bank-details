export const databaseConfig = {
  mongo: {
    uri: {
      doc: 'MongoDB connection string. Injected by the platform in CDP environments',
      format: String,
      default: 'mongodb://127.0.0.1:27017/',
      env: 'MONGO_URI',
      sensitive: true
    },
    database: {
      doc: 'MongoDB database name. In CDP this matches the service name',
      format: String,
      default: 'fcp-sfd-bank-details',
      env: 'MONGO_DATABASE'
    },
    collections: {
      updateRequests: {
        doc: 'MongoDB collection for bank detail update requests',
        format: String,
        default: 'updateRequests'
      }
    }
  }
}
