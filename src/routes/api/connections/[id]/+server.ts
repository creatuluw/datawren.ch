/**
 * Connection by ID API Route
 * GET /api/connections/[id] - Get single connection (credentials stripped)
 * PATCH /api/connections/[id] - Update connection
 * DELETE /api/connections/[id] - Delete connection
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import {
	getConnection,
	updateConnection,
	deleteConnection,
	getDependentPipelines
} from '$lib/server/connectionService';
import type { ConnectionId } from '$lib/types/ingest';

export const GET: RequestHandler = async ({ params }) => {
	try {
		const id = params.id as ConnectionId;
		const connection = await getConnection(id);

		if (!connection) {
			return json({ error: 'NOT_FOUND', message: 'Connection not found' }, { status: 404 });
		}

		return json(connection);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to get connection';
		return json({ error: 'GET_ERROR', message }, { status: 500 });
	}
};

export const PATCH: RequestHandler = async ({ params, request }) => {
	try {
		const id = params.id as ConnectionId;
		const body = await request.json();
		const { name, config, status } = body;

		const patches: { name?: string; config?: unknown; status?: string } = {};
		if (name !== undefined) patches.name = name;
		if (config !== undefined) patches.config = config;
		if (status !== undefined) patches.status = status;

		const connection = await updateConnection(id, patches as any);
		return json(connection);
	} catch (error) {
		if (error instanceof Error && error.message.includes('not found')) {
			return json({ error: 'NOT_FOUND', message: error.message }, { status: 404 });
		}
		if (error instanceof Error && error.message.includes('already exists')) {
			return json({ error: 'CONFLICT', message: error.message }, { status: 409 });
		}
		const message = error instanceof Error ? error.message : 'Failed to update connection';
		return json({ error: 'UPDATE_ERROR', message }, { status: 500 });
	}
};

export const DELETE: RequestHandler = async ({ params }) => {
	try {
		const id = params.id as ConnectionId;

		// Check for dependent pipelines
		const dependentPipelines = await getDependentPipelines(id);
		if (dependentPipelines.length > 0) {
			return json(
				{
					error: 'HAS_DEPENDENTS',
					message: `Cannot delete connection with ${dependentPipelines.length} dependent pipeline(s)`,
					pipelines: dependentPipelines
				},
				{ status: 409 }
			);
		}

		await deleteConnection(id);
		return new Response(null, { status: 204 });
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to delete connection';
		return json({ error: 'DELETE_ERROR', message }, { status: 500 });
	}
};
