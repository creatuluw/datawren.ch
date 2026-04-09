/**
 * Connection Test API Route
 * POST /api/connections/[id]/test - Test connection validity
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { testConnection } from '$lib/server/connectionService';
import type { ConnectionId } from '$lib/types/ingest';

export const POST: RequestHandler = async ({ params }) => {
	try {
		const id = params.id as ConnectionId;
		const result = await testConnection(id);

		return json(result);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to test connection';
		return json({ error: 'TEST_ERROR', message, success: false }, { status: 500 });
	}
};
