/**
 * Server Hooks - Startup/shutdown lifecycle management
 * Phase: Pipeline Engine (pipeline-004)
 *
 * Initializes DuckDB, starts scheduler, validates connections on startup.
 * Gracefully closes DuckDB and stops scheduler on shutdown.
 */

import type { Handle } from '@sveltejs/kit';
import { initialize, close } from '$lib/server/duckdb';
import { startAll, stopAll } from '$lib/server/schedulerService';
import { run, all } from '$lib/server/duckdb';

let initialized = false;

async function startup() {
	if (initialized) return;

	console.log('[hooks] Server starting up...');

	try {
		await initialize();
		console.log('[hooks] DuckDB initialized');

		const staleEntries = await all<{
			id: string;
			pipeline_id: string;
			status: string;
		}>(
			`SELECT id, pipeline_id, status FROM _dw_ingest_log WHERE status = 'running'`
		);

		for (const entry of staleEntries) {
			await run(
				`UPDATE _dw_ingest_log
				 SET status = 'failed', error_text = 'Server crashed during execution',
				     completed_at = current_timestamp
				 WHERE id = $1`,
				[entry.id]
			);
			console.log(`[hooks] Marked stale running log ${entry.id} as failed`);
		}

		await startAll();
		console.log('[hooks] Scheduler started');

		initialized = true;
		console.log('[hooks] Server startup complete');
	} catch (error) {
		console.error('[hooks] Startup failed:', error);
		throw error;
	}
}

async function shutdown() {
	if (!initialized) return;

	console.log('[hooks] Server shutting down...');

	try {
		stopAll();
		console.log('[hooks] Scheduler stopped');

		await close();
		console.log('[hooks] DuckDB closed');

		initialized = false;
		console.log('[hooks] Server shutdown complete');
	} catch (error) {
		console.error('[hooks] Shutdown error:', error);
	}
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

export const handle: Handle = async ({ event, resolve }) => {
	if (!initialized) {
		await startup();
	}

	return resolve(event);
};
