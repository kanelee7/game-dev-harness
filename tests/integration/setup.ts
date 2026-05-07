// Redirect DATABASE_URL to the test database for all integration tests.
// dotenv/config is loaded first via vitest.config.ts setupFiles, so DATABASE_URL_TEST is already set.
if (process.env.DATABASE_URL_TEST) {
  process.env.DATABASE_URL = process.env.DATABASE_URL_TEST
}
