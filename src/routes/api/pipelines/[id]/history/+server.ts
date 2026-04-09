/**
 * Pipeline History API Route
 * GET /api/pipelines/[id]/history - Get execution history for a pipeline
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { all, get } from '$lib/server/duckdb';
import type { PipelineId } from '$lib/types/ingest';

interface IngestLogRow {
	id: string;
	pipeline_id: string;
	started_at: string;
	completed_at: string | null;
	status: string;
	row_count: number | null;
	error_text: string | null;
	execution_trigger: string;
	duration_ms: number | null;
}

export const GET: RequestHandler = async ({ params, url }) => {
	try {
		const pipelineId = params.id as PipelineId;

		// Verify pipeline exists
		const pipeline = await get<{ id: string }>(
			'SELECT id FROM _dw_pipelines WHERE id = $1',
			[pipelineId]
		);

		if (!pipeline) {
			return json({ error: 'NOT_FOUND', message: 'Pipeline not found' }, { status: 404 });
		}

		// Pagination
		const limit = Math.min(parseInt(url.searchParams.get('limit') || '50'), 100);
		const offset = parseInt(url.searchParams.get('offset') || '0');

		// Get execution history
		const rows = await all<IngestLogRow>(
			`SELECT * FROM _dw_ingest_log
			 WHERE pipeline_id = $1
			 ORDER BY started_at DESC
			 LIMIT $2 OFFSET $3`,
			[pipelineId, limit, offset]
		);

		// Get total count
		const countResult = await get<{ count: number }>(
			'SELECT COUNT(*) as count FROM _dw_ingest_log WHERE pipeline_id = $1',
			[pipelineId]
		);
		const total = countResult?.count ?? 0;

		const history = rows.map((row) => ({
			id: row.id,
			pipelineId: row.pipeline_id,
			startedAt: new Date(row.started_at),
			completedAt: row.completed_at ? new Date(row.completed_at) : null,
			status: row.status,
			rowCount: row.row_count,
			errorText: row.error_text,
			executionTrigger: row.execution_trigger,
			durationMs: row.duration_ms
		}));

		return json({
			entries: history,
			total,
			limit,
			offset
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to get pipeline history';
		return json({ error: 'HISTORY_ERROR', message }, { status: 500 });
	}
};
