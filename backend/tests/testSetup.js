const fs = require('fs');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

let mongoServer;

function resolveSystemBinary() {
  if (process.env.MONGOMS_SYSTEM_BINARY) {
    return process.env.MONGOMS_SYSTEM_BINARY;
  }
  const winDefault = 'C:\\Program Files\\MongoDB\\Server\\9.0\\bin\\mongod.exe';
  if (process.platform === 'win32' && fs.existsSync(winDefault)) {
    return winDefault;
  }
  return undefined;
}

async function setupTestDB() {
  const systemBinary = resolveSystemBinary();
  mongoServer = await MongoMemoryServer.create(
    systemBinary ? { binary: { systemBinary } } : undefined
  );
  const uri = mongoServer.getUri();
  await mongoose.connect(uri);
}

async function clearTestDB() {
  const { collections } = mongoose.connection;
  const tasks = Object.values(collections).map((collection) => collection.deleteMany({}));
  await Promise.all(tasks);
}

async function teardownTestDB() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }
  if (mongoServer) {
    await mongoServer.stop();
    mongoServer = null;
  }
}

function createMockRedis() {
  const store = new Map();
  return {
    store,
    status: 'ready',
    get: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
    set: jest.fn(async (key, val) => {
      store.set(key, val);
      return 'OK';
    }),
    del: jest.fn(async (...keys) => {
      let count = 0;
      keys.forEach((k) => {
        if (store.delete(k)) count += 1;
      });
      return count;
    }),
    keys: jest.fn(async (pattern) => {
      const regex = new RegExp(`^${pattern.replace(/\*/g, '.*')}$`);
      return Array.from(store.keys()).filter((k) => regex.test(k));
    }),
    quit: jest.fn(async () => 'OK'),
  };
}

module.exports = {
  setupTestDB,
  clearTestDB,
  teardownTestDB,
  createMockRedis,
};
