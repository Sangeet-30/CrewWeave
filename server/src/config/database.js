import './env.js';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let mongoMemoryServer = null;

/**
 * Safely masks MongoDB URI credentials for logging
 */
export const maskMongoUri = (uri) => {
  if (!uri) return '';
  return uri.replace(/(mongodb(?:\+srv)?:\/\/[^:]+:)([^@]+)(@.+)/, '$1****$3');
};

/**
 * Connect to MongoDB ensuring appropriate database targeting and Atlas role compliance
 */
export const connectDB = async () => {
  // Avoid duplicate connections if already connected
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  const TARGET_DB_NAME = process.env.MONGODB_DB_NAME || 'CrewWeave';

  try {
    let mongoUri;

    // Use in-memory MongoDB replica set strictly during automated test runs to support real transactions
    if (process.env.NODE_ENV === 'test') {
      // Ensure in-memory server can locate the pre-cached binary in server/node_modules/.cache
      if (!process.env.MONGOMS_STARTUP_TIMEOUT) {
        process.env.MONGOMS_STARTUP_TIMEOUT = '60000';
      }
      if (!process.env.MONGOMS_DOWNLOAD_DIR) {
        process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(__dirname, '../../node_modules/.cache/mongodb-memory-server');
      }

      if (!mongoMemoryServer) {
        const { MongoMemoryReplSet } = await import('mongodb-memory-server');
        mongoMemoryServer = await MongoMemoryReplSet.create({
          replSet: {
            count: 1,
            dbName: TARGET_DB_NAME,
            storageEngine: 'wiredTiger',
          },
          instanceOpts: [{ launchTimeout: 60000 }],
        });
      }
      mongoUri = mongoMemoryServer.getUri();
      console.log(`[Database] Test environment detected. Using in-memory MongoDB at: ${mongoUri}`);
    } else {
      if (process.env.NODE_ENV === 'production' && !process.env.MONGODB_URI) {
        throw new Error('[Database Error] MONGODB_URI environment variable is required in production.');
      }
      mongoUri = process.env.MONGODB_URI || `mongodb://127.0.0.1:27017/${TARGET_DB_NAME}`;
      console.log(`[Database] Connecting to MongoDB: ${maskMongoUri(mongoUri)}`);
    }

    // Connect with explicit dbName: 'CrewWeave' to guarantee exact database targeting
    const conn = await mongoose.connect(mongoUri, {
      dbName: TARGET_DB_NAME,
      autoIndex: true,
    });

    const activeDbName = conn.connection.name;
    if (activeDbName !== TARGET_DB_NAME) {
      throw new Error(
        `[Database Error] Target database mismatch: connected to "${activeDbName}" instead of required "${TARGET_DB_NAME}". Startup aborted.`
      );
    }

    // Verify Atlas user role permissions to guarantee write operations succeed on CrewWeave
    if (process.env.NODE_ENV !== 'test') {
      try {
        const status = await conn.connection.db.command({ connectionStatus: 1 });
        const roles = status?.authInfo?.authenticatedUserRoles || [];
        if (roles.length > 0) {
          const hasCrewWeaveAccess = roles.some(
            (r) =>
              (r.role === 'readWrite' || r.role === 'dbOwner' || r.role === 'atlasAdmin' || r.role === 'root' || r.role === 'readWriteAnyDatabase') &&
              (r.db === TARGET_DB_NAME || r.db === 'admin')
          );
          if (!hasCrewWeaveAccess) {
            const assignedDbs = roles.map((r) => `${r.role}@${r.db}`).join(', ');
            throw new Error(
              `[Database Permission Error] Configured Atlas database user lacks readWrite permissions on '${TARGET_DB_NAME}'. Current roles: [${assignedDbs}]. Automatic database switching has been completely removed. Please grant 'readWrite' permissions on '${TARGET_DB_NAME}' to your database user in MongoDB Atlas (Database Access > Edit User).`
            );
          }
        }
      } catch (err) {
        // If it's our permission error, rethrow it
        if (err.message && err.message.includes('[Database Permission Error]')) {
          throw err;
        }
        // Non-Atlas or local mongo instances might not support connectionStatus authInfo
      }
    }

    console.log(`[Database] MongoDB connection successful.`);
    console.log(`[Database] Database name: ${activeDbName}`);
    console.log(`[Database] Database host: ${conn.connection.host}`);

    // Register event listeners for connection monitoring
    mongoose.connection.on('error', (err) => {
      console.error(`[Database Error] Runtime connection error: ${err.message}`);
    });

    mongoose.connection.on('disconnected', () => {
      console.log('[Database] MongoDB connection disconnected.');
    });

    return conn;
  } catch (error) {
    console.error(`[Database Error] Connection failed: ${error.message}`);
    if (process.env.NODE_ENV === 'production') {
      process.exit(1);
    }
    throw error;
  }
};

/**
 * Graceful disconnect from MongoDB
 */
export const disconnectDB = async () => {
  try {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
      console.log('[Database] Disconnected from MongoDB');
    }
    if (mongoMemoryServer) {
      await mongoMemoryServer.stop();
      mongoMemoryServer = null;
      console.log('[Database] In-memory MongoDB stopped');
    }
  } catch (error) {
    console.error(`[Database Error] Disconnect failed: ${error.message}`);
  }
};
