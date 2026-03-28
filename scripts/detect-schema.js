'use strict';
/**
 * detect-schema.js
 * Connects to harisree_db and prints:
 *   1. All columns + data types of `passtestdata`
 *   2. Row count
 *   3. A sample of 5 rows so you can identify which column holds the serial number
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const pool = require('../src/db');

async function detectSchema() {
  try {
    console.log('\n=== Connecting to MySQL ===');
    const conn = await pool.getConnection();
    console.log(`Connected to ${process.env.DB_HOST}:${process.env.DB_PORT} / ${process.env.DB_NAME}\n`);

    // 1. Table columns
    const [columns] = await conn.query(`
      SELECT
        COLUMN_NAME       AS column_name,
        ORDINAL_POSITION  AS position,
        DATA_TYPE         AS data_type,
        COLUMN_TYPE       AS column_type,
        IS_NULLABLE       AS nullable,
        COLUMN_KEY        AS \`key\`,
        COLUMN_DEFAULT    AS default_value,
        EXTRA             AS extra,
        COLUMN_COMMENT    AS comment
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
      ORDER BY ORDINAL_POSITION
    `, [process.env.DB_NAME, 'passtestdata']);

    console.log('=== Table Structure: passtestdata ===');
    console.table(columns);

    // 2. Row count
    const [[{ total }]] = await conn.query(
      'SELECT COUNT(*) AS total FROM `passtestdata`'
    );
    console.log(`\nTotal rows in passtestdata: ${total}\n`);

    // 3. Sample rows
    const [rows] = await conn.query('SELECT * FROM `passtestdata` LIMIT 5');
    console.log('=== Sample Rows (first 5) ===');
    console.table(rows);

    // 4. Index info
    const [indexes] = await conn.query('SHOW INDEX FROM `passtestdata`');
    console.log('\n=== Indexes ===');
    console.table(indexes.map(i => ({
      key_name: i.Key_name,
      column: i.Column_name,
      unique: i.Non_unique === 0 ? 'YES' : 'NO',
      type: i.Index_type,
    })));

    conn.release();
    console.log('\nSchema detection complete.\n');
  } catch (err) {
    console.error('Error during schema detection:', err.message);
  } finally {
    await pool.end();
  }
}

detectSchema();
