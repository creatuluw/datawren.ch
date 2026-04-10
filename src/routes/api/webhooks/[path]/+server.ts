/**
 * Webhook Route - Event-driven pipeline trigger
 * Phase: Pipeline Engine (pipeline-003)
 *
 * POST /api/webhooks/[path] - Trigger pipeline by webhook_path
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { get } from '$lib/server/duckdb';
import { executePipeline } from '$lib/server/pipelineService';

export const POST: RequestHandler = async ({ params, request }) => {
	try {
		const webhookPath = `/hooks/${params.path}`;

		const pipeline = await get<{ id: string }>(
			'SELECT id FROM _dw_pipelines WHERE webhook_path = $1',
			[webhookPath]
		);

		if (!pipeline) {
			return json({ error: 'NOT_FOUND', message: `No pipeline found for webhook path: ${webhookPath}` }, { status: 404 });
		}

		const result = await executePipeline(pipeline.id, 'webhook');

		return json({
			success: result.success,
			pipelineId: result.pipelineId,
			rowCount: result.rowCount,
			durationMs: result.durationMs,
			errorText: result.errorText
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Webhook execution failed';
		return json({ error: 'WEBHOOK_ERROR', message }, { status: 500 });
	}
};
