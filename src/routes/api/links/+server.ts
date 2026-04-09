/**
 * Field Links API Route
 * GET /api/links - List all field links with optional filtering
 * POST /api/links/detect - Trigger field link detection
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getLinks, getAllPendingSuggestions, detectAndCreateLinks } from '$lib/server/fieldLinkerService';
import type { FieldLinkStatus } from '$lib/types/ingest';

export const GET: RequestHandler = async ({ url }) => {
	try {
		const status = url.searchParams.get('status') as FieldLinkStatus | null;
		const tableName = url.searchParams.get('tableName') || undefined;
		const limit = parseInt(url.searchParams.get('limit') || '100');

		const links = await getLinks({
			status: status || undefined,
			tableName,
			limit
		});

		return json(links);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to list field links';
		return json({ error: 'LIST_ERROR', message }, { status: 500 });
	}
};
