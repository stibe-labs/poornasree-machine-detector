# Machine Detector

Node.js CLI tool to lookup machine details from `harisree_db.passtestdata` by serial number.

## Setup

```bash
cd machine-detector
npm install
```

## Step 1 — Detect table structure

Run this first to inspect the table columns, row count, sample data, and indexes:

```bash
npm run detect-schema
```

After running it, check the output and note the **exact column name** that holds the serial number.  
If it differs from `serial_number`, update `SERIAL_COLUMN` in both `src/lookup.js` and `src/index.js`.

## Step 2 — Lookup a machine by serial number

**One-shot query:**
```bash
node src/lookup.js <serial_number>
```

**Interactive REPL (enter multiple serials):**
```bash
npm start
```

## File Structure

```
machine-detector/
├── .env                      ← DB credentials (never commit this)
├── .gitignore
├── package.json
├── scripts/
│   └── detect-schema.js      ← Prints full table structure + sample rows
└── src/
    ├── db.js                 ← MySQL connection pool
    ├── index.js              ← Interactive REPL
    └── lookup.js             ← Single serial number lookup (CLI arg)
```
