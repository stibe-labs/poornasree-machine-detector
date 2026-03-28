'use strict';
/**
 * lookup.js
 * Usage: node src/lookup.js <serial_number>
 *
 * Searches `passtestdata` for a machine matching the given serial number.
 * Run `npm run detect-schema` first to identify the exact serial number column name,
 * then update SERIAL_COLUMN below if it differs.
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const pool = require('./db');

// Serial number column confirmed from detect-schema output
const SERIAL_COLUMN = 'SerialNo';

async function lookupMachine(serialNumber) {
  let conn;
  try {
    conn = await pool.getConnection();

    // Verify the column exists; fall back gracefully
    const [cols] = await conn.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'passtestdata' AND COLUMN_NAME = ?
    `, [process.env.DB_NAME, SERIAL_COLUMN]);

    if (cols.length === 0) {
      console.error(
        `Column '${SERIAL_COLUMN}' not found in passtestdata.\n` +
        `Run "npm run detect-schema" to see available columns, then update SERIAL_COLUMN in src/lookup.js.`
      );
      return;
    }

    const [rows] = await conn.query(
      `SELECT * FROM \`passtestdata\` WHERE \`${SERIAL_COLUMN}\` = ?`,
      [serialNumber]
    );

    if (rows.length === 0) {
      console.log(JSON.stringify({ serial_number: serialNumber, found: false, data: null }, null, 2));
      return;
    }

    const result = {
      serial_number: serialNumber,
      found: true,
      count: rows.length,
      data: rows.length === 1 ? rows[0] : rows,
    };
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error('Lookup error:', err.message);
  } finally {
    if (conn) conn.release();
    await pool.end();
  }
}

const serial = process.argv[2];
if (!serial) {
  console.error('Usage: node src/lookup.js <serial_number>');
  process.exit(1);
}

lookupMachine(serial.trim());
