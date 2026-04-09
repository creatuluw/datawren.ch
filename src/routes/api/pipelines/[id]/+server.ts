/**
 * Pipeline by ID API Route
 * GET /api/pipelines/[id] - Get single pipeline with metadata
 * PATCH /api/pipelines/[id] - Update pipeline configuration
 * DELETE /api/pipelines/[id] - Delete pipeline and its target table
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { get, run } from '$lib/server/duckdb';
import type { PipelineId } from '$lib/types/ingest';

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
		updatedAt: new Date(row.updated_at)
	};
}

export const GET: RequestHandler = async ({ params }) => {
	try {
		const id = params.id as PipelineId;

		const row = await get<PipelineRow>(
			`SELECT p.*, c.name as connection_name
			 FROM _dw_pipelines p
			 LEFT JOIN _dw_connections c ON p.connection_id = c.id
			 WHERE p.id = $1`,
			[id]
		);

		if (!row) {
			return json({ error: 'NOT_FOUND', message: 'Pipeline not found' }, { status: 404 });
		}

		return json(rowToPipeline(row));
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to get pipeline';
		return json({ error: 'GET_ERROR', message }, { status: 500 });
	}
};

export const PATCH: RequestHandler = async ({ params, request }) => {
	try {
		const id = params.id as PipelineId;
		const body = await request.json();
		const { name, queryText, loadingMode, scheduleConfig } = body;

		// Check pipeline exists
		const existing = await get<PipelineRow>('SELECT * FROM _dw_pipelines WHERE id = $1', [id]);
		if (!existing) {
			return json({ error: 'NOT_FOUND', message: 'Pipeline not found' }, { status: 404 });
		}

		const updates: string[] = ['updated_at = current_timestamp'];
		const values: unknown[] = [];
		let paramIndex = 1;

		if (name !== undefined) {
			// Check for duplicate name
			const nameConflict = await get<{ id: string }>(
				'SELECT id FROM _dw_pipelines WHERE name = $1 AND id != $2',
				[name, id]
			);
			if (nameConflict) {
				return json({ error: 'CONFLICT', message: `Pipeline with name '${name}' already exists` }, { status: 409 });
			}
			updates.push(`name = $${paramIndex++}`);
			values.push(name);
		}

		if (queryText !== undefined) {
			updates.push(`query_text = $${paramIndex++}`);
			values.push(queryText);
		}

		if (loadingMode !== undefined) {
			if (!['on-demand', 'scheduled', 'event-driven'].includes(loadingMode)) {
				return json({ error: 'VALIDATION_ERROR', message: 'Invalid loadingMode' }, { status: 400 });
			}
			updates.push(`loading_mode = $${paramIndex++}`);
			values.push(loadingMode);
		}

		if (scheduleConfig !== undefined) {
			updates.push(`schedule_config = $${paramIndex++}`);
			values.push(scheduleConfig ? JSON.stringify(scheduleConfig) : null);
		}

		values.push(id);

		await run(
			`UPDATE _dw_pipelines SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
			...values
		);

		const updated = await get<PipelineRow>(
			`SELECT p.*, c.name as connection_name
			 FROM _dw_pipelines p
			 LEFT JOIN _dw_connections c ON p.connection_id = c.id
			 WHERE p.id = $1`,
			[id]
		);

		return json(rowToPipeline(updated!));
	} catch (error) {
		if (error instanceof Error && error.message.includes('already exists')) {
			return json({ error: 'CONFLICT', message: error.message }, { status: 409 });
		}
		const message = error instanceof Error ? error.message : 'Failed to update pipeline';
		return json({ error: 'UPDATE_ERROR', message }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params }) => {
	try {
		const id = params.id as PipelineId;

		// Get pipeline to find target table
		const pipeline = await get<{ target_table: string }>('SELECT target_table FROM _dw_pipelines WHERE id = $1', [id]);
		if (!pipeline) {
			return json({ error: 'NOT_FOUND', message: 'Pipeline not found' }, { status: 404 });
		}

		// Drop the target table (data)
		try {
			await run(`DROP TABLE IF EXISTS "${pipeline.target_table}"`);
		} catch {
			// Ignore errors dropping table
		}

		// Delete ingest log entries
		await run('DELETE FROM _dw_ingest_log WHERE pipeline_id = $1', [id]);

		// Delete the pipeline
		await run('DELETE FROM _dw_pipelines WHERE id = $1', [id]);

		return new Response(null, { status: 204 });
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to delete pipeline';
		return json({ error: 'DELETE_ERROR', message }, { status: 500 });
	}
};
