---
name: blipout-db
description: >
  BlipOut database skill for schema work, migrations, and SQL queries. Use this skill
  whenever the user wants to create or modify a database migration, change the schema,
  write a SQL query, debug a database issue, check what columns a table has, understand
  the current DB structure, or inspect database state for BlipOut. Trigger on phrases like
  "add a column", "create a migration", "write a query", "what does the schema look like",
  "DB issue", "query isn't working", "add table", "drop column", "check the database",
  "migration", or any mention of PostgreSQL, tables, or BlipOut data models. Also use when
  the user is debugging an API error that looks data-related.
---

# BlipOut DB Skill

## Stack context

- PostgreSQL on VPS (`DATABASE_URL` in `server/.env`)
- Migration files: `/Users/saifm/Developer/BlipOut/db/migrations/`
- Runner: `npm run server:migrate` (runs `server/scripts/run-migrations.js`)
- Service layer pattern: `server/src/services/` → `server/src/db/` (query helpers)
- Always use parameterized queries — never string interpolation

## Step 1 — Understand what schema exists

Before writing any migration or query, read the existing migration files to understand the current schema. Don't assume column names:

```bash
ls /Users/saifm/Developer/BlipOut/db/migrations/
```

Then read the relevant ones (grep for table names first to avoid reading everything):

```bash
grep -l "table_name" /Users/saifm/Developer/BlipOut/db/migrations/*.sql
```

## Step 2 — New migration

### Naming convention

Check the latest file number and increment:
```bash
ls /Users/saifm/Developer/BlipOut/db/migrations/ | sort | tail -3
```

Name format: `NNN_short_description.sql` (e.g., `042_add_rider_notes_to_orders.sql`)

### Template

```sql
-- Migration NNN: short description
-- Created: YYYY-MM-DD

BEGIN;

-- your DDL here

COMMIT;
```

Always wrap in a transaction. For adding columns, use `IF NOT EXISTS` where supported.

### Destructive DDL — hard stop

If the migration involves any of the following, **stop and warn the user before writing**:

- `DROP TABLE`
- `DROP COLUMN`
- `TRUNCATE`
- `ALTER COLUMN` that changes type with potential data loss
- Removing a foreign key or unique constraint that may be relied on

Show the user exactly what data will be lost and ask for explicit confirmation.

### After creating the migration file

Tell the user:
> "Migration file created at `db/migrations/NNN_name.sql`. Run `npm run server:migrate` to apply it. For production, connect through the current VPS SSH host alias configured on the operator machine; never store a raw host or credential in this repository."

## Step 3 — Query help

### Always use parameterized queries

**Wrong (never do this):**
```js
db.query(`SELECT * FROM orders WHERE id = '${orderId}'`)
```

**Right:**
```js
db.query('SELECT * FROM orders WHERE id = $1', [orderId])
```

### Match the existing service layer pattern

Look at an existing service file for the pattern before writing new queries. For example:
```bash
grep -n "db.query\|pool.query" /Users/saifm/Developer/BlipOut/server/src/services/*.js | head -20
```

### For debugging a broken query

1. Ask for the error message if not given
2. Check the table structure via recent migrations
3. Check if parameterization is correct ($1, $2 style for pg)
4. Check JOIN conditions and aliasing
5. Suggest adding a `EXPLAIN ANALYZE` prefix to find slow paths

## Step 4 — Schema questions

When the user asks "what columns does X have" or "what does the orders table look like":

1. Read migration files that CREATE or ALTER the relevant table
2. Build a summary of current columns with types
3. Note any important constraints (FK, unique, not null)

Present it as a clean table:

| Column | Type | Notes |
|---|---|---|
| id | UUID | PK |
| ... | ... | ... |

## Rules

- Parameterized queries only — no string interpolation, ever
- Transactions for all DDL
- Warn before destructive changes — don't just write them
- Never connect directly to the production DB from local without the user asking
- If the user asks to run a query on prod, remind them to back up first for anything mutating
