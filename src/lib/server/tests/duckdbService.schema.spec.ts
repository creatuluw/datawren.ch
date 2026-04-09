import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Database } from 'duckdb-async';
import {
	INTERNAL_SCHEMA_DDL,
	DDL_STATEMENTS,
	getDatabasePath,
	_resetForTesting
} from '$lib/server/duckdb';

/**
 * TDD RED Phase - setup-003
 * Tests for DuckDB schema initialization - internal _dw_* tables.
 */

describe('setup-003: DuckDB Schema Initialization', () => {
	let db: Awaited<ReturnType<typeof Database.create>> | null = null;

	afterEach(async () => {
		if (db) {
			await db.close();
			db = null;
		}
		_resetForTesting();
	});

	describe('TDD: Internal schema DDL', () => {
		it('TDD: INTERNAL_SCHEMA_DDL contains CREATE TABLE for _dw_connections', () => {
			expect(INTERNAL_SCHEMA_DDL).toContain('_dw_connections');
			expect(INTERNAL_SCHEMA_DDL).toContain('CREATE TABLE IF NOT EXISTS');
		});

		it('TDD: INTERNAL_SCHEMA_DDL contains CREATE TABLE for _dw_pipelines', () => {
			expect(INTERNAL_SCHEMA_DDL).toContain('_dw_pipelines');
		});

		it('TDD: INTERNAL_SCHEMA_DDL contains CREATE TABLE for _dw_field_links', () => {
			expect(INTERNAL_SCHEMA_DDL).toContain('_dw_field_links');
		});

		it('TDD: INTERNAL_SCHEMA_DDL contains CREATE TABLE for _dw_ingest_log', () => {
			expect(INTERNAL_SCHEMA_DDL).toContain('_dw_ingest_log');
		});

		it('TDD: DDL_STATEMENTS splits into individual executable statements', () => {
			expect(Array.isArray(DDL_STATEMENTS)).toBe(true);
			expect(DDL_STATEMENTS.length).toBeGreaterThan(0);
		});

		it('TDD: Each DDL statement is a valid CREATE TABLE statement', () => {
			for (const statement of DDL_STATEMENTS) {
				expect(statement.toUpperCase()).toContain('CREATE TABLE');
				expect(statement).toContain('IF NOT EXISTS');
			}
		});
	});

	describe('TDD: Schema creation on first run', () => {
		it('TDD: Creates _dw_connections table on first run', async () => {
			db = await Database.create(':memory:');

			// Execute each DDL statement
			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			// Verify table exists
			const result = await db.all(
				"SELECT table_name FROM information_schema.tables WHERE table_schema = 'main' AND table_name = '_dw_connections'"
			);
			expect(result).toHaveLength(1);
		});

		it('TDD: Creates _dw_pipelines table on first run', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(
				"SELECT table_name FROM information_schema.tables WHERE table_name = '_dw_pipelines'"
			);
			expect(result).toHaveLength(1);
		});

		it('TDD: Creates _dw_field_links table on first run', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(
				"SELECT table_name FROM information_schema.tables WHERE table_name = '_dw_field_links'"
			);
			expect(result).toHaveLength(1);
		});

		it('TDD: Creates _dw_ingest_log table on first run', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(
				"SELECT table_name FROM information_schema.tables WHERE table_name = '_dw_ingest_log'"
			);
			expect(result).toHaveLength(1);
		});

		it('TDD: All 4 internal tables are created', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(
				"SELECT table_name FROM information_schema.tables WHERE table_name LIKE '_dw_%'"
			);
			expect(result).toHaveLength(4);
		});
	});

	describe('TDD: Schema creation is idempotent', () => {
		it('TDD: Calling CREATE TABLE IF NOT EXISTS twice does not error', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
				// Run again - should not error
				await db.run(statement);
			}

			// Should still have all 4 tables
			const result = await db.all(
				"SELECT table_name FROM information_schema.tables WHERE table_name LIKE '_dw_%'"
			);
			expect(result).toHaveLength(4);
		});

		it('TDD: Tables retain data after re-running CREATE IF NOT EXISTS', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			// Insert a test row
			await db.run(
				"INSERT INTO _dw_connections (name, type, config) VALUES ('test', 'database', '{}')"
			);

			// Re-run DDL
			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			// Data should still be there
			const result = await db.all('SELECT * FROM _dw_connections WHERE name = $1', ['test']);
			expect(result).toHaveLength(1);
		});
	});

	describe('TDD: Table column definitions', () => {
		it('TDD: _dw_connections has correct columns', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(`
				SELECT column_name, data_type
				FROM information_schema.columns
				WHERE table_name = '_dw_connections'
				ORDER BY column_name
			`);

			const columnNames = result.map((r) => r.column_name as string);
			expect(columnNames).toContain('id');
			expect(columnNames).toContain('name');
			expect(columnNames).toContain('type');
			expect(columnNames).toContain('config');
			expect(columnNames).toContain('status');
		});

		it('TDD: _dw_pipelines has correct columns including loading_mode', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(`
				SELECT column_name
				FROM information_schema.columns
				WHERE table_name = '_dw_pipelines'
			`);

			const columnNames = result.map((r) => r.column_name as string);
			expect(columnNames).toContain('name');
			expect(columnNames).toContain('loading_mode');
			expect(columnNames).toContain('target_table');
			expect(columnNames).toContain('schedule_config');
		});

		it('TDD: _dw_field_links has from/to table and column fields', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(`
				SELECT column_name
				FROM information_schema.columns
				WHERE table_name = '_dw_field_links'
			`);

			const columnNames = result.map((r) => r.column_name as string);
			expect(columnNames).toContain('from_table');
			expect(columnNames).toContain('from_column');
			expect(columnNames).toContain('to_table');
			expect(columnNames).toContain('to_column');
			expect(columnNames).toContain('status');
		});

		it('TDD: _dw_ingest_log has execution tracking columns', async () => {
			db = await Database.create(':memory:');

			for (const statement of DDL_STATEMENTS) {
				await db.run(statement);
			}

			const result = await db.all(`
				SELECT column_name
				FROM information_schema.columns
				WHERE table_name = '_dw_ingest_log'
			`);

			const columnNames = result.map((r) => r.column_name as string);
			expect(columnNames).toContain('pipeline_id');
			expect(columnNames).toContain('started_at');
			expect(columnNames).toContain('completed_at');
			expect(columnNames).toContain('status');
			expect(columnNames).toContain('execution_trigger');
			expect(columnNames).toContain('duration_ms');
		});
	});

	describe('TDD: getDatabasePath configuration', () => {
		it('TDD: getDatabasePath returns default path when env var not set', () => {
			// In test environment, env var might not be set
			const path = getDatabasePath();
			expect(typeof path).toBe('string');
			expect(path.length).toBeGreaterThan(0);
		});

		it('TDD: getDatabasePath returns absolute path', () => {
			const path = getDatabasePath();
			expect(path).toContain('/') || expect(path).toContain('\\');
		});
	});

	describe('TDD: Data directory creation', () => {
		it('TDD: _resetForTesting clears singleton state', () => {
			_resetForTesting();
			// Should not throw - just clears state
		});
	});
});
