'use strict';
require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const express = require('express');
const pool = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const TABLE = 'passtestdata';
const SERIAL_COL = 'SerialNo';

// ── Helpers ───────────────────────────────────────────────────────────────────

function ok(res, data, meta = {}) {
  res.json({ success: true, ...meta, data });
}

function notFound(res, msg) {
  res.status(404).json({ success: false, message: msg, data: null });
}

function fail(res, err) {
  console.error(err);
  res.status(500).json({ success: false, message: err.message });
}

// ── Routes ────────────────────────────────────────────────────────────────────

/**
 * GET /health
 * DB connectivity check.
 */
app.get('/health', async (_req, res) => {
  try {
    const conn = await pool.getConnection();
    conn.release();
    res.json({ success: true, db: 'connected', schema: process.env.DB_NAME });
  } catch (err) {
    res.status(503).json({ success: false, db: 'disconnected', message: err.message });
  }
});

/**
 * GET /api/machines
 * List machines with optional filters and pagination.
 *
 * Query params:
 *   page       (default 1)
 *   limit      (default 20, max 100)
 *   model      – filter by m_model (partial, case-insensitive)
 *   customer   – filter by Customer (partial, case-insensitive)
 *   result     – filter by pass_reject ('Pass' | 'Reject')
 *   product    – filter by product_code
 */
app.get('/api/machines', async (req, res) => {
  try {
    const page  = Math.max(1, parseInt(req.query.page)  || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];

    if (req.query.model) {
      where.push('m_model LIKE ?');
      params.push(`%${req.query.model}%`);
    }
    if (req.query.customer) {
      where.push('Customer LIKE ?');
      params.push(`%${req.query.customer}%`);
    }
    if (req.query.result) {
      where.push('pass_reject = ?');
      params.push(req.query.result);
    }
    if (req.query.product) {
      where.push('product_code = ?');
      params.push(req.query.product);
    }

    const whereSQL = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total FROM \`${TABLE}\` ${whereSQL}`,
      params
    );

    const [rows] = await pool.query(
      `SELECT * FROM \`${TABLE}\` ${whereSQL} ORDER BY ID DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    ok(res, rows, {
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    fail(res, err);
  }
});

/**
 * GET /api/machines/:serialNo
 * Full details for a single machine by SerialNo.
 */
app.get('/api/machines/:serialNo', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM \`${TABLE}\` WHERE \`${SERIAL_COL}\` = ?`,
      [req.params.serialNo]
    );
    if (rows.length === 0) return notFound(res, `No machine found for serial: ${req.params.serialNo}`);
    ok(res, rows.length === 1 ? rows[0] : rows, { count: rows.length });
  } catch (err) {
    fail(res, err);
  }
});

/**
 * GET /api/machines/:serialNo/summary
 * Condensed view: identity + customer + test result only.
 */
app.get('/api/machines/:serialNo/summary', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         \`${SERIAL_COL}\` AS serial_no,
         m_model, m_version, m_build, product_code,
         pass_reject AS test_result,
         datetime AS tested_at,
         inspected_by,
         Customer AS customer, Address1, Address2,
         InvNo AS invoice_no, InvDate AS invoice_date,
         WARRANTY AS warranty_months
       FROM \`${TABLE}\` WHERE \`${SERIAL_COL}\` = ?`,
      [req.params.serialNo]
    );
    if (rows.length === 0) return notFound(res, `No machine found for serial: ${req.params.serialNo}`);
    ok(res, rows.length === 1 ? rows[0] : rows);
  } catch (err) {
    fail(res, err);
  }
});

/**
 * GET /api/machines/:serialNo/components
 * Component serial numbers only (boards, pump, display, etc.).
 */
app.get('/api/machines/:serialNo/components', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         \`${SERIAL_COL}\` AS serial_no,
         m_ser_no, m_mb_no, m_sb_no, m_pump_no, m_232_no,
         m_dpst_no, bp_no, stirrer_no, printer_no, rfid_no,
         gsm_no, solarch_no, adapter_no, battery_no,
         display_no, keypad_no, solarpanel_no
       FROM \`${TABLE}\` WHERE \`${SERIAL_COL}\` = ?`,
      [req.params.serialNo]
    );
    if (rows.length === 0) return notFound(res, `No machine found for serial: ${req.params.serialNo}`);
    ok(res, rows.length === 1 ? rows[0] : rows);
  } catch (err) {
    fail(res, err);
  }
});

/**
 * GET /api/machines/:serialNo/calibration
 * Calibration and configuration parameters.
 */
app.get('/api/machines/:serialNo/calibration', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT
         \`${SERIAL_COL}\` AS serial_no,
         clr_constant_1, clr_constant_2,
         output_format, single_continious_data, auto_channel_enable,
         daily_clean_count, weekly_clean_count, auto_clean_count, idle_clean_time,
         setup_password, calibration_password, engineering_password
       FROM \`${TABLE}\` WHERE \`${SERIAL_COL}\` = ?`,
      [req.params.serialNo]
    );
    if (rows.length === 0) return notFound(res, `No machine found for serial: ${req.params.serialNo}`);
    ok(res, rows.length === 1 ? rows[0] : rows);
  } catch (err) {
    fail(res, err);
  }
});

/**
 * GET /api/schema
 * Returns the live column metadata for passtestdata.
 */
app.get('/api/schema', async (_req, res) => {
  try {
    const [columns] = await pool.query(
      `SELECT COLUMN_NAME AS name, ORDINAL_POSITION AS position,
              DATA_TYPE AS type, IS_NULLABLE AS nullable, COLUMN_KEY AS \`key\`
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
       ORDER BY ORDINAL_POSITION`,
      [process.env.DB_NAME, TABLE]
    );
    const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM \`${TABLE}\``);
    ok(res, columns, { table: TABLE, total_rows: total });
  } catch (err) {
    fail(res, err);
  }
});

// ── 404 catch-all ─────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Endpoint not found',
    available_endpoints: [
      'GET /health',
      'GET /api/schema',
      'GET /api/machines?page&limit&model&customer&result&product',
      'GET /api/machines/:serialNo',
      'GET /api/machines/:serialNo/summary',
      'GET /api/machines/:serialNo/components',
      'GET /api/machines/:serialNo/calibration',
    ],
  });
});

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Machine Detector API running on http://localhost:${PORT}`);
  console.log('Endpoints:');
  console.log(`  GET /health`);
  console.log(`  GET /api/schema`);
  console.log(`  GET /api/machines`);
  console.log(`  GET /api/machines/:serialNo`);
  console.log(`  GET /api/machines/:serialNo/summary`);
  console.log(`  GET /api/machines/:serialNo/components`);
  console.log(`  GET /api/machines/:serialNo/calibration`);
});
