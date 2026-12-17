import Redis from 'ioredis';

// Each grant uses a single Redis key. Compare-and-swap prevents simultaneous
// code exchanges / refreshes from issuing two pairs, or undoing revocation.
export interface OAuthStore {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, ttl?: number): Promise<void>;
  replace(key: string, previous: string, next: string | null, ttl: number): Promise<boolean>;
}

export function redisStore(redis: Redis): OAuthStore {
  return {
    get: key => redis.get(key),
    async put(key, value, ttl) {
      if (ttl) await redis.set(key, value, 'EX', ttl);
      else await redis.set(key, value);
    },
    async replace(key, previous, next, ttl) {
      const result = await redis.eval(`
        if redis.call('GET', KEYS[1]) ~= ARGV[1] then return 0 end
        if ARGV[2] == '' then return redis.call('DEL', KEYS[1]) end
        redis.call('SET', KEYS[1], ARGV[2], 'EX', ARGV[3])
        return 1
      `, 1, key, previous, next ?? '', ttl);
      return result === 1;
    },
  };
}
