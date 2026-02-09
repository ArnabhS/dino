/**
 * Run migrations and seed. Usage: node scripts/migrate.js
 */
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

const pool = new Pool({ connectionString: databaseUrl });

async function runFile(filename) {
  const filepath = path.join(__dirname, '..', filename);
  const sql = fs.readFileSync(filepath, 'utf8');
  await pool.query(sql);
  console.log('Ran:', filename);
}

async function main() {
  try {
    await runFile('migrations/001_initial_schema.sql');
    await runFile('seeds/seed.sql');
    console.log('Done.');
  } catch (err) {
    console.error(err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
