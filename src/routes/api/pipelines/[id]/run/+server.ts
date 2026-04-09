/**
 * Pipeline Run API Route
 * POST /api/pipelines/[id]/run - Manually trigger pipeline execution
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { executePipeline } from '$lib/server/pipelineService';
import type { PipelineId } from '$lib/types/ingest';

export const POST: RequestHandler = async ({ params }) => {
	try {
		const pipelineId = params.id as PipelineId;
		const result = await executePipeline(pipelineId, 'manual');

		return json({
			success: result.success,
			pipelineId: result.pipelineId,
			rowCount: result.rowCount,
			durationMs: result.durationMs,
			errorText: result.errorText
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to execute pipeline';
		return json({ error: 'EXECUTION_ERROR', message, success: false }, { status: 500 });
	}
};
