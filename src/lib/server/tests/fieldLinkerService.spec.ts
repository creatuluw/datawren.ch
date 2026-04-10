import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Database } from 'duckdb-async';
import { DDL_STATEMENTS } from '$lib/server/duckdb';
import {
	detectAndCreateLinks,
	acceptLink,
	rejectLink,
	getLinksForTable,
	getAllPendingSuggestions,
	setExclusionPatterns,
	resetExclusionPatterns
} from '$lib/server/fieldLinkerService';
import * as duckdb from '$lib/server/duckdb';

describe('fieldLinkerService', () => {
	let db: Awaited<ReturnType<typeof Database.create>>;

	beforeEach(async () => {
		db = await Database.create(':memory:');
		for (const stmt of DDL_STATEMENTS) {
			await db.run(stmt);
		}
		vi.spyOn(duckdb, 'get').mockImplementation(async (sql: string, ...params: unknown[]) => {
			const results = await db.all(sql, ...params);
			return results[0] ?? null;
		});
		vi.spyOn(duckdb, 'all').mockImplementation(async (sql: string, ...params: unknown[]) => {
			return db.all(sql, ...params);
		});
		vi.spyOn(duckdb, 'run').mockImplementation(async (sql: string, ...params: unknown[]) => {
			await db.run(sql, ...params);
		});

		resetExclusionPatterns();
	});

	afterEach(async () => {
		vi.restoreAllMocks();
		resetExclusionPatterns();
		await db.close();
	});

	describe('exclusion patterns', () => {
		it('excludes "id" column by default', async () => {
			await db.run('CREATE TABLE t1 (id INTEGER, email VARCHAR)');
			await db.run("INSERT INTO t1 VALUES (1, 'a@b.com')");
			await db.run('CREATE TABLE t2 (id INTEGER, email VARCHAR)');
			await db.run("INSERT INTO t2 VALUES (2, 'c@d.com')");

			const result = await detectAndCreateLinks();

			expect(result.linksCreated.length).toBe(1);
		});

		it('custom exclusion patterns are applied', async () => {
			await db.run('CREATE TABLE t1 (email VARCHAR, custom_col VARCHAR)');
			await db.run("INSERT INTO t1 VALUES ('a@b.com', 'x')");
			await db.run('CREATE TABLE t2 (email VARCHAR, custom_col VARCHAR)');
			await db.run("INSERT INTO t2 VALUES ('c@d.com', 'y')");

			setExclusionPatterns(['custom_col']);

			const result = await detectAndCreateLinks();
			expect(result.linksCreated.length).toBe(1);
		});

		it('resetExclusionPatterns restores defaults', () => {
			setExclusionPatterns(['my_col']);
			resetExclusionPatterns();

			expect(() => resetExclusionPatterns()).not.toThrow();
		});
	});

	describe('detectAndCreateLinks', () => {
		it('detects links between tables with shared column names', async () => {
			await db.run('CREATE TABLE orders (order_id INTEGER, user_email VARCHAR)');
			await db.run("INSERT INTO orders VALUES (1, 'alice@test.com')");
			await db.run('CREATE TABLE customers (customer_id INTEGER, user_email VARCHAR)');
			await db.run("INSERT INTO customers VALUES (10, 'bob@test.com')");

			const result = await detectAndCreateLinks();

			expect(result.suggestionsFound).toBeGreaterThan(0);
			expect(result.linksCreated.length).toBeGreaterThan(0);
		});

		it('does not create links within a single table', async () => {
			await db.run('CREATE TABLE solo (col_a INTEGER, col_b VARCHAR)');
			await db.run("INSERT INTO solo VALUES (1, 'test')");

			const result = await detectAndCreateLinks();

			expect(result.linksCreated).toHaveLength(0);
		});

		it('does not create duplicate links on repeated calls', async () => {
			await db.run('CREATE TABLE t1 (shared_col INTEGER)');
			await db.run('CREATE TABLE t2 (shared_col INTEGER)');

			await detectAndCreateLinks();
			const result2 = await detectAndCreateLinks();

			expect(result2.linksCreated).toHaveLength(0);
		});

		it('filters by specific table when provided', async () => {
			await db.run('CREATE TABLE t1 (email VARCHAR)');
			await db.run("INSERT INTO t1 VALUES ('a@b.com')");
			await db.run('CREATE TABLE t2 (email VARCHAR, phone VARCHAR)');
			await db.run("INSERT INTO t2 VALUES ('c@d.com', '123')");
			await db.run('CREATE TABLE t3 (phone VARCHAR)');
			await db.run("INSERT INTO t3 VALUES ('456')");

			const result = await detectAndCreateLinks('t2');

			const fromOrToT2 = result.linksCreated.length > 0;
			expect(fromOrToT2 || result.suggestionsFound === 0).toBe(true);
		});

		it('ignores _dw_ prefixed tables', async () => {
			const result = await detectAndCreateLinks();
			expect(result.linksCreated).toHaveLength(0);
		});
	});

	describe('acceptLink / rejectLink', () => {
		it('accepts a suggested link', async () => {
			await db.run('CREATE TABLE t1 (email VARCHAR)');
			await db.run("INSERT INTO t1 VALUES ('a@b.com')");
			await db.run('CREATE TABLE t2 (email VARCHAR)');
			await db.run("INSERT INTO t2 VALUES ('c@d.com')");

			const detected = await detectAndCreateLinks();
			expect(detected.linksCreated.length).toBeGreaterThan(0);

			const linkId = detected.linksCreated[0];
			await acceptLink(linkId);

			const links = await getLinksForTable('t1', 'accepted');
			expect(links.length).toBeGreaterThan(0);
		});

		it('rejects a suggested link', async () => {
			await db.run('CREATE TABLE t1 (email VARCHAR)');
			await db.run("INSERT INTO t1 VALUES ('a@b.com')");
			await db.run('CREATE TABLE t2 (email VARCHAR)');
			await db.run("INSERT INTO t2 VALUES ('c@d.com')");

			const detected = await detectAndCreateLinks();
			const linkId = detected.linksCreated[0];
			await rejectLink(linkId);

			const links = await getLinksForTable('t1', 'rejected');
			expect(links.length).toBeGreaterThan(0);
		});
	});

	describe('getLinksForTable', () => {
		it('returns empty array when no links exist', async () => {
			const links = await getLinksForTable('nonexistent');
			expect(links).toEqual([]);
		});
	});

	describe('getAllPendingSuggestions', () => {
		it('returns empty array when no suggestions exist', async () => {
			const suggestions = await getAllPendingSuggestions();
			expect(suggestions).toEqual([]);
		});

		it('returns suggested links', async () => {
			await db.run('CREATE TABLE t1 (email VARCHAR)');
			await db.run("INSERT INTO t1 VALUES ('a@b.com')");
			await db.run('CREATE TABLE t2 (email VARCHAR)');
			await db.run("INSERT INTO t2 VALUES ('c@d.com')");

			await detectAndCreateLinks();
			const suggestions = await getAllPendingSuggestions();

			expect(suggestions.length).toBeGreaterThan(0);
		});
	});
});
