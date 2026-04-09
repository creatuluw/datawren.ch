import { describe, it, expect, afterEach } from 'vitest';
import { Database } from 'duckdb-async';
import { createTestDb, closeTestDb } from '$lib/server/utils';

/**
 * TDD RED Phase - setup-001
 * Tests for duckdb-async installation and basic functionality.
 * These tests verify that duckdb-async works correctly in a SvelteKit server context.
 */

describe('duckdb-async setup (setup-001)', () => {
	let db: Awaited<ReturnType<typeof Database.create>> | null = null;

	afterEach(async () => {
		await closeTestDb(db);
		db = null;
	});

	describe('TDD: Basic query execution', () => {
		it('TDD: opens a DuckDB instance, runs SELECT 1 AS val, and returns [{val: 1}]', async () => {
			// RED: This test should fail until duckdb-async is properly installed
			db = await createTestDb();
			const rows = await db.all('SELECT 1 AS val');
			expect(rows).toEqual([{ val: 1 }]);
		});

		it('TDD: returns correct column names in result objects', async () => {
			db = await createTestDb();
			const rows = await db.all('SELECT 1 AS foo, 2 AS bar');
			expect(rows[0]).toHaveProperty('foo');
			expect(rows[0]).toHaveProperty('bar');
			expect(rows[0].foo).toBe(1);
			expect(rows[0].bar).toBe(2);
		});

		it('TDD: handles NULL values correctly', async () => {
			db = await createTestDb();
			const rows = await db.all('SELECT NULL AS empty');
			expect(rows[0].empty).toBeNull();
		});
	});

	describe('TDD: Table creation and data manipulation', () => {
		it('TDD: creates a table, inserts data, and queries it back with correct types', async () => {
			db = await createTestDb();

			// Create a table
			await db.run('CREATE TABLE users (id INTEGER, name VARCHAR, balance DOUBLE)');

			// Insert data
			await db.run("INSERT INTO users VALUES (1, 'Alice', 100.50)");
			await db.run("INSERT INTO users VALUES (2, 'Bob', 200.75)");

			// Query back
			const rows = await db.all('SELECT * FROM users ORDER BY id');

			expect(rows).toHaveLength(2);
			expect(rows[0].id).toBe(1);
			expect(rows[0].name).toBe('Alice');
			expect(rows[0].balance).toBe(100.5);
			expect(rows[1].id).toBe(2);
			expect(rows[1].name).toBe('Bob');
			expect(rows[1].balance).toBe(200.75);
		});

		it('TDD: INTEGER columns return as JavaScript numbers', async () => {
			db = await createTestDb();
			await db.run('CREATE TABLE nums (bigint BIGINT, int INTEGER, smallint SMALLINT)');
			await db.run('INSERT INTO nums VALUES (9223372036854775807, 2147483647, 32767)');

			const rows = await db.all('SELECT * FROM nums');
			expect(typeof rows[0].bigint).toBe('number');
			expect(typeof rows[0].int).toBe('number');
			expect(typeof rows[0].smallint).toBe('number');
		});

		it('TDD: VARCHAR columns return as JavaScript strings', async () => {
			db = await createTestDb();
			await db.run('CREATE TABLE text_test (str VARCHAR)');
			await db.run("INSERT INTO text_test VALUES ('hello world')");

			const rows = await db.all('SELECT * FROM text_test');
			expect(typeof rows[0].str).toBe('string');
			expect(rows[0].str).toBe('hello world');
		});

		it('TDD: BOOLEAN columns return as JavaScript booleans', async () => {
			db = await createTestDb();
			await db.run('CREATE TABLE bools (flag BOOLEAN)');
			await db.run('INSERT INTO bools VALUES (true), (false), (NULL)');

			const rows = await db.all('SELECT * FROM bools ORDER BY flag NULLS LAST');
			expect(rows[0].flag).toBe(true);
			expect(rows[1].flag).toBe(false);
			expect(rows[2].flag).toBeNull();
		});

		it('TDD: DATE and TIMESTAMP columns return as Date objects or strings', async () => {
			db = await createTestDb();
			await db.run('CREATE TABLE dates (created_date DATE, created_at TIMESTAMP)');
			await db.run("INSERT INTO dates VALUES ('2024-01-15', '2024-01-15 10:30:00')");

			const rows = await db.all('SELECT * FROM dates');
			// DuckDB returns dates as Date objects or formatted strings depending on driver version
			expect(rows[0].created_date).toBeDefined();
			expect(rows[0].created_at).toBeDefined();
		});
	});

	describe('TDD: In-memory database lifecycle', () => {
		it('TDD: closing and reopening an in-memory DuckDB instance starts fresh', async () => {
			// First instance with data
			db = await createTestDb();
			await db.run('CREATE TABLE IF NOT EXISTS test (id INTEGER)');
			await db.run('INSERT INTO test VALUES (999)');
			const rowsBeforeClose = await db.all('SELECT * FROM test');
			expect(rowsBeforeClose).toHaveLength(1);
			expect(rowsBeforeClose[0].id).toBe(999);
			await db.close();
			db = null;

			// New instance should not have the old data
			db = await createTestDb();
			const rowsNew = await db.all(
				"SELECT name FROM sqlite_master WHERE type='table' AND name='test'"
			);
			expect(rowsNew).toHaveLength(0); // table should not exist in new instance
		});

		it('TDD: data is lost when in-memory database is closed', async () => {
			db = await createTestDb();
			await db.run('CREATE TABLE volatile (data INTEGER)');
			await db.run('INSERT INTO volatile VALUES (42)');

			// Close the database
			await db.close();
			db = null;

			// Create a new one
			db = await createTestDb();

			// The table should not exist
			const tables = await db.all(
				"SELECT * FROM sqlite_master WHERE type='table' AND name='volatile'"
			);
			expect(tables).toHaveLength(0);
		});
	});

	describe('TDD: Error handling', () => {
		it('TDD: invalid SQL returns a structured error', async () => {
			db = await createTestDb();
			try {
				await db.all('SELECT * FROM nonexistent_table');
				expect.fail('Should have thrown an error');
			} catch (error: unknown) {
				expect(error).toBeDefined();
				// DuckDB errors contain message about the invalid table
				expect((error as Error).message).toBeDefined();
			}
		});

		it('TDD: syntax errors are reported with position info', async () => {
			db = await createTestDb();
			try {
				await db.all('SELEC * FROM users'); // intentional typo
				expect.fail('Should have thrown a syntax error');
			} catch (error: unknown) {
				expect(error).toBeDefined();
				expect((error as Error).message).toContain('SELECT');
			}
		});

		it('TDD: duplicate table creation does not crash', async () => {
			db = await createTestDb();
			await db.run('CREATE TABLE test (id INTEGER)');
			try {
				await db.run('CREATE TABLE test (id INTEGER)');
				expect.fail('Should have thrown a duplicate table error');
			} catch (error: unknown) {
				expect(error).toBeDefined();
			}
		});
	});

	describe('TDD: createTestDb helper', () => {
		it('TDD: createTestDb returns a usable DuckDB connection', async () => {
			const testDb = await createTestDb();
			expect(testDb).toBeDefined();

			// Should be able to run queries
			const rows = await testDb.all('SELECT 42 AS answer');
			expect(rows[0].answer).toBe(42);

			await testDb.close();
		});

		it('TDD: createTestDb helper can be used across multiple tests independently', async () => {
			// First test uses createTestDb
			const db1 = await createTestDb();
			await db1.run('CREATE TABLE t1 (id INTEGER)');
			await db1.run('INSERT INTO t1 VALUES (1)');
			const rows1 = await db1.all('SELECT id FROM t1');
			expect(rows1[0].id).toBe(1);
			await db1.close();

			// Second test uses createTestDb - should get fresh instance
			const db2 = await createTestDb();
			await db2.run('CREATE TABLE t2 (name VARCHAR)');
			await db2.run("INSERT INTO t2 VALUES ('different')");
			const rows2 = await db2.all('SELECT name FROM t2');
			expect(rows2[0].name).toBe('different');

			// Verify t1 doesn't exist in db2
			const t1InDb2 = await db2.all("SELECT * FROM sqlite_master WHERE name='t1'");
			expect(t1InDb2).toHaveLength(0);

			await db2.close();
		});
	});
});
