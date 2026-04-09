/**
 * Upload API Route
 * POST /api/upload - Upload a file (CSV, Parquet, JSON) and register in DuckDB
 */
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { processFileUpload, detectFileFormat } from '$lib/server/fileConnector';

export const POST: RequestHandler = async ({ request }) => {
	try {
		const formData = await request.formData();
		const file = formData.get('file') as File | null;
		const connectionName = formData.get('connectionName') as string | null;

		if (!file) {
			return json(
				{ error: 'VALIDATION_ERROR', message: 'No file provided' },
				{ status: 400 }
			);
		}

		// Check file format
		const format = detectFileFormat(file.name);
		if (!format) {
			return json(
				{
					error: 'UNSUPPORTED_FORMAT',
					message: 'Unsupported file format. Supported: CSV, Parquet, JSON'
				},
				{ status: 415 }
			);
		}

		// Check file size (500MB default limit)
		const maxSize = parseInt(process.env.DATAWREN_MAX_FILE_SIZE || '524288000', 10);
		if (file.size > maxSize) {
			return json(
				{
					error: 'FILE_TOO_LARGE',
					message: `File size exceeds maximum allowed size of ${maxSize} bytes`
				},
				{ status: 413 }
			);
		}

		// Process the uploaded file
		const result = await processFileUpload(
			file.stream() as unknown as import('stream').Readable,
			file.name,
			connectionName || undefined
		);

		return json(
			{
				connectionId: result.connectionId,
				tableName: result.tableName,
				schema: result.schema,
				rowCount: result.rowCount
			},
			{ status: 201 }
		);
	} catch (error) {
		const message = error instanceof Error ? error.message : 'Failed to process upload';
		return json({ error: 'UPLOAD_ERROR', message }, { status: 500 });
	}
};
