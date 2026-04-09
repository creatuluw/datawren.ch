/**
 * Field Link Reject API Route
 * POST /api/links/[id]/reject - Reject a suggested field link
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { rejectLink } from '$lib/server/fieldLinkerService';
import type { FieldLinkId } from '$lib/types/ingest';

export const POST: RequestHandler = async ({ params }) => {
	try {
		const id = params.id as FieldLinkId;
		const success = await rejectLink(id);

		if (!success) {
			return json({ error: 'NOT_FOUND', message: 'Field link not found or already processed' }, { status: 404 });
		}

		return json({ success: true, message: 'Field link rejected' });
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to reject field link';
		return json({ error: 'REJECT_ERROR', message }, { status: 500 });
	}
};
