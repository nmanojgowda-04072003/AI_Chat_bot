import { defineConfig } from 'vitest/config';
import 'dotenv/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    fileParallelism: false, // one shared test database
    testTimeout: 20_000,
    hookTimeout: 20_000,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5433/support_desk_test',
      JWT_SECRET: 'test-secret-test-secret-test-secret-123',
      FRONTEND_ORIGIN: 'http://localhost:5175',
      AI_PROVIDER: 'mock',
      AI_TIMEOUT_MS: '300',
      LOG_LEVEL: 'silent',
    },
  },
});


