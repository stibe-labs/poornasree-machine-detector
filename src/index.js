'use strict';
/**
 * index.js — interactive REPL for machine lookups
 * Usage: node src/index.js
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const readline = require('readline');
const pool = require('./db');

const SERIAL_COLUMN = 'SerialNo'; // confirmed from detect-schema output

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function ask(q) {
  return new Promise(resolve => rl.question(q, resolve));
}

async function findMachine(conn, serial) {
  const [rows] = await conn.query(
    `SELECT * FROM \`passtestdata\` WHERE \`${SERIAL_COLUMN}\` = ?`,
    [serial]
  );
  return rows;
}

async function main() {
  let conn;
  try {
    conn = await pool.getConnection();
    console.log(`\nConnected to ${process.env.DB_HOST} / ${process.env.DB_NAME}`);
    console.log('Machine Detector — type "exit" to quit\n');

    while (true) {
      const serial = (await ask('Enter serial number: ')).trim();
      if (!serial || serial.toLowerCase() === 'exit') break;

      try {
        const rows = await findMachine(conn, serial);
        const result = rows.length === 0
          ? { serial_number: serial, found: false, data: null }
          : { serial_number: serial, found: true, count: rows.length, data: rows.length === 1 ? rows[0] : rows };
        console.log(JSON.stringify(result, null, 2));
      } catch (e) {
        console.error('  Query error:', e.message);
      }
    }
  } catch (err) {
    console.error('Connection error:', err.message);
  } finally {
    if (conn) conn.release();
    await pool.end();
    rl.close();
    console.log('Goodbye.');
  }
}

main();
