/**
 * API Connector - Handles REST API data source connections
 * Phase: Core Services (core-003)
 *
 * Fetches REST endpoints, validates JSON responses, infers schema,
 * and registers data as tables in DuckDB.
 */

import { run } from './duckdb';
import { createConnection } from './connectionService';
import { randomUUID } from 'crypto';
import { sanitizeTableName } from './fileConnector';

// ============================================================================
// Configuration
// ============================================================================

/** Default maximum rows to ingest from API responses */
const DEFAULT_ROW_LIMIT = 10000;

/** Environment variable for row limit */
const ROW_LIMIT_ENV_VAR = 'DATAWREN_API_ROW_LIMIT';

/** Get the configured row limit */
export function getRowLimit(): number {
	return parseInt(process.env[ROW_LIMIT_ENV_VAR] || String(DEFAULT_ROW_LIMIT), 10);
}

// ============================================================================
// Types
// ============================================================================

/** API connection configuration */
export interface ApiConnectionConfig {
	url: string;
	method: 'GET' | 'POST';
	headers: Record<string, string>;
	body?: string;
	responsePath?: string;
}

/** Result of registering API data in DuckDB */
export interface ApiRegistrationResult {
	connectionId: string;
	tableName: string;
	schema: { name: string; type: string }[];
	rowCount: number;
	truncated: boolean;
}

// ============================================================================
// JSON Schema Inference
// ============================================================================

function inferColumnType(value: unknown): string {
	if (value === null || value === undefined) {
		return 'VARCHAR';
	}

	if (typeof value === 'number') {
		if (Number.isInteger(value)) {
			if (value > 2147483647 || value < -2147483648) {
				return 'BIGINT';
			}
			return 'INTEGER';
		}
		return 'DOUBLE';
	}

	if (typeof value === 'boolean') {
		return 'BOOLEAN';
	}

	if (value instanceof Date) {
		return 'TIMESTAMP';
	}

	return 'VARCHAR';
}

function inferSchema(rows: Record<string, unknown>[]): { name: string; type: string }[] {
	if (rows.length === 0) {
		return [];
	}

	const columns = new Map<string, string>();

	for (const row of rows) {
		for (const [key, value] of Object.entries(row)) {
			if (!columns.has(key)) {
				columns.set(key, inferColumnType(value));
			}
		}
	}

	return Array.from(columns.entries()).map(([name, type]) => ({ name, type }));
}

function extractArray(data: unknown, responsePath?: string): unknown[] | null {
	if (!responsePath) {
		return findFirstArray(data);
	}

	const parts = responsePath.split('.');
	let current: unknown = data;

	for (const part of parts) {
		if (current === null || current === undefined) {
			return null;
		}

		if (typeof current !== 'object') {
			return null;
		}

		current = (current as Record<string, unknown>)[part];
	}

	if (Array.isArray(current)) {
		return current;
	}

	return null;
}

function findFirstArray(obj: unknown): unknown[] | null {
	if (Array.isArray(obj)) {
		return obj;
	}

	if (obj !== null && typeof obj === 'object') {
		for (const value of Object.values(obj as Record<string, unknown>)) {
			const found = findFirstArray(value);
			if (found !== null) {
				return found;
			}
		}
	}

	return null;
}

// ============================================================================
// HTTP Fetching
// ============================================================================

async function fetchApiData(config: ApiConnectionConfig): Promise<unknown> {
	const { url, method, headers, body } = config;

	const requestOptions: RequestInit = {
		method,
		headers: {
			'Content-Type': 'application/json',
			...headers
		}
	};

	if (body && method === 'POST') {
		requestOptions.body = body;
	}

	const response = await fetch(url, requestOptions);

	if (!response.ok) {
		throw new Error(`API request failed with status ${response.status}: ${response.statusText}`);
	}

	const contentType = response.headers.get('content-type') || '';

	if (!contentType.includes('application/json')) {
		const text = await response.text();
		throw new Error(
			`Expected JSON response but got content-type '${contentType}'. ` +
				`Response preview: ${text.substring(0, 200)}`
		);
	}

	return response.json();
}

// ============================================================================
// DuckDB Registration
// ============================================================================

async function registerDataInDuckDB(
	data: Record<string, unknown>[],
	tableName: string,
	schema: { name: string; type: string }[]
): Promise<number> {
	if (data.length === 0) {
		const columns = schema.map((c) => `"${c.name}" ${c.type}`).join(', ');
		await run(`CREATE TABLE "${tableName}" (${columns})`);
		return 0;
	}

	const columns = schema.map((c) => `"${c.name}"`).join(', ');
	let inserted = 0;

	for (const row of data) {
		const values = schema.map((c) => {
			const value = row[c.name];
			if (value === null || value === undefined) {
				return 'NULL';
			}
			if (typeof value === 'string') {
				return `'${value.replace(/'/g, "''")}'`;
			}
			if (typeof value === 'boolean') {
				return value ? 'TRUE' : 'FALSE';
			}
			return String(value);
		});

		await run(`INSERT INTO "${tableName}" (${columns}) VALUES (${values.join(', ')})`);
		inserted++;
	}

	return inserted;
}

async function createTableFromSchema(
	tableName: string,
	schema: { name: string; type: string }[]
): Promise<void> {
	const columns = schema.map((c) => `"${c.name}" ${c.type}`).join(', ');
	await run(`CREATE TABLE "${tableName}" (${columns})`);
}

// ============================================================================
// Main API
// ============================================================================

export async function fetchAndRegisterApiData(
	config: ApiConnectionConfig,
	connectionName?: string
): Promise<ApiRegistrationResult> {
	const rawData = await fetchApiData(config);
	const arrayData = extractArray(rawData, config.responsePath);

	if (!arrayData) {
		throw new Error(
			`No array found in API response. ` +
				`${config.responsePath ? `Path '${config.responsePath}' did not yield an array. ` : ''}` +
				`Response structure: ${JSON.stringify(rawData).substring(0, 200)}`
		);
	}

	if (!Array.isArray(arrayData)) {
		throw new Error(
			`Expected array at response path '${config.responsePath || 'root'}', ` +
				`but got ${typeof arrayData}`
		);
	}

	const schema = inferSchema(arrayData as Record<string, unknown>[]);

	if (schema.length === 0) {
		throw new Error('Could not infer schema from API response (empty data)');
	}

	const rowLimit = getRowLimit();
	let truncated = false;
	let data = arrayData as Record<string, unknown>[];

	if (data.length > rowLimit) {
		data = data.slice(0, rowLimit);
		truncated = true;
	}

	let tableName = `api_${Date.now()}_${randomUUID().substring(0, 8)}`;
	tableName = sanitizeTableName(tableName);

	try {
		await createTableFromSchema(tableName, schema);
		const rowCount = await registerDataInDuckDB(data, tableName, schema);

		const name = connectionName || `API: ${config.url}`;
		const connection = await createConnection({
			name,
			type: 'api',
			config: {
				url: config.url,
				method: config.method,
				headers: config.headers,
				body: config.body,
				responsePath: config.responsePath
			}
		});

		return {
			connectionId: connection.id,
			tableName,
			schema,
			rowCount,
			truncated
		};
	} catch (error) {
		try {
			await run(`DROP TABLE IF EXISTS "${tableName}"`);
		} catch {
			// Ignore cleanup errors
		}
		throw error;
	}
}

export async function refreshApiConnection(connectionId: string): Promise<ApiRegistrationResult> {
	const { getConnectionWithCredentials } = await import('./connectionService');

	const connection = await getConnectionWithCredentials(connectionId as any);

	if (!connection || connection.type !== 'api') {
		throw new Error('Connection not found or not an API connection');
	}

	const apiConfig = connection.config as ApiConnectionConfig;
	const result = await fetchAndRegisterApiData(apiConfig, connection.name);

	return result;
}
