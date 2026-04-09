/**
 * Query Service - SQL query execution with pagination
 * Phase: Core Services (core-005)
 *
 * Executes SQL queries against DuckDB with preview pagination.
 * Handles syntax errors and logs executions to _dw_ingest_log.
 */

import type { QueryResult } from '$lib/types/ingest';
import { getConnection, run } from './duckdb';

// ============================================================================
// Configuration
// ============================================================================

/** Default preview page size */
const DEFAULT_PAGE_SIZE = 1000;

/** Max preview page size */
const MAX_PAGE_SIZE = 1000;

// ============================================================================
// Query Parsing
// ============================================================================

/**
 * Checks if a SQL query already has a LIMIT clause.
 *
 * @param sql - The SQL query
 * @returns true if query has LIMIT
 */
function hasLimit(sql: string): boolean {
	const upper = sql.toUpperCase();
	// Simple check - look for LIMIT keyword outside strings
	let inString = false;
	for (let i = 0; i < upper.length; i++) {
		const char = upper[i];
		if (char === "'" && upper[i - 1] !== "\\") {
			inString = !inString;
		}
		if (!inString && upper.substring(i, i + 6) === 'LIMIT ') {
			return true;
		}
	}
	return false;
}

/**
 * Checks if a SQL query already has an OFFSET clause.
 *
 * @param sql - The SQL query
 * @returns true if query has OFFSET
 */
function hasOffset(sql: string): boolean {
	const upper = sql.toUpperCase();
	let inString = false;
	for (let i = 0; i < upper.length; i++) {
		const char = upper[i];
		if (char === "'" && upper[i - 1] !== "\\") {
			inString = !inString;
		}
		if (!inString && upper.substring(i, i + 7) === 'OFFSET ') {
			return true;
		}
	}
	return false;
}

/**
 * Adds LIMIT and OFFSET to a query for pagination.
 *
 * @param sql - The original SQL query
 * @param page - Page number (0-indexed)
 * @param pageSize - Number of rows per page
 * @returns Modified query with LIMIT and OFFSET
 */
function paginateQuery(sql: string, page: number, pageSize: number): string {
	const offset = page * pageSize;

	if (hasLimit(sql)) {
		// Query already has LIMIT, don't modify it
		// Just add OFFSET if not present
		if (!hasOffset(sql)) {
			return `${sql.trim()} OFFSET ${offset}`;
		}
		return sql;
	}

	// Remove trailing semicolon if present
	const cleanSql = sql.trim().replace(/;$/, '');

	return `${cleanSql} LIMIT ${pageSize} OFFSET ${offset}`;
}

/**
 * Extracts the LIMIT value from a query if present.
 *
 * @param sql - The SQL query
 * @returns The limit value or null if not present
 */
function extractLimit(sql: string): number | null {
	const upper = sql.toUpperCase();
	let inString = false;

	for (let i = 0; i < upper.length; i++) {
		const char = upper[i];
		if (char === "'" && upper[i - 1] !== "\\") {
			inString = !inString;
		}
		if (!inString && upper.substring(i, i + 6) === 'LIMIT ') {
			const rest = upper.substring(i + 6).trim();
			const match = rest.match(/^(\d+)/);
			if (match) {
				return parseInt(match[1], 10);
			}
		}
	}
	return null;
}

// ============================================================================
// Query Execution
// ============================================================================

/**
 * Executes a SQL query and returns results.
 *
 * @param sql - The SQL query to execute
 * @param connectionId - Optional connection ID (for future multi-connection support)
 * @returns Query result with columns, rows, rowCount, and durationMs
 * @throws Structured error with message and position for syntax errors
 */
export async function executeQuery(
	sql: string,
	connectionId?: string
): Promise<QueryResult> {
	const startTime = Date.now();
	const db = await getConnection();

	try {
		const rows = await db.all(sql);
		const durationMs = Date.now() - startTime;

		// Extract column names from first row
		const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

		return {
			columns,
			rows: rows.map((row) => columns.map((col) => (row as Record<string, unknown>)[col])),
			rowCount: rows.length,
			durationMs
		};
	} catch (error) {
		const durationMs = Date.now() - startTime;

		// Parse DuckDB error into structured format
		const errorMessage = error instanceof Error ? error.message : String(error);

		// Try to extract position from error message
		const positionMatch = errorMessage.match(/line (\d+)/i);
		const position = positionMatch ? parseInt(positionMatch[1], 10) : undefined;

		throw {
			message: errorMessage,
			position,
			code: 'QUERY_ERROR'
		};
	}
}

/**
 * Executes a query in preview mode with pagination.
 * Adds LIMIT if not present and applies OFFSET for page navigation.
 *
 * @param sql - The SQL query
 * @param page - Page number (0-indexed), default 0
 * @param pageSize - Rows per page, default 1000, max 1000
 * @returns Paginated query result
 */
export async function executePreviewQuery(
	sql: string,
	page: number = 0,
	pageSize: number = DEFAULT_PAGE_SIZE
): Promise<QueryResult> {
	const startTime = Date.now();
	const db = await getConnection();

	// Cap page size at maximum
	const cappedPageSize = Math.min(pageSize, MAX_PAGE_SIZE);

	// Paginate the query
	const paginatedSql = paginateQuery(sql, page, cappedPageSize);

	try {
		const rows = await db.all(paginatedSql);
		const durationMs = Date.now() - startTime;

		// Extract column names
		const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

		return {
			columns,
			rows: rows.map((row) => columns.map((col) => (row as Record<string, unknown>)[col])),
			rowCount: rows.length,
			durationMs
		};
	} catch (error) {
		const durationMs = Date.now() - startTime;
		const errorMessage = error instanceof Error ? error.message : String(error);

		throw {
			message: errorMessage,
			position: undefined,
			code: 'QUERY_ERROR'
		};
	}
}

/**
 * Gets the total row count for a query (without LIMIT).
 * Used for pagination UI.
 *
 * @param sql - The SQL query
 * @returns Total row count
 */
export async function getQueryRowCount(sql: string): Promise<number> {
	// Wrap query in COUNT(*)
	// Remove existing LIMIT/OFFSET first
	let cleanSql = sql.trim();
	if (cleanSql.endsWith(';')) {
		cleanSql = cleanSql.slice(0, -1);
	}

	// Check if it's a SELECT statement
	const upper = cleanSql.toUpperCase();
	if (!upper.startsWith('SELECT')) {
		throw new Error('Can only count rows for SELECT queries');
	}

	const countSql = `SELECT COUNT(*) as cnt FROM (${cleanSql})`;

	try {
		const db = await getConnection();
		const result = await db.all(countSql);
		return result[0] ? Number((result[0] as { cnt: unknown }).cnt) : 0;
	} catch {
		// If count fails, return -1 to indicate unknown
		return -1;
	}
}

/**
 * Validates a SQL query without executing it.
 * Checks for basic syntax errors.
 *
 * @param sql - The SQL query to validate
 * @returns Object with isValid flag and error message if invalid
 */
export function validateQuery(sql: string): { isValid: boolean; error?: string } {
	if (!sql || sql.trim().length === 0) {
		return { isValid: false, error: 'Query cannot be empty' };
	}

	const upper = sql.trim().toUpperCase();

	if (!upper.startsWith('SELECT') && !upper.startsWith('WITH')) {
		return { isValid: false, error: 'Only SELECT queries are allowed for preview' };
	}

	// Basic parentheses matching
	let depth = 0;
	for (let i = 0; i < sql.length; i++) {
		if (sql[i] === '(') depth++;
		if (sql[i] === ')') depth--;
		if (depth < 0) {
			return { isValid: false, error: 'Unmatched closing parenthesis' };
		}
	}

	if (depth !== 0) {
		return { isValid: false, error: 'Unmatched opening parenthesis' };
	}

	return { isValid: true };
}

/**
 * Logs a query execution to the _dw_ingest_log table.
 *
 * @param pipelineId - The pipeline ID (optional)
 * @param sql - The executed SQL
 * @param status - Execution status ('success' or 'failed')
 * @param rowCount - Number of rows affected (for INSERT/UPDATE) or returned (for SELECT)
 * @param errorText - Error message if failed
 * @param executionTrigger - What triggered the execution
 */
export async function logExecution(
	pipelineId: string | null,
	sql: string,
	status: 'running' | 'success' | 'failed',
	rowCount?: number,
	errorText?: string,
	executionTrigger: 'manual' | 'scheduled' | 'webhook' = 'manual'
): Promise<void> {
	if (!pipelineId) return;

	const startedAt = new Date().toISOString();

	if (status === 'running') {
		await run(
			`INSERT INTO _dw_ingest_log (pipeline_id, started_at, status, execution_trigger)
			 VALUES ($1, $2, $3, $4)`,
			[pipelineId, startedAt, status, executionTrigger]
		);
	} else {
		// Update the most recent running log entry for this pipeline
		const durationMs = Date.now() - new Date(startedAt).getTime();

		await run(
			`UPDATE _dw_ingest_log
			 SET completed_at = $1,
			     status = $2,
			     row_count = $3,
			     error_text = $4,
			     duration_ms = $5
			 WHERE pipeline_id = $6 AND status = 'running'
			 ORDER BY started_at DESC
			 LIMIT 1`,
			[new Date().toISOString(), status, rowCount ?? null, errorText ?? null, durationMs, pipelineId]
		);
	}
}
