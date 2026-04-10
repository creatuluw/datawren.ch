/**
 * Field Link Detection Route
 * POST /api/links/detect - Trigger field link detection
 */

import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { detectAndCreateLinks } from '$lib/server/fieldLinkerService';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json().catch(() => ({}));
		const { tableName } = body as { tableName?: string };

		const result = await detectAndCreateLinks(tableName);

		return json({
			suggestionsFound: result.suggestionsFound,
			linksCreated: result.linksCreated
		});
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to detect field links';
		return json({ error: 'DETECTION_ERROR', message }, { status: 500 });
	}
};
