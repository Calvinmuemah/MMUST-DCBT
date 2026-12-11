process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.TEST_DATABASE_URL ||
  'postgresql://most_dcbt_user:most_dcbt_dev_password@localhost:5433/most_dcbt_portal';
process.env.DB_SSL = 'false';
