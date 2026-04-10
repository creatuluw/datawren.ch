/**
 * Health Check Route
 * GET /api/health - Verify DuckDB connectivity
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { isInitialized } from '$lib/server/duckdb';
import { getRegisteredCount } from '$lib/server/schedulerService';

export const GET: RequestHandler = async () => {
	try {
		const dbReady = isInitialized();
		const schedulerCount = getRegisteredCount();

		return json({
			status: dbReady ? 'healthy' : 'initializing',
			duckdb: dbReady,
			scheduledPipelines: schedulerCount,
			timestamp: new Date().toISOString()
		});
	} catch (error) {
		return json({
			status: 'unhealthy',
			error: error instanceof Error ? error.message : 'Unknown error',
			timestamp: new Date().toISOString()
		}, { status: 503 });
	}
};
