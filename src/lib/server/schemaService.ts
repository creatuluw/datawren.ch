/**
 * Schema Service - Schema introspection for DuckDB data sources
 * Phase: Core Services (core-004)
 *
 * Returns schema information for any registered data in DuckDB.
 * Uses information_schema and DESCRIBE queries.
 */

import { all, get } from './duckdb';
import type { SchemaInfo, SchemaTable, SchemaColumn, ConnectionId } from '$lib/types/ingest';
import { toConnectionId } from '$lib/types/ingest';

// ============================================================================
// Types
// ============================================================================

/** Internal schema column row */
interface SchemaColumnRow {
	column_name: string;
	data_type: string;
	table_name: string;
	table_schema: string;
}

// ============================================================================
// Schema Caching
// ============================================================================

/** Cache for schema results (connectionId -> schema) */
const schemaCache = new Map<string, { schema: SchemaInfo; timestamp: number }>();

/** Cache TTL in milliseconds (30 seconds) */
const CACHE_TTL_MS = 30_000;

/** Checks if cached schema is still valid */
function isCacheValid(connectionId: string): boolean {
	const cached = schemaCache.get(connectionId);
	if (!cached) return false;
	return Date.now() - cached.timestamp < CACHE_TTL_MS;
}

// ============================================================================
// Core Schema Introspection
// ============================================================================

/**
 * Gets all user tables (non-internal) from DuckDB.
 * Excludes _dw_* prefixed internal tables.
 */
async function getUserTables(): Promise<string[]> {
	const rows = await all<{ table_name: string }>(`
		SELECT table_name
		FROM information_schema.tables
		WHERE table_schema = 'main'
		  AND table_type IN ('BASE TABLE', 'VIEW')
		  AND table_name NOT LIKE '\\_dw\\_%'
		ORDER BY table_name
	`);
	return rows.map((r) => r.table_name);
}

/**
 * Gets columns for a specific table.
 */
async function getTableColumns(tableName: string): Promise<SchemaColumn[]> {
	const rows = await all<SchemaColumnRow>(
		`SELECT column_name, data_type
		 FROM information_schema.columns
		 WHERE table_schema = 'main' AND table_name = $1
		 ORDER BY ordinal_position`,
		[tableName]
	);

	return rows.map((r) => ({
		name: r.column_name,
		type: r.data_type
	}));
}

/**
 * Gets the full schema for a specific table (table + columns).
 */
async function getTableSchema(tableName: string): Promise<SchemaTable> {
	const columns = await getTableColumns(tableName);
	return {
		name: tableName,
		columns
	};
}

// ============================================================================
// Main API
// ============================================================================

/**
 * Gets schema information for all sources.
 * Returns a SchemaInfo for each connection with its tables.
 * Results are cached for 30 seconds.
 *
 * @param connectionId - Optional connection ID to filter schema
 * @returns Full schema tree for all sources
 */
export async function getSchema(connectionId?: ConnectionId): Promise<SchemaInfo[]> {
	// If connectionId specified and cached, return early
	if (connectionId && isCacheValid(connectionId)) {
		const cached = schemaCache.get(connectionId)!;
		return [cached.schema];
	}

	// Get all user tables
	const tableNames = await getUserTables();

	// Build schema for each table
	const tables: SchemaTable[] = [];
	for (const name of tableNames) {
		const tableSchema = await getTableSchema(name);
		tables.push(tableSchema);
	}

	// For now, we return a single "default" source since connections
	// don't yet have their own schemas tracked separately.
	const schemaInfo: SchemaInfo = {
		source: 'default',
		connectionId: connectionId
			? toConnectionId(connectionId)
			: toConnectionId('00000000-0000-0000-0000-000000000000'),
		tables
	};

	// Cache the result
	if (connectionId) {
		schemaCache.set(connectionId, { schema: schemaInfo, timestamp: Date.now() });
	}

	return [schemaInfo];
}

/**
 * Gets schema for a specific connection.
 * Returns cached result if available and valid.
 *
 * @param connectionId - The connection ID
 * @returns Schema info for the connection
 */
export async function getSchemaForConnection(
	connectionId: ConnectionId
): Promise<SchemaInfo | null> {
	if (isCacheValid(connectionId)) {
		const cached = schemaCache.get(connectionId)!;
		return cached.schema;
	}

	const schemas = await getSchema(connectionId);
	return schemas[0] || null;
}

/**
 * Refreshes schema cache for a specific connection.
 * Call this after pipeline execution or schema changes.
 *
 * @param connectionId - The connection ID to invalidate
 */
export function invalidateSchemaCache(connectionId?: string): void {
	if (connectionId) {
		schemaCache.delete(connectionId);
	} else {
		schemaCache.clear();
	}
}

/**
 * Gets schema for a specific table only.
 * Useful for lazy-loading column details on expand.
 *
 * @param tableName - The table name
 * @returns Table schema or null if not found
 */
export async function getTableSchemaOnly(tableName: string): Promise<SchemaTable | null> {
	const rows = await all<{ table_name: string }>(
		`SELECT table_name FROM information_schema.tables
		 WHERE table_schema = 'main' AND table_name = $1
		   AND table_name NOT LIKE '\\_dw\\_%'`,
		[tableName]
	);

	if (rows.length === 0) {
		return null;
	}

	return getTableSchema(tableName);
}

/**
 * Gets DuckDB's DESCRIBE output for a table.
 * Provides detailed type information.
 *
 * @param tableName - The table name
 * @returns DESCRIBE output rows
 */
export async function describeTable(
	tableName: string
): Promise<{ field: string; type: string; null: string; key: string; default: string }[]> {
	const rows = await all<{
		field: string;
		type: string;
		null: string;
		key: string;
		default: string;
	}>(`DESCRIBE "${tableName}"`);
	return rows;
}
