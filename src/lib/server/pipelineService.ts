/**
 * Pipeline Service - Pipeline lifecycle management and execution
 * Phase: Pipeline Engine (pipeline-001)
 *
 * Handles pipeline creation, execution, deletion, and metadata updates.
 * Executes queries against DuckDB, creates/replaces target tables,
 * logs to _dw_ingest_log, and triggers field linking detection.
 */

import { randomUUID } from 'crypto';
import { get, all, run, getConnection } from './duckdb';
import { getConnectionWithCredentials } from './connectionService';
import { detectAndCreateLinks } from './fieldLinkerService';
import { invalidateSchemaCache } from './schemaService';
import { reRegisterFileConnection } from './fileConnector';
import type {
	PipelineId,
	PipelineExecutionResult,
	PipelineExecutionStatus,
	ExecutionTrigger,
	LoadingMode,
	CreatePipelineInput
} from '$lib/types/ingest';

interface PipelineRow {
	id: string;
	name: string;
	connection_id: string;
	query_text: string;
	target_table: string;
	loading_mode: string;
	schedule_config: string | null;
	webhook_path: string | null;
	row_count: number;
	column_count: number;
	last_executed_at: string | null;
	last_execution_status: string | null;
	last_error_text: string | null;
	created_at: string;
	updated_at: string;
}

export function sanitizeTargetTableName(name: string): string {
	let sanitized = name
		.toLowerCase()
		.replace(/[^a-z0-9_]/g, '_')
		.replace(/_+/g, '_')
		.replace(/^_|_$/g, '');

	if (!sanitized || sanitized.length === 0) {
		sanitized = 'pipeline';
	}

	if (sanitized.length > 64) {
		sanitized = sanitized.substring(0, 64);
	}

	return sanitized;
}

function validateTargetTableName(name: string): void {
	if (name.startsWith('_dw_')) {
		throw new Error(`Target table name '${name}' is reserved (starts with _dw_)`);
	}

	if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) {
		throw new Error(`Invalid target table name '${name}'. Must start with a letter or underscore and contain only alphanumeric characters and underscores.`);
	}
}

export async function createPipeline(input: CreatePipelineInput): Promise<{
	id: string;
	name: string;
	targetTable: string;
	webhookPath: string | null;
}> {
	const { name, connectionId, queryText, loadingMode, scheduleConfig } = input;

	if (!name || name.trim().length === 0) {
		throw new Error('Pipeline name is required');
	}

	if (!connectionId) {
		throw new Error('Connection ID is required');
	}

	if (!queryText || queryText.trim().length === 0) {
		throw new Error('Query text is required');
	}

	const validModes: LoadingMode[] = ['on-demand', 'scheduled', 'event-driven'];
	if (!validModes.includes(loadingMode)) {
		throw new Error(`Invalid loading mode: ${loadingMode}`);
	}

	const connection = await get<{ id: string }>(
		'SELECT id FROM _dw_connections WHERE id = $1',
		[connectionId]
	);
	if (!connection) {
		throw new Error(`Connection '${connectionId}' not found`);
	}

	const existing = await get<{ id: string }>(
		'SELECT id FROM _dw_pipelines WHERE name = $1',
		[name]
	);
	if (existing) {
		throw new Error(`Pipeline with name '${name}' already exists`);
	}

	const targetTable = sanitizeTargetTableName(name);
	validateTargetTableName(targetTable);

	const webhookPath = loadingMode === 'event-driven'
		? `/hooks/${targetTable}_${Date.now().toString(36)}`
		: null;

	const id = randomUUID();
	await run(
		`INSERT INTO _dw_pipelines
		 (id, name, connection_id, query_text, target_table, loading_mode, schedule_config, webhook_path)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
		id, name, connectionId, queryText, targetTable, loadingMode,
		scheduleConfig ? JSON.stringify(scheduleConfig) : null, webhookPath
	);

	return { id, name, targetTable, webhookPath };
}

export async function executePipeline(
	pipelineId: PipelineId | string,
	triggerType: ExecutionTrigger = 'manual'
): Promise<PipelineExecutionResult> {
	const startTime = Date.now();

	const pipeline = await get<PipelineRow>(
		'SELECT * FROM _dw_pipelines WHERE id = $1',
		[pipelineId]
	);

	if (!pipeline) {
		throw new Error(`Pipeline '${pipelineId}' not found`);
	}

	const logId = randomUUID();
	await run(
		`INSERT INTO _dw_ingest_log (id, pipeline_id, started_at, status, execution_trigger)
		 VALUES ($1, $2, $3, 'running', $4)`,
		logId, pipelineId, new Date().toISOString(), triggerType
	);

	await run(
		`UPDATE _dw_pipelines SET last_execution_status = 'running', updated_at = current_timestamp WHERE id = $1`,
		[pipelineId]
	);

	try {
		let sql = pipeline.query_text;

		const connection = await getConnectionWithCredentials(pipeline.connection_id as any);
		if (connection?.type === 'file') {
			try {
				const tableName = await reRegisterFileConnection(pipeline.connection_id);
				sql = sql.replace(/FROM\s+\w+/i, `FROM "${tableName}"`);
			} catch (fileError) {
				const errMsg = fileError instanceof Error ? fileError.message : 'Source file not found';
				await finalizeExecution(logId, pipelineId, 'failed', 0, errMsg, startTime);
				return {
					pipelineId: pipelineId as PipelineId,
					success: false,
					rowCount: 0,
					durationMs: Date.now() - startTime,
					errorText: errMsg
				};
			}
		}

		const db = await getConnection();

		await run(`DROP TABLE IF EXISTS "${pipeline.target_table}"`);
		await run(`CREATE TABLE "${pipeline.target_table}" AS ${sql}`);

		const countResult = await get<{ count: number }>(
			`SELECT COUNT(*) as count FROM "${pipeline.target_table}"`
		);
		const rowCount = countResult?.count ?? 0;

		const columnResult = await all<{ column_name: string }>(
			`SELECT column_name FROM information_schema.columns
			 WHERE table_schema = 'main' AND table_name = $1`,
			[pipeline.target_table]
		);
		const columnCount = columnResult.length;

		await finalizeExecution(logId, pipelineId, 'success', rowCount, null, startTime);

		await run(
			`UPDATE _dw_pipelines
			 SET row_count = $1, column_count = $2, last_executed_at = current_timestamp,
			     last_execution_status = 'success', last_error_text = NULL,
			     updated_at = current_timestamp
			 WHERE id = $3`,
			rowCount, columnCount, pipelineId
		);

		invalidateSchemaCache();

		detectAndCreateLinks(pipeline.target_table).catch(() => {});

		return {
			pipelineId: pipelineId as PipelineId,
			success: true,
			rowCount,
			durationMs: Date.now() - startTime
		};
	} catch (error) {
		const errMsg = error instanceof Error ? error.message : String(error);
		await finalizeExecution(logId, pipelineId, 'failed', 0, errMsg, startTime);

		await run(
			`UPDATE _dw_pipelines
			 SET last_execution_status = 'failed', last_error_text = $1,
			     updated_at = current_timestamp
			 WHERE id = $2`,
			errMsg, pipelineId
		);

		return {
			pipelineId: pipelineId as PipelineId,
			success: false,
			rowCount: 0,
			durationMs: Date.now() - startTime,
			errorText: errMsg
		};
	}
}

async function finalizeExecution(
	logId: string,
	pipelineId: string,
	status: 'success' | 'failed',
	rowCount: number,
	errorText: string | null,
	startTime: number
): Promise<void> {
	const durationMs = Date.now() - startTime;
	await run(
		`UPDATE _dw_ingest_log
		 SET completed_at = $1, status = $2, row_count = $3,
		     error_text = $4, duration_ms = $5
		 WHERE id = $6`,
		new Date().toISOString(), status, rowCount, errorText, durationMs, logId
	);
}

export async function deletePipeline(pipelineId: PipelineId | string): Promise<boolean> {
	const pipeline = await get<{ target_table: string }>(
		'SELECT target_table FROM _dw_pipelines WHERE id = $1',
		[pipelineId]
	);

	if (!pipeline) {
		throw new Error(`Pipeline '${pipelineId}' not found`);
	}

	try {
		await run(`DROP TABLE IF EXISTS "${pipeline.target_table}"`);
	} catch {}

	await run('DELETE FROM _dw_ingest_log WHERE pipeline_id = $1', [pipelineId]);
	await run('DELETE FROM _dw_field_links WHERE from_table = $1 OR to_table = $1', [pipeline.target_table]);
	await run('DELETE FROM _dw_pipelines WHERE id = $1', [pipelineId]);

	invalidateSchemaCache();

	return true;
}

export async function getPipeline(pipelineId: PipelineId | string) {
	const row = await get<PipelineRow>(
		`SELECT p.*, c.name as connection_name
		 FROM _dw_pipelines p
		 LEFT JOIN _dw_connections c ON p.connection_id = c.id
		 WHERE p.id = $1`,
		[pipelineId]
	);

	if (!row) return null;

	return {
		id: row.id,
		name: row.name,
		connectionId: row.connection_id,
		queryText: row.query_text,
		targetTable: row.target_table,
		loadingMode: row.loading_mode,
		scheduleConfig: row.schedule_config ? JSON.parse(row.schedule_config) : null,
		webhookPath: row.webhook_path,
		rowCount: row.row_count,
		columnCount: row.column_count,
		lastExecutedAt: row.last_executed_at ? new Date(row.last_executed_at) : null,
		lastExecutionStatus: row.last_execution_status as PipelineExecutionStatus | null,
		lastErrorText: row.last_error_text,
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at)
	};
}

export async function listPipelines(options?: {
	search?: string;
	sourceFilter?: string;
}) {
	let sql = `
		SELECT p.*, c.name as connection_name
		FROM _dw_pipelines p
		LEFT JOIN _dw_connections c ON p.connection_id = c.id
		WHERE 1=1
	`;
	const params: unknown[] = [];
	let paramIndex = 1;

	if (options?.search) {
		sql += ` AND (p.name ILIKE $${paramIndex} OR p.target_table ILIKE $${paramIndex})`;
		params.push(`%${options.search}%`);
		paramIndex++;
	}

	if (options?.sourceFilter) {
		sql += ` AND p.connection_id = $${paramIndex}`;
		params.push(options.sourceFilter);
		paramIndex++;
	}

	sql += ` ORDER BY p.updated_at DESC`;

	const rows = await all<PipelineRow & { connection_name?: string }>(sql, ...params);

	return rows.map((row) => ({
		id: row.id,
		name: row.name,
		connectionId: row.connection_id,
		connectionName: row.connection_name,
		queryText: row.query_text,
		targetTable: row.target_table,
		loadingMode: row.loading_mode,
		scheduleConfig: row.schedule_config ? JSON.parse(row.schedule_config) : null,
		webhookPath: row.webhook_path,
		rowCount: row.row_count,
		columnCount: row.column_count,
		lastExecutedAt: row.last_executed_at ? new Date(row.last_executed_at) : null,
		lastExecutionStatus: row.last_execution_status,
		lastErrorText: row.last_error_text,
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at)
	}));
}
