/**
 * Schema API Route
 * GET /api/schema - Get schema for all sources
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getSchema } from '$lib/server/schemaService';

export const GET: RequestHandler = async () => {
	try {
		const schema = await getSchema();
		return json(schema);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to get schema';
		return json({ error: 'SCHEMA_ERROR', message }, { status: 500 });
	}
};
