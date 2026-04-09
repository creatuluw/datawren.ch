import { describe, it, expect } from 'vitest';
import type {
	Connection,
	ConnectionType,
	ConnectionStatus,
	DatabaseConfig,
	FileConfig,
	ApiConfig,
	Pipeline,
	LoadingMode,
	FieldLink,
	FieldLinkStatus,
	IngestLogEntry,
	QueryResult,
	ConnectionId,
	PipelineId,
	FieldLinkId
} from '$lib/types/ingest';
import {
	isConnectionId,
	isPipelineId,
	toConnectionId,
	toPipelineId
} from '$lib/types/ingest';

/**
 * TDD RED Phase - setup-002
 * Tests for TypeScript type definitions for the ingest domain.
 */

describe('setup-002: TypeScript Type Definitions', () => {
	describe('TDD: Connection types with discriminated unions', () => {
		it('TDD: Connection type accepts database type with correct config shape', () => {
			const dbConnection: Connection = {
				id: toConnectionId('123e4567-e89b-12d3-a456-426614174000'),
				name: 'Test DB',
				type: 'database',
				config: {
					host: 'localhost',
					port: 5432,
					database: 'mydb',
					username: 'user',
					passwordEncrypted: 'enc$abc123'
				} as DatabaseConfig,
				status: 'active',
				lastTestedAt: null,
				createdAt: new Date(),
				updatedAt: new Date()
			};

			expect(dbConnection.type).toBe('database');
			expect((dbConnection.config as DatabaseConfig).host).toBe('localhost');
			expect((dbConnection.config as DatabaseConfig).port).toBe(5432);
		});

		it('TDD: Connection type accepts file type with correct config shape', () => {
			const fileConnection: Connection = {
				id: toConnectionId('223e4567-e89b-12d3-a456-426614174001'),
				name: 'Test File',
				type: 'file',
				config: {
					filePath: './data/users.csv',
					fileName: 'users.csv',
					format: 'csv',
					hasHeader: true
				} as FileConfig,
				status: 'active',
				lastTestedAt: null,
				createdAt: new Date(),
				updatedAt: new Date()
			};

			expect(fileConnection.type).toBe('file');
			expect((fileConnection.config as FileConfig).format).toBe('csv');
			expect((fileConnection.config as FileConfig).fileName).toBe('users.csv');
		});

		it('TDD: Connection type accepts api type with correct config shape', () => {
			const apiConnection: Connection = {
				id: toConnectionId('323e4567-e89b-12d3-a456-426614174002'),
				name: 'Test API',
				type: 'api',
				config: {
					url: 'https://api.example.com/data',
					method: 'GET',
					headers: { 'Authorization': 'Bearer token123' },
					responsePath: 'data.results'
				} as ApiConfig,
				status: 'active',
				lastTestedAt: null,
				createdAt: new Date(),
				updatedAt: new Date()
			};

			expect(apiConnection.type).toBe('api');
			expect((apiConnection.config as ApiConfig).url).toBe('https://api.example.com/data');
			expect((apiConnection.config as ApiConfig).method).toBe('GET');
		});

		it('TDD: ConnectionType is a union of database | file | api', () => {
			const types: ConnectionType[] = ['database', 'file', 'api'];
			expect(types).toHaveLength(3);
			expect(types).toContain('database');
			expect(types).toContain('file');
			expect(types).toContain('api');
		});

		it('TDD: ConnectionStatus is a union of active | failed | stale', () => {
			const statuses: ConnectionStatus[] = ['active', 'failed', 'stale'];
			expect(statuses).toHaveLength(3);
			expect(statuses).toContain('active');
			expect(statuses).toContain('failed');
			expect(statuses).toContain('stale');
		});
	});

	describe('TDD: Pipeline type enforces loadingMode union', () => {
		it('TDD: Pipeline type accepts loadingMode as on-demand', () => {
			const pipeline: Pipeline = {
				id: toPipelineId('423e4567-e89b-12d3-a456-426614174003'),
				name: 'Test Pipeline',
				connectionId: toConnectionId('123e4567-e89b-12d3-a456-426614174000'),
				queryText: 'SELECT * FROM users',
				targetTable: 'users_ingest',
				loadingMode: 'on-demand',
				scheduleConfig: null,
				webhookPath: null,
				rowCount: 0,
				columnCount: 0,
				lastExecutedAt: null,
				lastExecutionStatus: null,
				lastErrorText: null,
				createdAt: new Date(),
				updatedAt: new Date()
			};

			expect(pipeline.loadingMode).toBe('on-demand');
		});

		it('TDD: Pipeline type accepts loadingMode as scheduled', () => {
			const pipeline: Pipeline = {
				id: toPipelineId('523e4567-e89b-12d3-a456-426614174004'),
				name: 'Scheduled Pipeline',
				connectionId: toConnectionId('123e4567-e89b-12d3-a456-426614174000'),
				queryText: 'SELECT * FROM orders',
				targetTable: 'orders_ingest',
				loadingMode: 'scheduled',
				scheduleConfig: { intervalMs: 3600000 }, // 1 hour
				webhookPath: null,
				rowCount: 100,
				columnCount: 5,
				lastExecutedAt: new Date(),
				lastExecutionStatus: 'success',
				lastErrorText: null,
				createdAt: new Date(),
				updatedAt: new Date()
			};

			expect(pipeline.loadingMode).toBe('scheduled');
			expect(pipeline.scheduleConfig?.intervalMs).toBe(3600000);
		});

		it('TDD: Pipeline type accepts loadingMode as event-driven', () => {
			const pipeline: Pipeline = {
				id: toPipelineId('623e4567-e89b-12d3-a456-426614174005'),
				name: 'Webhook Pipeline',
				connectionId: toConnectionId('123e4567-e89b-12d3-a456-426614174000'),
				queryText: 'SELECT * FROM events',
				targetTable: 'events_ingest',
				loadingMode: 'event-driven',
				scheduleConfig: null,
				webhookPath: '/hooks/user-sync',
				rowCount: 50,
				columnCount: 3,
				lastExecutedAt: new Date(),
				lastExecutionStatus: 'success',
				lastErrorText: null,
				createdAt: new Date(),
				updatedAt: new Date()
			};

			expect(pipeline.loadingMode).toBe('event-driven');
			expect(pipeline.webhookPath).toBe('/hooks/user-sync');
		});

		it('TDD: LoadingMode is a union of on-demand | scheduled | event-driven', () => {
			const modes: LoadingMode[] = ['on-demand', 'scheduled', 'event-driven'];
			expect(modes).toHaveLength(3);
		});
	});

	describe('TDD: FieldLink type enforces status union', () => {
		it('TDD: FieldLink type accepts status as suggested', () => {
			const link: FieldLink = {
				id: '723e4567-e89b-12d3-a456-426614174006' as FieldLinkId,
				fromTable: 'users',
				fromColumn: 'user_id',
				toTable: 'orders',
				toColumn: 'user_id',
				status: 'suggested',
				rejectedAt: null,
				createdAt: new Date()
			};

			expect(link.status).toBe('suggested');
		});

		it('TDD: FieldLink type accepts status as accepted', () => {
			const link: FieldLink = {
				id: '823e4567-e89b-12d3-a456-426614174007' as FieldLinkId,
				fromTable: 'users',
				fromColumn: 'user_id',
				toTable: 'orders',
				toColumn: 'user_id',
				status: 'accepted',
				rejectedAt: null,
				createdAt: new Date()
			};

			expect(link.status).toBe('accepted');
		});

		it('TDD: FieldLink type accepts status as rejected', () => {
			const link: FieldLink = {
				id: '923e4567-e89b-12d3-a456-426614174008' as FieldLinkId,
				fromTable: 'users',
				fromColumn: 'user_id',
				toTable: 'orders',
				toColumn: 'user_id',
				status: 'rejected',
				rejectedAt: new Date(),
				createdAt: new Date()
			};

			expect(link.status).toBe('rejected');
			expect(link.rejectedAt).toBeInstanceOf(Date);
		});

		it('TDD: FieldLinkStatus is a union of suggested | accepted | rejected', () => {
			const statuses: FieldLinkStatus[] = ['suggested', 'accepted', 'rejected'];
			expect(statuses).toHaveLength(3);
		});
	});

	describe('TDD: QueryResult type has correct shape', () => {
		it('TDD: QueryResult has columns as string array', () => {
			const result: QueryResult = {
				columns: ['id', 'name', 'email'],
				rows: [[1, 'Alice', 'alice@example.com']],
				rowCount: 1,
				durationMs: 45
			};

			expect(Array.isArray(result.columns)).toBe(true);
			expect(result.columns).toHaveLength(3);
			expect(result.columns[0]).toBe('id');
		});

		it('TDD: QueryResult has rows as array of arrays', () => {
			const result: QueryResult = {
				columns: ['id', 'name'],
				rows: [
					[1, 'Alice'],
					[2, 'Bob'],
					[3, 'Charlie']
				],
				rowCount: 3,
				durationMs: 50
			};

			expect(Array.isArray(result.rows)).toBe(true);
			expect(result.rows).toHaveLength(3);
			expect(Array.isArray(result.rows[0])).toBe(true);
			expect(result.rows[0]).toEqual([1, 'Alice']);
		});

		it('TDD: QueryResult has rowCount matching actual rows', () => {
			const result: QueryResult = {
				columns: ['x'],
				rows: [[1], [2], [3], [4], [5]],
				rowCount: 5,
				durationMs: 30
			};

			expect(result.rowCount).toBe(result.rows.length);
			expect(result.rowCount).toBe(5);
		});

		it('TDD: QueryResult has durationMs as number', () => {
			const result: QueryResult = {
				columns: ['val'],
				rows: [[42]],
				rowCount: 1,
				durationMs: 123
			};

			expect(typeof result.durationMs).toBe('number');
			expect(result.durationMs).toBe(123);
		});
	});

	describe('TDD: Branded types for UUIDs', () => {
		it('TDD: ConnectionId type guard returns true for valid UUID', () => {
			const id = '123e4567-e89b-12d3-a456-426614174000';
			expect(isConnectionId(id)).toBe(true);
		});

		it('TDD: ConnectionId type guard returns false for invalid UUID', () => {
			const id = 'not-a-uuid';
			expect(isConnectionId(id)).toBe(false);
		});

		it('TDD: PipelineId type guard returns true for valid UUID', () => {
			const id = '123e4567-e89b-12d3-a456-426614174000';
			expect(isPipelineId(id)).toBe(true);
		});

		it('TDD: PipelineId type guard returns false for short string', () => {
			const id = 'abc';
			expect(isPipelineId(id)).toBe(false);
		});

		it('TDD: toConnectionId creates branded type from string', () => {
			const id = toConnectionId('123e4567-e89b-12d3-a456-426614174000');
			expect(id).toBe('123e4567-e89b-12d3-a456-426614174000');
		});

		it('TDD: toPipelineId creates branded type from string', () => {
			const id = toPipelineId('123e4567-e89b-12d3-a456-426614174000');
			expect(id).toBe('123e4567-e89b-12d3-a456-426614174000');
		});

		it('TDD: branded IDs prevent mixing at compile time', () => {
			const connId = toConnectionId('123e4567-e89b-12d3-a456-426614174000');
			const pipeId = toPipelineId('223e4567-e89b-12d3-a456-426614174001');

			// These would be type errors if uncommented:
			// const wrong: ConnectionId = pipeId; // Error: Type 'PipelineId' is not assignable to type 'ConnectionId'
			// const wrong2: PipelineId = connId; // Error: Type 'ConnectionId' is not assignable to type 'PipelineId'

			expect(connId).toBeTruthy();
			expect(pipeId).toBeTruthy();
		});
	});

	describe('TDD: IngestLogEntry type', () => {
		it('TDD: IngestLogEntry has correct structure for success', () => {
			const log: IngestLogEntry = {
				id: 'a23e4567-e89b-12d3-a456-426614174009' as any,
				pipelineId: toPipelineId('423e4567-e89b-12d3-a456-426614174003'),
				startedAt: new Date('2024-01-15T10:00:00Z'),
				completedAt: new Date('2024-01-15T10:00:05Z'),
				status: 'success',
				rowCount: 1000,
				errorText: null,
				executionTrigger: 'manual',
				durationMs: 5000
			};

			expect(log.status).toBe('success');
			expect(log.rowCount).toBe(1000);
			expect(log.executionTrigger).toBe('manual');
		});

		it('TDD: IngestLogEntry has correct structure for failure', () => {
			const log: IngestLogEntry = {
				id: 'b23e4567-e89b-12d3-a456-426614174010' as any,
				pipelineId: toPipelineId('423e4567-e89b-12d3-a456-426614174003'),
				startedAt: new Date('2024-01-15T11:00:00Z'),
				completedAt: new Date('2024-01-15T11:00:02Z'),
				status: 'failed',
				rowCount: null,
				errorText: 'Connection timeout',
				executionTrigger: 'scheduled',
				durationMs: 2000
			};

			expect(log.status).toBe('failed');
			expect(log.errorText).toBe('Connection timeout');
			expect(log.executionTrigger).toBe('scheduled');
		});

		it('TDD: IngestLogEntry executionTrigger is union of manual | scheduled | webhook', () => {
			const triggers = ['manual', 'scheduled', 'webhook'] as const;
			expect(triggers).toContain('manual');
			expect(triggers).toContain('scheduled');
			expect(triggers).toContain('webhook');
		});
	});
});
