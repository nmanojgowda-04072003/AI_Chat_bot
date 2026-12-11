// Runs migrations against TEST_DATABASE_URL (used by `npm test`).
require('dotenv').config();
const { execSync } = require('child_process');
const url = process.env.TEST_DATABASE_URL;
if (!url) { console.error('TEST_DATABASE_URL is not set'); process.exit(1); }
execSync('npx node-pg-migrate -m src/db/migrations up', {
  stdio: 'inherit',
  env: { ...process.env, DATABASE_URL: url },
});
