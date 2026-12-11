const app = require('./app');
const env = require('./config/env');
const { connectDB, disconnectDB } = require('./config/db');
const redisService = require('./services/cache/redis.service');

async function startServer() {
  try {
    if (!env.jwtSecret) {
      throw new Error('JWT_SECRET environment variable must be configured.');
    }

    await connectDB(env.mongodbUri);
    console.log('[MongoDB] Connected successfully');

    // Initialize Redis gracefully (non-blocking if Redis is unavailable)
    redisService.init();

    const server = app.listen(env.port, () => {
      console.log(`[Server] AI Study Assistant API running on port ${env.port} (${env.nodeEnv})`);
    });

    const shutdown = async (signal) => {
      console.log(`[Server] Received ${signal}. Closing connections...`);
      server.close(async () => {
        await redisService.disconnect();
        await disconnectDB();
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));

    return server;
  } catch (error) {
    console.error('[Startup Error]', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };

