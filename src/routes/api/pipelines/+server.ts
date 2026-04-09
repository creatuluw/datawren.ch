/**
 * Pipelines API Route
 * GET /api/pipelines - List all pipelines with metadata
 * POST /api/pipelines - Create a new pipeline and trigger initial execution
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { all, get } from '$lib/server/duckdb';
import type { PipelineId, CreatePipelineInput } from '$lib/types/ingest';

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
	connection_name?: string;
}

/**
 * Maps a database row to a plain object for API response
 */
function rowToPipeline(row: PipelineRow) {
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
		lastExecutionStatus: row.last_execution_status,
		lastErrorText: row.last_error_text,
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at),
		connectionName: row.connection_name
	};
}

export const GET: RequestHandler = async ({ url }) => {
	try {
		const search = url.searchParams.get('search') || '';
		const sourceFilter = url.searchParams.get('source') || '';

		let sql = `
			SELECT p.*, c.name as connection_name
			FROM _dw_pipelines p
			LEFT JOIN _dw_connections c ON p.connection_id = c.id
			WHERE 1=1
		`;
		const params: unknown[] = [];
		let paramIndex = 1;

		if (search) {
			sql += ` AND (p.name ILIKE $${paramIndex} OR p.target_table ILIKE $${paramIndex})`;
			params.push(`%${search}%`);
			paramIndex++;
		}

		if (sourceFilter) {
			sql += ` AND p.connection_id = $${paramIndex}`;
			params.push(sourceFilter);
			paramIndex++;
		}

		sql += ` ORDER BY p.updated_at DESC`;

		const rows = await all<PipelineRow>(sql, ...params);
		const pipelines = rows.map(rowToPipeline);

		return json(pipelines);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to list pipelines';
		return json({ error: 'LIST_ERROR', message }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const { name, connectionId, queryText, loadingMode, scheduleConfig } = body as CreatePipelineInput;

		// Validation
		if (!name || typeof name !== 'string') {
			return json({ error: 'VALIDATION_ERROR', message: 'name is required' }, { status: 400 });
		}

		if (!connectionId || typeof connectionId !== 'string') {
			return json({ error: 'VALIDATION_ERROR', message: 'connectionId is required' }, { status: 400 });
		}

		if (!queryText || typeof queryText !== 'string') {
			return json({ error: 'VALIDATION_ERROR', message: 'queryText is required' }, { status: 400 });
		}

		if (!['on-demand', 'scheduled', 'event-driven'].includes(loadingMode)) {
			return json({ error: 'VALIDATION_ERROR', message: 'loadingMode must be on-demand, scheduled, or event-driven' }, { status: 400 });
		}

		// Check for duplicate name
		const existing = await get<{ id: string }>(
			'SELECT id FROM _dw_pipelines WHERE name = $1',
			[name]
		);
		if (existing) {
			return json({ error: 'CONFLICT', message: `Pipeline with name '${name}' already exists` }, { status: 409 });
		}

		// Verify connection exists
		const connection = await get<{ id: string }>(
			'SELECT id FROM _dw_connections WHERE id = $1',
			[connectionId]
		);
		if (!connection) {
			return json({ error: 'NOT_FOUND', message: 'Connection not found' }, { status: 404 });
		}

		// Sanitize target table name
		const targetTable = name
			.toLowerCase()
			.replace(/[^a-z0-9_]/g, '_')
			.replace(/_+/g, '_')
			.replace(/^_|_$/g, '') || 'pipeline';

		// Generate webhook path for event-driven
		const webhookPath = loadingMode === 'event-driven'
			? `/hooks/${targetTable}_${Date.now().toString(36)}`
			: null;

		// Create pipeline
		const id = crypto.randomUUID();
		await get(
			`INSERT INTO _dw_pipelines
			 (id, name, connection_id, query_text, target_table, loading_mode, schedule_config, webhook_path)
			 VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
			id, name, connectionId, queryText, targetTable, loadingMode,
			scheduleConfig ? JSON.stringify(scheduleConfig) : null, webhookPath
		);

		// Fetch the created pipeline
		const pipeline = await get<PipelineRow>(
			`SELECT p.*, c.name as connection_name
			 FROM _dw_pipelines p
			 LEFT JOIN _dw_connections c ON p.connection_id = c.id
			 WHERE p.id = $1`,
			[id]
		);

		if (!pipeline) {
			throw new Error('Failed to create pipeline');
		}

		return json(rowToPipeline(pipeline), { status: 201 });
	} catch (error) {
		if (error instanceof Error && error.message.includes('already exists')) {
			return json({ error: 'CONFLICT', message: error.message }, { status: 409 });
		}
		const message = error instanceof Error ? error.message : 'Failed to create pipeline';
		return json({ error: 'CREATE_ERROR', message }, { status: 500 });
	}
};
