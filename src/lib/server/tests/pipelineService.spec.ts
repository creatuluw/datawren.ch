import { randomUUID } from 'crypto';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Database } from 'duckdb-async';
import { DDL_STATEMENTS } from '$lib/server/duckdb';
import {
	sanitizeTargetTableName,
	createPipeline,
	deletePipeline,
	getPipeline,
	listPipelines
} from '$lib/server/pipelineService';
import * as duckdb from '$lib/server/duckdb';

const CONN_ID = '11111111-1111-1111-1111-111111111111';

describe('pipelineService', () => {
	describe('sanitizeTargetTableName (pure function)', () => {
		it('lowercases the input', () => {
			expect(sanitizeTargetTableName('MyPipeline')).toBe('mypipeline');
		});

		it('replaces non-alphanumeric chars with underscores', () => {
			expect(sanitizeTargetTableName('my pipeline-v2')).toBe('my_pipeline_v2');
		});

		it('collapses multiple underscores into one', () => {
			expect(sanitizeTargetTableName('a---b   c')).toBe('a_b_c');
		});

		it('strips leading and trailing underscores', () => {
			expect(sanitizeTargetTableName('_my_pipeline_')).toBe('my_pipeline');
		});

		it('returns "pipeline" for empty or whitespace-only input', () => {
			expect(sanitizeTargetTableName('')).toBe('pipeline');
			expect(sanitizeTargetTableName('   ')).toBe('pipeline');
			expect(sanitizeTargetTableName('___')).toBe('pipeline');
		});

		it('truncates names longer than 64 characters', () => {
			const long = 'a'.repeat(100);
			expect(sanitizeTargetTableName(long).length).toBe(64);
		});

		it('preserves valid names unchanged', () => {
			expect(sanitizeTargetTableName('my_data_pipeline')).toBe('my_data_pipeline');
		});
	});

	describe('createPipeline (integration)', () => {
		let db: Awaited<ReturnType<typeof Database.create>>;

		beforeEach(async () => {
			db = await Database.create(':memory:');
			for (const stmt of DDL_STATEMENTS) {
				await db.run(stmt);
			}
			vi.spyOn(duckdb, 'getConnection').mockResolvedValue(db as any);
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

			await db.run(
				`INSERT INTO _dw_connections (id, name, type, config)
				 VALUES ('${CONN_ID}', 'TestConn', 'database', '{}')`
			);
		});

		afterEach(async () => {
			vi.restoreAllMocks();
			await db.close();
		});

		it('creates a pipeline with valid input', async () => {
			const result = await createPipeline({
				name: 'my_pipeline',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 1 AS x',
				loadingMode: 'on-demand'
			});

			expect(result.name).toBe('my_pipeline');
			expect(result.targetTable).toBe('my_pipeline');
			expect(result.id).toBeDefined();
			expect(result.webhookPath).toBeNull();
		});

		it('throws if name is empty', async () => {
			await expect(
				createPipeline({
					name: '',
					connectionId: CONN_ID as any,
					queryText: 'SELECT 1',
					loadingMode: 'on-demand'
				})
			).rejects.toThrow('Pipeline name is required');
		});

		it('throws if connectionId is missing', async () => {
			await expect(
				createPipeline({
					name: 'test',
					connectionId: '' as any,
					queryText: 'SELECT 1',
					loadingMode: 'on-demand'
				})
			).rejects.toThrow('Connection ID is required');
		});

		it('throws if queryText is empty', async () => {
			await expect(
				createPipeline({
					name: 'test',
					connectionId: CONN_ID as any,
					queryText: '   ',
					loadingMode: 'on-demand'
				})
			).rejects.toThrow('Query text is required');
		});

		it('throws for invalid loading mode', async () => {
			await expect(
				createPipeline({
					name: 'test',
					connectionId: CONN_ID as any,
					queryText: 'SELECT 1',
					loadingMode: 'invalid' as any
				})
			).rejects.toThrow('Invalid loading mode');
		});

		it('throws if connection does not exist', async () => {
			await expect(
				createPipeline({
					name: 'test',
					connectionId: '99999999-9999-9999-9999-999999999999' as any,
					queryText: 'SELECT 1',
					loadingMode: 'on-demand'
				})
			).rejects.toThrow('not found');
		});

		it('throws for duplicate pipeline name', async () => {
			await createPipeline({
				name: 'unique_test',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 1',
				loadingMode: 'on-demand'
			});

			await expect(
				createPipeline({
					name: 'unique_test',
					connectionId: CONN_ID as any,
					queryText: 'SELECT 2',
					loadingMode: 'on-demand'
				})
			).rejects.toThrow("Pipeline with name 'unique_test' already exists");
		});

		it('generates a webhookPath for event-driven mode', async () => {
			const result = await createPipeline({
				name: 'webhook_pipe',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 1',
				loadingMode: 'event-driven'
			});

			expect(result.webhookPath).toMatch(/^\/hooks\//);
		});
	});

	describe('deletePipeline (integration)', () => {
		let db: Awaited<ReturnType<typeof Database.create>>;

		beforeEach(async () => {
			db = await Database.create(':memory:');
			for (const stmt of DDL_STATEMENTS) {
				await db.run(stmt);
			}
			vi.spyOn(duckdb, 'getConnection').mockResolvedValue(db as any);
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

			await db.run(
				`INSERT INTO _dw_connections (id, name, type, config)
				 VALUES ('${CONN_ID}', 'TestConn', 'database', '{}')`
			);
		});

		afterEach(async () => {
			vi.restoreAllMocks();
			await db.close();
		});

		it('deletes an existing pipeline and its log entries', async () => {
			const created = await createPipeline({
				name: 'to_delete',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 1 AS x',
				loadingMode: 'on-demand'
			});

			await deletePipeline(created.id as any);

			const row = await db.all('SELECT * FROM _dw_pipelines WHERE id = $1', [created.id]);
			expect(row).toHaveLength(0);
		});

		it('throws if pipeline does not exist', async () => {
			await expect(deletePipeline('nonexistent-id' as any)).rejects.toThrow(
				"Pipeline 'nonexistent-id' not found"
			);
		});
	});

	describe('getPipeline and listPipelines (integration)', () => {
		let db: Awaited<ReturnType<typeof Database.create>>;

		beforeEach(async () => {
			db = await Database.create(':memory:');
			for (const stmt of DDL_STATEMENTS) {
				await db.run(stmt);
			}
			vi.spyOn(duckdb, 'getConnection').mockResolvedValue(db as any);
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

			await db.run(
				`INSERT INTO _dw_connections (id, name, type, config)
				 VALUES ('${CONN_ID}', 'TestConn', 'database', '{}')`
			);
		});

		afterEach(async () => {
			vi.restoreAllMocks();
			await db.close();
		});

		it('getPipeline returns null for nonexistent id', async () => {
			const result = await getPipeline('nonexistent');
			expect(result).toBeNull();
		});

		it('getPipeline returns pipeline by id', async () => {
			const created = await createPipeline({
				name: 'fetch_me',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 1',
				loadingMode: 'on-demand'
			});

			const fetched = await getPipeline(created.id);
			expect(fetched).not.toBeNull();
			expect(fetched!.name).toBe('fetch_me');
			expect(fetched!.targetTable).toBe('fetch_me');
		});

		it('listPipelines returns empty array when no pipelines exist', async () => {
			const list = await listPipelines();
			expect(list).toEqual([]);
		});

		it('listPipelines returns created pipelines', async () => {
			await createPipeline({
				name: 'pipe_a',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 1',
				loadingMode: 'on-demand'
			});
			await createPipeline({
				name: 'pipe_b',
				connectionId: CONN_ID as any,
				queryText: 'SELECT 2',
				loadingMode: 'scheduled',
				scheduleConfig: { cronExpression: 'every-1-hour' }
			});

			const list = await listPipelines();
			expect(list).toHaveLength(2);
			expect(list.map((p) => p.name)).toContain('pipe_a');
			expect(list.map((p) => p.name)).toContain('pipe_b');
		});
	});
});
