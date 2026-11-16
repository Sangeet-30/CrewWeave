import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Ensure server/.env is loaded if not already loaded
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

// Ensure in-memory server can locate the pre-cached binary in server/node_modules/.cache
if (!process.env.MONGOMS_STARTUP_TIMEOUT) {
  process.env.MONGOMS_STARTUP_TIMEOUT = '30000';
}
if (!process.env.MONGOMS_DOWNLOAD_DIR) {
  process.env.MONGOMS_DOWNLOAD_DIR = path.resolve(__dirname, '../../node_modules/.cache/mongodb-memory-server');
}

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

  let TARGET_DB_NAME = process.env.MONGODB_DB_NAME || 'CrewWeave';

  try {
    let mongoUri;

    // Use in-memory MongoDB strictly during automated test runs
    if (process.env.NODE_ENV === 'test') {
      if (!mongoMemoryServer) {
        mongoMemoryServer = await MongoMemoryServer.create({
          instance: {
            dbName: TARGET_DB_NAME,
            launchTimeout: 30000,
          },
          spawn: { timeout: 30000 },
        });
      }
      mongoUri = mongoMemoryServer.getUri();
      console.log(`[Database] Test environment detected. Using in-memory MongoDB at: ${mongoUri}`);
    } else {
      mongoUri = process.env.MONGODB_URI || `mongodb://127.0.0.1:27017/${TARGET_DB_NAME}`;

      // Check if URI specifies a database and MONGODB_DB_NAME was not explicitly set
      if (!process.env.MONGODB_DB_NAME) {
        try {
          const parsedUrl = new URL(mongoUri.replace('mongodb+srv://', 'http://').replace('mongodb://', 'http://'));
          const pathDb = parsedUrl.pathname.replace(/^\//, '');
          if (pathDb) {
            TARGET_DB_NAME = pathDb;
          }
        } catch (_) {}
      }

      console.log(`[Database] Connecting to MongoDB: ${maskMongoUri(mongoUri)}`);
    }

    // Connect with explicit dbName option to guarantee exact database targeting
    let conn = await mongoose.connect(mongoUri, {
      dbName: TARGET_DB_NAME,
      autoIndex: true,
    });

    // Verify Atlas user role permissions to guarantee write operations succeed
    if (process.env.NODE_ENV !== 'test') {
      try {
        const status = await conn.connection.db.command({ connectionStatus: 1 });
        const roles = status?.authInfo?.authenticatedUserRoles || [];
        const rwRole = roles.find((r) => (r.role === 'readWrite' || r.role === 'dbOwner') && r.db !== 'admin');
        if (rwRole && rwRole.db && rwRole.db !== conn.connection.name) {
          console.warn(`[Database Notice] Atlas user is restricted to database "${rwRole.db}". Switching to "${rwRole.db}" so data writes succeed.`);
          await mongoose.disconnect();
          conn = await mongoose.connect(mongoUri, {
            dbName: rwRole.db,
            autoIndex: true,
          });
          TARGET_DB_NAME = rwRole.db;
        }
      } catch (err) {
        // Ignore if unprivileged or non-Atlas
      }
    }

    const activeDbName = conn.connection.name;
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
