const Redis = require('ioredis');
const env = require('../../config/env');

class RedisService {
  constructor() {
    this.client = null;
    this.isAvailable = false;
    this.initialized = false;
  }

  init(customClient = null) {
    if (customClient) {
      this.client = customClient;
      this.isAvailable = true;
      this.initialized = true;
      return;
    }

    if (this.initialized) return;
    this.initialized = true;

    if (!env.redisUrl || env.nodeEnv === 'test') {
      this.isAvailable = false;
      return;
    }

    try {
      this.client = new Redis(env.redisUrl, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false,
        connectTimeout: 3000,
        retryStrategy(times) {
          if (times > 3) {
            return null;
          }
          return Math.min(times * 200, 1000);
        },
      });

      this.client.on('ready', () => {
        this.isAvailable = true;
      });

      this.client.on('error', () => {
        this.isAvailable = false;
      });

      this.client.on('end', () => {
        this.isAvailable = false;
      });

      this.client.connect().catch(() => {
        this.isAvailable = false;
      });
    } catch {
      this.isAvailable = false;
      this.client = null;
    }
  }

  setClient(client, available = true) {
    this.client = client;
    this.isAvailable = available;
    this.initialized = true;
  }

  async get(key) {
    this.init();
    if (!this.client || !this.isAvailable) return null;
    try {
      const data = await this.client.get(key);
      if (!data) return null;
      return JSON.parse(data);
    } catch {
      this.isAvailable = false;
      return null;
    }
  }

  async set(key, value, ttlSeconds = env.cacheTtlSeconds) {
    this.init();
    if (!this.client || !this.isAvailable) return false;
    try {
      const serialized = JSON.stringify(value);
      if (ttlSeconds > 0) {
        await this.client.set(key, serialized, 'EX', ttlSeconds);
      } else {
        await this.client.set(key, serialized);
      }
      return true;
    } catch {
      this.isAvailable = false;
      return false;
    }
  }

  async del(key) {
    this.init();
    if (!this.client || !this.isAvailable) return false;
    try {
      await this.client.del(key);
      return true;
    } catch {
      return false;
    }
  }

  async delByPattern(pattern) {
    this.init();
    if (!this.client || !this.isAvailable) return false;
    try {
      if (typeof this.client.keys === 'function') {
        const keys = await this.client.keys(pattern);
        if (keys && keys.length > 0) {
          await this.client.del(...keys);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  async invalidateUserAnalytics(userId) {
    const id = String(userId);
    await Promise.all([
      this.del(`dashboard:${id}`),
      this.del(`performance:${id}`),
    ]);
  }

  getStatus() {
    if (!this.client) return 'unavailable';
    if (this.isAvailable || this.client.status === 'ready') {
      return 'connected';
    }
    return 'unavailable';
  }

  async disconnect() {
    if (this.client && typeof this.client.quit === 'function') {
      try {
        await this.client.quit();
      } catch {
        // Ignore quit error during shutdown
      }
    }
    this.client = null;
    this.isAvailable = false;
    this.initialized = false;
  }
}

module.exports = new RedisService();
module.exports.RedisService = RedisService;

