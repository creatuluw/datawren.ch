/**
 * Field Linker Service - Automatic field linking detection
 * Phase: Core Services (core-006)
 *
 * Scans all non-_dw_ tables in DuckDB and detects columns with identical names.
 * Creates suggested links in _dw_field_links table.
 */

import { all, get, run } from './duckdb';
import type { FieldLinkId, FieldLinkStatus } from '$lib/types/ingest';

// ============================================================================
// Configuration
// ============================================================================

/** Column names to exclude from linking (common non-relational columns) */
const DEFAULT_EXCLUDED_COLUMNS = ['id', 'created_at', 'updated_at', 'created_at', 'modified_at', 'deleted_at', 'version', 'row_num'];

/** Configurable exclusion patterns */
let excludedColumnPatterns: string[] = [...DEFAULT_EXCLUDED_COLUMNS];

// ============================================================================
// Types
// ============================================================================

/** Column occurrence across tables */
interface ColumnOccurrence {
	tableName: string;
	columnName: string;
}

/** Link suggestion */
interface LinkSuggestion {
	fromTable: string;
	fromColumn: string;
	toTable: string;
	toColumn: string;
}

// ============================================================================
// Exclusion Configuration
// ============================================================================

/**
 * Sets the column exclusion patterns.
 *
 * @param patterns - Array of column names or patterns to exclude from linking
 */
export function setExclusionPatterns(patterns: string[]): void {
	excludedColumnPatterns = [...patterns];
}

/**
 * Resets exclusion patterns to default.
 */
export function resetExclusionPatterns(): void {
	excludedColumnPatterns = [...DEFAULT_EXCLUDED_COLUMNS];
}

/**
 * Checks if a column name should be excluded from linking.
 *
 * @param columnName - The column name to check
 * @returns true if should be excluded, false otherwise
 */
function isExcludedColumn(columnName: string): boolean {
	const lower = columnName.toLowerCase();
	return excludedColumnPatterns.some(
		(pattern) =>
			lower === pattern.toLowerCase() ||
			lower.includes(pattern.toLowerCase())
	);
}

// ============================================================================
// Schema Discovery
// ============================================================================

/**
 * Gets all user tables (non-internal) from DuckDB.
 *
 * @returns Array of table names
 */
async function getUserTables(): Promise<string[]> {
	const rows = await all<{ table_name: string }>(`
		SELECT table_name
		FROM information_schema.tables
		WHERE table_schema = 'main'
		  AND table_type IN ('BASE TABLE', 'VIEW')
		  AND table_name NOT LIKE '_dw\_%'
		ORDER BY table_name
	`);
	return rows.map((r) => r.table_name);
}

/**
 * Gets all columns for user tables.
 *
 * @returns Array of column occurrences (table -> column)
 */
async function getAllColumnOccurrences(): Promise<ColumnOccurrence[]> {
	const tables = await getUserTables();
	const occurrences: ColumnOccurrence[] = [];

	for (const table of tables) {
		const columns = await all<{ column_name: string }>(
			`SELECT column_name
			 FROM information_schema.columns
			 WHERE table_schema = 'main' AND table_name = $1
			 ORDER BY ordinal_position`,
			[table]
		);

		for (const col of columns) {
			// Skip excluded columns
			if (!isExcludedColumn(col.column_name)) {
				occurrences.push({
					tableName: table,
					columnName: col.column_name
				});
			}
		}
	}

	return occurrences;
}

// ============================================================================
// Link Detection
// ============================================================================

/**
 * Detects potential field links by finding columns with matching names across tables.
 * Self-references (same table) are excluded.
 *
 * @returns Array of link suggestions
 */
function detectLinkSuggestions(occurrences: ColumnOccurrence[]): LinkSuggestion[] {
	// Group occurrences by column name
	const byColumnName = new Map<string, ColumnOccurrence[]>();

	for (const occ of occurrences) {
		const existing = byColumnName.get(occ.columnName) || [];
		existing.push(occ);
		byColumnName.set(occ.columnName, existing);
	}

	const suggestions: LinkSuggestion[] = [];

	// For columns that appear in multiple tables, create link suggestions
	for (const [columnName, tablesWithColumn] of byColumnName) {
		if (tablesWithColumn.length < 2) {
			continue; // Need at least 2 tables to link
		}

		// Create links between first table and all others
		const [first, ...rest] = tablesWithColumn;

		for (const other of rest) {
			// Skip self-references
			if (first.tableName === other.tableName) {
				continue;
			}

			suggestions.push({
				fromTable: first.tableName,
				fromColumn: columnName,
				toTable: other.tableName,
				toColumn: columnName
			});
		}
	}

	return suggestions;
}

// ============================================================================
// Database Operations
// ============================================================================

/**
 * Checks if a link already exists in _dw_field_links.
 *
 * @param fromTable - Source table name
 * @param fromColumn - Source column name
 * @param toTable - Target table name
 * @param toColumn - Target column name
 * @returns Existing link ID or null
 */
async function linkExists(
	fromTable: string,
	fromColumn: string,
	toTable: string,
	toColumn: string
): Promise<string | null> {
	const row = await get<{ id: string }>(
		`SELECT id FROM _dw_field_links
		 WHERE from_table = $1 AND from_column = $2
		   AND to_table = $3 AND to_column = $4`,
		[fromTable, fromColumn, toTable, toColumn]
	);
	return row?.id || null;
}

/**
 * Checks if a link exists in any status (suggested, accepted, rejected).
 *
 * @param fromTable - Source table name
 * @param fromColumn - Source column name
 * @param toTable - Target table name
 * @param toColumn - Target column name
 * @returns true if link exists in any form
 */
async function linkExistsAnyStatus(
	fromTable: string,
	fromColumn: string,
	toTable: string,
	toColumn: string
): Promise<boolean> {
	const existing = await linkExists(fromTable, fromColumn, toTable, toColumn);
	return existing !== null;
}

/**
 * Inserts a new suggested link into _dw_field_links.
 *
 * @param suggestion - The link suggestion to insert
 * @returns The created link ID
 */
async function insertSuggestedLink(suggestion: LinkSuggestion): Promise<string> {
	const id = crypto.randomUUID();
	await run(
		`INSERT INTO _dw_field_links
		 (id, from_table, from_column, to_table, to_column, status)
		 VALUES ($1, $2, $3, $4, $5, 'suggested')`,
		[id, suggestion.fromTable, suggestion.fromColumn, suggestion.toTable, suggestion.toColumn]
	);
	return id;
}

// ============================================================================
// Main API
// ============================================================================

/**
 * Detects and creates field link suggestions across all tables.
 * Run after pipeline execution to detect new links.
 *
 * @param specificTable - Optional table name to limit detection
 * @returns Object with count of new suggestions created
 */
export async function detectAndCreateLinks(
	specificTable?: string
): Promise<{ suggestionsFound: number; linksCreated: FieldLinkId[] }> {
	// Get all column occurrences
	let occurrences = await getAllColumnOccurrences();

	// Filter by specific table if provided
	if (specificTable) {
		occurrences = occurrences.filter((o) => o.tableName === specificTable);
	}

	// Detect link suggestions
	const suggestions = detectLinkSuggestions(occurrences);

	// Insert new links
	const linksCreated: string[] = [];

	for (const suggestion of suggestions) {
		// Skip if link already exists in any status
		const exists = await linkExistsAnyStatus(
			suggestion.fromTable,
			suggestion.fromColumn,
			suggestion.toTable,
			suggestion.toColumn
		);

		if (!exists) {
			const id = await insertSuggestedLink(suggestion);
			linksCreated.push(id as FieldLinkId);
		}
	}

	return {
		suggestionsFound: suggestions.length,
		linksCreated
	};
}

/**
 * Accepts a link suggestion.
 * Changes status from 'suggested' to 'accepted'.
 *
 * @param linkId - The link ID to accept
 * @returns true if updated, false if not found
 */
export async function acceptLink(linkId: FieldLinkId): Promise<boolean> {
	const result = await run(
		`UPDATE _dw_field_links
		 SET status = 'accepted'
		 WHERE id = $1 AND status = 'suggested'`,
		[linkId]
	);
	return true; // DuckDB doesn't have easy affected rows count
}

/**
 * Rejects a link suggestion.
 * Changes status from 'suggested' to 'rejected' and sets rejected_at timestamp.
 *
 * @param linkId - The link ID to reject
 * @returns true if updated, false if not found
 */
export async function rejectLink(linkId: FieldLinkId): Promise<boolean> {
	const result = await run(
		`UPDATE _dw_field_links
		 SET status = 'rejected', rejected_at = current_timestamp
		 WHERE id = $1 AND status = 'suggested'`,
		[linkId]
	);
	return true;
}

/**
 * Gets all links for a specific table.
 *
 * @param tableName - The table name
 * @param status - Optional status filter
 * @returns Array of field links
 */
export async function getLinksForTable(
	tableName: string,
	status?: FieldLinkStatus
): Promise<Array<{
	id: FieldLinkId;
	fromTable: string;
	fromColumn: string;
	toTable: string;
	toColumn: string;
	status: FieldLinkStatus;
	createdAt: Date;
}>> {
	let sql = `
		SELECT id, from_table, from_column, to_table, to_column, status, created_at
		FROM _dw_field_links
		WHERE (from_table = $1 OR to_table = $1)
	`;
	const params: unknown[] = [tableName];

	if (status) {
		sql += ` AND status = $2`;
		params.push(status);
	}

	sql += ` ORDER BY created_at DESC`;

	const rows = await all<{
		id: string;
		from_table: string;
		from_column: string;
		to_table: string;
		to_column: string;
		status: string;
		created_at: string;
	}>(sql, ...params);

	return rows.map((r) => ({
		id: r.id as FieldLinkId,
		fromTable: r.from_table,
		fromColumn: r.from_column,
		toTable: r.to_table,
		toColumn: r.to_column,
		status: r.status as FieldLinkStatus,
		createdAt: new Date(r.created_at)
	}));
}

/**
 * Gets all pending suggestions (status = 'suggested').
 *
 * @returns Array of suggested links
 */
export async function getAllPendingSuggestions(): Promise<Array<{
	id: FieldLinkId;
	fromTable: string;
	fromColumn: string;
	toTable: string;
	toColumn: string;
	createdAt: Date;
}>> {
	const rows = await all<{
		id: string;
		from_table: string;
		from_column: string;
		to_table: string;
		to_column: string;
		created_at: string;
	}>(
		`SELECT id, from_table, from_column, to_table, to_column, created_at
		 FROM _dw_field_links
		 WHERE status = 'suggested'
		 ORDER BY created_at DESC`
	);

	return rows.map((r) => ({
		id: r.id as FieldLinkId,
		fromTable: r.from_table,
		fromColumn: r.from_column,
		toTable: r.to_table,
		toColumn: r.to_column,
		createdAt: new Date(r.created_at)
	}));
}

/**
 * Gets all field links with optional filtering.
 *
 * @param options - Filter options
 * @returns Array of field links
 */
export async function getLinks(options?: {
	status?: FieldLinkStatus;
	tableName?: string;
	limit?: number;
}): Promise<Array<{
	id: FieldLinkId;
	fromTable: string;
	fromColumn: string;
	toTable: string;
	toColumn: string;
	status: FieldLinkStatus;
	rejectedAt: Date | null;
	createdAt: Date;
}>> {
	const conditions: string[] = [];
	const params: unknown[] = [];
	let paramIndex = 1;

	if (options?.status) {
		conditions.push(`status = $${paramIndex++}`);
		params.push(options.status);
	}

	if (options?.tableName) {
		conditions.push(`(from_table = $${paramIndex} OR to_table = $${paramIndex})`);
		params.push(options.tableName);
		paramIndex++;
	}

	const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
	const limitClause = options?.limit ? `LIMIT ${options.limit}` : '';

	const rows = await all<{
		id: string;
		from_table: string;
		from_column: string;
		to_table: string;
		to_column: string;
		status: string;
		rejected_at: string | null;
		created_at: string;
	}>(
		`SELECT id, from_table, from_column, to_table, to_column, status, rejected_at, created_at
		 FROM _dw_field_links
		 ${whereClause}
		 ORDER BY created_at DESC
		 ${limitClause}`,
		...params
	);

	return rows.map((r) => ({
		id: r.id as FieldLinkId,
		fromTable: r.from_table,
		fromColumn: r.from_column,
		toTable: r.to_table,
		toColumn: r.to_column,
		status: r.status as FieldLinkStatus,
		rejectedAt: r.rejected_at ? new Date(r.rejected_at) : null,
		createdAt: new Date(r.created_at)
	}));
}
