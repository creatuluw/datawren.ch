/**
 * Connections API Route
 * GET /api/connections - List all connections (credentials stripped)
 * POST /api/connections - Create a new connection
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { listConnections, createConnection } from '$lib/server/connectionService';

export const GET: RequestHandler = async () => {
	try {
		const connections = await listConnections();
		return json(connections);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to list connections';
		return json({ error: 'LIST_ERROR', message }, { status: 500 });
	}
};

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const { name, type, config } = body;

		if (!name || typeof name !== 'string') {
			return json(
				{ error: 'VALIDATION_ERROR', message: 'name is required and must be a string' },
				{ status: 400 }
			);
		}

		if (!type || !['database', 'file', 'api'].includes(type)) {
			return json(
				{ error: 'VALIDATION_ERROR', message: 'type must be database, file, or api' },
				{ status: 400 }
			);
		}

		if (!config || typeof config !== 'object') {
			return json(
				{ error: 'VALIDATION_ERROR', message: 'config is required and must be an object' },
				{ status: 400 }
			);
		}

		const connection = await createConnection({ name, type, config });
		return json(connection, { status: 201 });
	} catch (error) {
		if (error instanceof Error && error.message.includes('already exists')) {
			return json({ error: 'CONFLICT', message: error.message }, { status: 409 });
		}
		const message = error instanceof Error ? error.message : 'Failed to create connection';
		return json({ error: 'CREATE_ERROR', message }, { status: 500 });
	}
};
