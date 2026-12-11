const { RedisService } = require('./redis.service');
const { createMockRedis } = require('../../tests/testSetup');

describe('RedisService', () => {
  test('stores, retrieves, deletes, and pattern-invalidates keys when available', async () => {
    const service = new RedisService();
    const mockClient = createMockRedis();
    service.setClient(mockClient, true);

    expect(service.getStatus()).toBe('connected');

    const stored = await service.set('notes:u1:abc', { items: [1, 2] }, 60);
    expect(stored).toBe(true);

    const retrieved = await service.get('notes:u1:abc');
    expect(retrieved).toEqual({ items: [1, 2] });

    await service.set('notes:u1:def', { items: [3] }, 60);
    await service.delByPattern('notes:u1:*');
    expect(await service.get('notes:u1:abc')).toBeNull();
    expect(await service.get('notes:u1:def')).toBeNull();

    await service.disconnect();
    expect(service.getStatus()).toBe('unavailable');
  });

  test('falls back gracefully without throwing when Redis is unavailable or throws', async () => {
    const service = new RedisService();
    const brokenClient = {
      status: 'reconnecting',
      get: jest.fn().mockRejectedValue(new Error('Connection refused')),
      set: jest.fn().mockRejectedValue(new Error('Connection refused')),
      del: jest.fn().mockRejectedValue(new Error('Connection refused')),
      keys: jest.fn().mockRejectedValue(new Error('Connection refused')),
    };

    service.setClient(brokenClient, true);

    expect(await service.get('key')).toBeNull();
    expect(service.isAvailable).toBe(false);
    expect(await service.set('key', { a: 1 })).toBe(false);
    expect(await service.del('key')).toBe(false);
    expect(await service.delByPattern('key:*')).toBe(false);
  });
});

