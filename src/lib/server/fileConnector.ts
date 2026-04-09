/**
 * File Connector - Handles file uploads for CSV, Parquet, and JSON
 * Phase: Core Services (core-002)
 *
 * Accepts file uploads, saves to configured directory, and registers
 * them in DuckDB as queryable tables/views.
 */

import { createWriteStream, unlinkSync, existsSync, mkdirSync } from 'fs';
import { join, basename, extname } from 'path';
import { pipeline } from 'stream/promises';
import { randomUUID } from 'crypto';
import type { Readable } from 'stream';
import { run, get, all } from './duckdb';
import { createConnection } from './connectionService';

// ============================================================================
// Configuration
// ============================================================================

/** Default upload directory relative to project root */
const DEFAULT_UPLOAD_DIR = './data/uploads';

/** Environment variable for upload directory */
const UPLOAD_DIR_ENV_VAR = 'DATAWREN_UPLOAD_DIR';

/** Maximum file size (500MB default) */
const MAX_FILE_SIZE = parseInt(process.env.DATAWREN_MAX_FILE_SIZE || '524288000', 10);

/** Get upload directory path */
export function getUploadDir(): string {
	return process.env[UPLOAD_DIR_ENV_VAR] || DEFAULT_UPLOAD_DIR;
}

/** Ensure upload directory exists */
function ensureUploadDir(): string {
	const dir = getUploadDir();
	if (!existsSync(dir)) {
		mkdirSync(dir, { recursive: true });
	}
	return dir;
}

// ============================================================================
// Types
// ============================================================================

/** Supported file formats */
export type FileFormat = 'csv' | 'parquet' | 'json';

/** File registration result */
export interface FileRegistrationResult {
	connectionId: string;
	tableName: string;
	schema: {
		name: string;
		type: string;
	}[];
	rowCount: number;
}

// ============================================================================
// Format Detection
// ============================================================================

/** Maps file extensions to format */
const EXTENSION_TO_FORMAT: Record<string, FileFormat> = {
	'.csv': 'csv',
	'.parquet': 'parquet',
	'.parquet': 'parquet',
	'.json': 'json',
	'.ndjson': 'json',
	'.jsonl': 'json'
};

/**
 * Detects file format from extension or filename.
 *
 * @param filename - The filename to check
 * @returns The detected format or null if unsupported
 */
export function detectFileFormat(filename: string): FileFormat | null {
	const lower = filename.toLowerCase();
	for (const [ext, format] of Object.entries(EXTENSION_TO_FORMAT)) {
		if (lower.endsWith(ext)) {
			return format;
		}
	}
	return null;
}

/**
 * Sanitizes a filename to be safe for use as a table name.
 * Removes special characters, replaces spaces with underscores.
 *
 * @param filename - The original filename
 * @returns A sanitized version safe for use as table name
 */
export function sanitizeTableName(filename: string): string {
	// Remove extension
	let name = basename(filename, extname(filename));

	// Replace spaces and special chars with underscores
	name = name.replace(/[^a-zA-Z0-9_]/g, '_');

	// Remove consecutive underscores
	name = name.replace(/_+/g, '_');

	// Remove leading/trailing underscores
	name = name.replace(/^_|_$/g, '');

	// Ensure it starts with a letter
	if (!/^[a-zA-Z]/.test(name)) {
		name = 'tbl_' + name;
	}

	// Limit length
	if (name.length > 64) {
		name = name.substring(0, 64);
	}

	return name || 'uploaded_file';
}

// ============================================================================
// File Saving
// ============================================================================

/**
 * Saves an uploaded file to the upload directory.
 *
 * @param fileStream - The file stream from the upload
 * @param filename - The original filename
 * @returns The path to the saved file
 */
async function saveUploadedFile(
	fileStream: Readable,
	filename: string
): Promise<string> {
	ensureUploadDir();

	const sanitized = sanitizeTableName(filename);
	const uniqueName = `${Date.now()}_${randomUUID().substring(0, 8)}_${sanitized}`;
	const filePath = join(getUploadDir(), uniqueName);

	await pipeline(fileStream, createWriteStream(filePath));

	return filePath;
}

/**
 * Deletes a file from the upload directory.
 *
 * @param filePath - The path to the file to delete
 */
function deleteFile(filePath: string): void {
	if (existsSync(filePath)) {
		try {
			unlinkSync(filePath);
		} catch {
			// Ignore deletion errors
		}
	}
}

// ============================================================================
// DuckDB Registration
// ============================================================================

/**
 * Registers a file in DuckDB as a queryable table or view.
 *
 * @param filePath - Path to the saved file
 * @param format - The file format (csv, parquet, json)
 * @param tableName - Name to use for the table/view
 * @returns The created table name (may differ if name collision)
 */
async function registerFileInDuckDB(
	filePath: string,
	format: FileFormat,
	tableName: string
): Promise<string> {
	// Escape the file path for SQL
	const escapedPath = filePath.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

	let registerSql: string;

	switch (format) {
		case 'csv':
			registerSql = `
				CREATE TABLE IF NOT EXISTS "${tableName}" AS
				SELECT * FROM read_csv_auto('${escapedPath}')
			`;
			break;

		case 'parquet':
			registerSql = `
				CREATE TABLE IF NOT EXISTS "${tableName}" AS
				SELECT * FROM read_parquet('${escapedPath}')
			`;
			break;

		case 'json':
			registerSql = `
				CREATE TABLE IF NOT EXISTS "${tableName}" AS
				SELECT * FROM read_json_auto('${escapedPath}')
			`;
			break;

		default:
			throw new Error(`Unsupported format: ${format}`);
	}

	await run(registerSql);

	// Check if table was created with data
	const countResult = await get<{ count: number }>(
		`SELECT COUNT(*) as count FROM "${tableName}"`
	);

	return tableName;
}

/**
 * Gets the schema of a table in DuckDB.
 *
 * @param tableName - The table name to describe
 * @returns Array of column name and type
 */
async function getTableSchema(
	tableName: string
): Promise<{ name: string; type: string }[]> {
	const result = await all<{ column_name: string; data_type: string }>(
		`SELECT column_name, data_type
		 FROM information_schema.columns
		 WHERE table_name = $1
		 ORDER BY ordinal_position`,
		[tableName]
	);

	return result.map((r) => ({
		name: r.column_name,
		type: r.data_type
	}));
}

/**
 * Gets the row count of a table.
 *
 * @param tableName - The table name
 * @returns The number of rows
 */
async function getRowCount(tableName: string): Promise<number> {
	const result = await get<{ count: number }>(
		`SELECT COUNT(*) as count FROM "${tableName}"`
	);
	return result?.count ?? 0;
}

// ============================================================================
// Main API
// ============================================================================

/**
 * Processes an uploaded file: saves it and registers it in DuckDB.
 *
 * @param fileStream - The uploaded file stream
 * @param filename - The original filename
 * @param connectionName - Name for the connection (optional)
 * @returns Registration result with connection ID, table name, schema, and row count
 */
export async function processFileUpload(
	fileStream: Readable,
	filename: string,
	connectionName?: string
): Promise<FileRegistrationResult> {
	// Detect format
	const format = detectFileFormat(filename);
	if (!format) {
		throw new Error(
			`Unsupported file format. Supported formats: CSV, Parquet, JSON. ` +
			`File: ${filename}`
		);
	}

	// Generate table name
	const baseTableName = sanitizeTableName(filename);
	let tableName = baseTableName;

	// Check for name collision and generate unique name if needed
	const existing = await get<{ name: string }>(
		`SELECT table_name as name FROM information_schema.tables
		 WHERE table_name = $1`,
		[tableName]
	);

	if (existing) {
		tableName = `${baseTableName}_${randomUUID().substring(0, 8)}`;
	}

	let savedFilePath: string | null = null;

	try {
		// Save the uploaded file
		savedFilePath = await saveUploadedFile(fileStream, filename);

		// Register in DuckDB
		await registerFileInDuckDB(savedFilePath, format, tableName);

		// Get schema
		const schema = await getTableSchema(tableName);

		// Get row count
		const rowCount = await getRowCount(tableName);

		// Create a connection record for this file
		const name = connectionName || `File: ${filename}`;
		const connection = await createConnection({
			name,
			type: 'file',
			config: {
				filePath: savedFilePath,
				fileName: filename,
				format
			}
		});

		return {
			connectionId: connection.id,
			tableName,
			schema,
			rowCount
		};
	} catch (error) {
		// Clean up the saved file on failure
		if (savedFilePath) {
			deleteFile(savedFilePath);
		}

		// Also drop the table if it was created
		if (tableName) {
			try {
				await run(`DROP TABLE IF EXISTS "${tableName}"`);
			} catch {
				// Ignore cleanup errors
			}
		}

		throw error;
	}
}

/**
 * Validates that a file path exists and is readable.
 *
 * @param filePath - Path to validate
 * @returns true if valid, false otherwise
 */
export function isValidFilePath(filePath: string): boolean {
	return existsSync(filePath);
}

/**
 * Re-registers a file-based connection in DuckDB.
 * Used when re-loading a pipeline that references a file.
 *
 * @param connectionId - The connection ID
 * @returns The table name if successful
 */
export async function reRegisterFileConnection(
	connectionId: string
): Promise<string> {
	const connection = await getConnectionWithCredentials(connectionId);

	if (!connection || connection.type !== 'file') {
		throw new Error('Connection not found or not a file connection');
	}

	const fileConfig = connection.config as { filePath: string; fileName: string; format: FileFormat };

	if (!isValidFilePath(fileConfig.filePath)) {
		throw new Error(`Source file not found: ${fileConfig.filePath}`);
	}

	const tableName = sanitizeTableName(fileConfig.fileName);
	await registerFileInDuckDB(fileConfig.filePath, fileConfig.format, tableName);

	return tableName;
}
