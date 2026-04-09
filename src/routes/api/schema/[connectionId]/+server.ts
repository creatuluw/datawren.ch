/**
 * Schema by Connection ID API Route
 * GET /api/schema/[connectionId] - Get schema for a specific connection
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSchemaForConnection } from '$lib/server/schemaService';
import type { ConnectionId } from '$lib/types/ingest';

export const GET: RequestHandler = async ({ params }) => {
	try {
		const connectionId = params.connectionId as ConnectionId;
		const schema = await getSchemaForConnection(connectionId);

		if (!schema) {
			return json({ error: 'NOT_FOUND', message: 'Schema not found for connection' }, { status: 404 });
		}

		return json(schema);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to get schema';
		return json({ error: 'SCHEMA_ERROR', message }, { status: 500 });
	}
};
