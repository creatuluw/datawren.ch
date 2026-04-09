/**
 * Query API Route
 * POST /api/query - Execute a SQL query with optional pagination
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { executeQuery, executePreviewQuery, validateQuery } from '$lib/server/queryService';
import type { ConnectionId } from '$lib/types/ingest';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const body = await request.json();
		const { sql, connectionId, page, pageSize } = body;

		if (!sql || typeof sql !== 'string') {
			return json(
				{ error: 'VALIDATION_ERROR', message: 'sql is required and must be a string' },
				{ status: 400 }
			);
		}

		// Validate query
		const validation = validateQuery(sql);
		if (!validation.isValid) {
			return json({ error: 'VALIDATION_ERROR', message: validation.error }, { status: 400 });
		}

		// Determine if pagination is requested
		const pageNum = page !== undefined ? Math.max(0, Number(page)) : undefined;
		const size = pageSize !== undefined ? Math.min(1000, Math.max(1, Number(pageSize))) : undefined;

		let result;

		if (pageNum !== undefined && size !== undefined) {
			// Execute with pagination
			result = await executePreviewQuery(sql, pageNum, size);
		} else {
			// Execute without pagination (preview mode - first 1000 rows)
			result = await executePreviewQuery(sql, 0, 1000);
		}

		return json(result);
	} catch (error: unknown) {
		const err = error as { message?: string; position?: number; code?: string };
		const message = err.message || 'Failed to execute query';
		const response: { error: string; message: string; position?: number } = {
			error: err.code || 'QUERY_ERROR',
			message
		};
		if (err.position !== undefined) {
			response.position = err.position;
		}
		return json(response, { status: 400 });
	}
};
