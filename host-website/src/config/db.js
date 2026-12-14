import dns from 'dns';
import mongoose from 'mongoose';

let dbState = {
  connected: false,
  lastError: null,
  host: null,
};

async function connectWithSrvFallback(uri) {
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch (err) {
    // Some Windows / ISP resolvers block Node c-ares SRV lookups (querySrv ECONNREFUSED);
    // fall back cleanly to Google/Cloudflare public DNS for SRV resolution.
    if (
      uri.startsWith('mongodb+srv://') &&
      /querySrv|ECONNREFUSED|ETIMEOUT|ENOTFOUND/i.test(err.message)
    ) {
      console.warn('[DB] SRV lookup failed on default DNS, retrying with 8.8.8.8 / 1.1.1.1...');
      dns.setServers(['8.8.8.8', '1.1.1.1']);
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 12000 });
    } else {
      throw err;
    }
  }
}

export async function connectDatabase() {
  const uri = (process.env.MONGODB_URI || '').trim();
  if (!uri || uri.includes('<username>') || uri.includes('<cluster>')) {
    dbState = {
      connected: false,
      lastError: 'MONGODB_URI is not configured yet in host-website/.env',
      host: null,
    };
    console.warn('[DB] MONGODB_URI not configured yet. Add your MongoDB Atlas URI to host-website/.env');
    return false;
  }

  try {
    mongoose.set('strictQuery', true);
    await connectWithSrvFallback(uri);

    dbState = {
      connected: true,
      lastError: null,
      host: mongoose.connection.host,
    };
    console.log(`[DB] Connected to MongoDB Atlas (${mongoose.connection.host})`);

    mongoose.connection.on('disconnected', () => {
      dbState.connected = false;
    });
    mongoose.connection.on('reconnected', () => {
      dbState.connected = true;
      dbState.lastError = null;
    });

    return true;
  } catch (err) {
    dbState = {
      connected: false,
      lastError: err.message,
      host: null,
    };
    console.error('[DB] MongoDB Atlas connection failed:', err.message);
    return false;
  }
}

export function getDatabaseStatus() {
  return {
    connected: mongoose.connection.readyState === 1,
    readyState: mongoose.connection.readyState,
    host: mongoose.connection.host || dbState.host,
    lastError: dbState.lastError,
  };
}
