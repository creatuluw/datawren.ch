/**
 * DuckDB Service - Core database service for DataWren
 * Phase: Setup (setup-003)
 *
 * Manages the DuckDB instance lifecycle, schema initialization,
 * and provides a singleton connection for the application.
 */

import { Database, type Database as DuckDBDatabase } from 'duckdb-async';
import { existsSync, mkdirSync } from 'fs';
import { dirname, resolve } from 'path';

// ============================================================================
// Constants & Configuration
// ============================================================================

/** Default database file path relative to project root */
const DEFAULT_DB_PATH = './data/datawren.db';

/** Environment variable for database path */
const DB_PATH_ENV_VAR = 'DATAWREN_DB_PATH';

/** Internal schema name prefix */
const INTERNAL_SCHEMA = '_dw';

/** Get database file path from environment or use default */
export function getDatabasePath(): string {
	const envPath = process.env[DB_PATH_ENV_VAR];
	if (envPath) {
		return resolve(envPath);
	}
	return resolve(DEFAULT_DB_PATH);
}

// ============================================================================
// SQL DDL Statements (exported for testability)
// ============================================================================

/** SQL DDL for creating internal metadata tables */
export const INTERNAL_SCHEMA_DDL = `
-- Connection definitions with encrypted credentials
CREATE TABLE IF NOT EXISTS ${INTERNAL_SCHEMA}_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL,
    type VARCHAR NOT NULL CHECK (type IN ('database', 'file', 'api')),
    config JSON NOT NULL,
    status VARCHAR DEFAULT 'active' CHECK (status IN ('active', 'failed', 'stale')),
    last_tested_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT current_timestamp,
    updated_at TIMESTAMP DEFAULT current_timestamp
);

-- Saved ingest pipelines
CREATE TABLE IF NOT EXISTS ${INTERNAL_SCHEMA}_pipelines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL UNIQUE,
    connection_id UUID NOT NULL REFERENCES ${INTERNAL_SCHEMA}_connections(id),
    query_text VARCHAR NOT NULL,
    target_table VARCHAR NOT NULL,
    loading_mode VARCHAR NOT NULL CHECK (loading_mode IN ('on-demand', 'scheduled', 'event-driven')),
    schedule_config JSON,
    webhook_path VARCHAR,
    row_count BIGINT DEFAULT 0,
    column_count INTEGER DEFAULT 0,
    last_executed_at TIMESTAMP,
    last_execution_status VARCHAR CHECK (last_execution_status IN ('success', 'failed', 'running')),
    last_error_text VARCHAR,
    created_at TIMESTAMP DEFAULT current_timestamp,
    updated_at TIMESTAMP DEFAULT current_timestamp
);

-- Detected and confirmed field links
CREATE TABLE IF NOT EXISTS ${INTERNAL_SCHEMA}_field_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    from_table VARCHAR NOT NULL,
    from_column VARCHAR NOT NULL,
    to_table VARCHAR NOT NULL,
    to_column VARCHAR NOT NULL,
    status VARCHAR DEFAULT 'suggested' CHECK (status IN ('suggested', 'accepted', 'rejected')),
    rejected_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT current_timestamp
);

-- Execution history log
CREATE TABLE IF NOT EXISTS ${INTERNAL_SCHEMA}_ingest_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES ${INTERNAL_SCHEMA}_pipelines(id),
    started_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP,
    status VARCHAR NOT NULL CHECK (status IN ('running', 'success', 'failed')),
    row_count BIGINT,
    error_text VARCHAR,
    execution_trigger VARCHAR CHECK (execution_trigger IN ('manual', 'scheduled', 'webhook')),
    duration_ms INTEGER
);
`.trim();

/** SQL statements split for individual execution */
export const DDL_STATEMENTS = INTERNAL_SCHEMA_DDL
	.split(';')
	.map(s => s.split('\n').filter(line => !line.trim().startsWith('--')).join('\n').trim())
	.filter(s => s.length > 0);

// ============================================================================
// Singleton State
// ============================================================================

/** Singleton DuckDB database instance */
let dbInstance: DuckDBDatabase | null = null;

/** Flag to track if schema has been initialized */
let schemaInitialized = false;

/** Promise for initialization to prevent concurrent initialization */
let initPromise: Promise<void> | null = null;

// ============================================================================
// Service Functions
// ============================================================================

/**
 * Ensures the data directory exists for the database file.
 * Creates the directory if it doesn't exist.
 */
function ensureDataDirectory(): void {
	const dbPath = getDatabasePath();
	const dir = dirname(dbPath);

	if (!existsSync(dir)) {
		mkdirSync(dir, { recursive: true });
		console.log(`[duckdb] Created data directory: ${dir}`);
	}
}

/**
 * Creates a new DuckDB database instance.
 * Opens the database file at the configured path.
 *
 * @returns A promise resolving to the DuckDB database instance
 */
async function createDatabase(): Promise<DuckDBDatabase> {
	ensureDataDirectory();

	const dbPath = getDatabasePath();
	console.log(`[duckdb] Opening database at: ${dbPath}`);

	const db = await Database.create(dbPath);
	return db;
}

/**
 * Initializes the internal schema in DuckDB.
 * Creates all _dw_* tables if they don't exist.
 * This function is idempotent - calling it multiple times is safe.
 *
 * @param db - The DuckDB database instance
 */
async function initializeSchema(db: DuckDBDatabase): Promise<void> {
	if (schemaInitialized) {
		return;
	}

	console.log('[duckdb] Initializing internal schema...');

	for (const statement of DDL_STATEMENTS) {
		await db.run(statement);
	}

	schemaInitialized = true;
	console.log('[duckdb] Internal schema initialized successfully');
}

/**
 * Initializes the DuckDB service.
 * Opens the database, creates the data directory if needed,
 * and initializes the internal schema.
 * This function is idempotent - calling it multiple times is safe.
 *
 * @returns A promise resolving to the initialized DuckDB database instance
 * @throws Error if database initialization fails
 */
export async function initialize(): Promise<DuckDBDatabase> {
	// If already initialized, return existing instance
	if (dbInstance && schemaInitialized) {
		return dbInstance;
	}

	// If initialization is in progress, wait for it
	if (initPromise) {
		await initPromise;
		return dbInstance!;
	}

	// Start initialization
	initPromise = (async () => {
		try {
			dbInstance = await createDatabase();
			await initializeSchema(dbInstance);
		} catch (error) {
			initPromise = null;
			dbInstance = null;
			schemaInitialized = false;
			throw error;
		}
	})();

	await initPromise;
	return dbInstance!;
}

/**
 * Gets the singleton DuckDB database instance.
 * Initializes the service if it hasn't been initialized yet.
 *
 * @returns A promise resolving to the DuckDB database instance
 * @throws Error if database is not initialized and initialization fails
 */
export async function getConnection(): Promise<DuckDBDatabase> {
	if (!dbInstance || !schemaInitialized) {
		return initialize();
	}
	return dbInstance;
}

/**
 * Checks if the DuckDB service has been initialized.
 *
 * @returns true if initialized, false otherwise
 */
export function isInitialized(): boolean {
	return dbInstance !== null && schemaInitialized;
}

/**
 * Closes the DuckDB database connection gracefully.
 * Called during server shutdown.
 *
 * @returns A promise that resolves when the database is closed
 */
export async function close(): Promise<void> {
	if (dbInstance) {
		console.log('[duckdb] Closing database connection...');
		await dbInstance.close();
		dbInstance = null;
		schemaInitialized = false;
		initPromise = null;
		console.log('[duckdb] Database connection closed');
	}
}

/**
 * Executes a SQL statement on the DuckDB database.
 * Utility function for basic query execution.
 *
 * @param sql - The SQL statement to execute
 * @param params - Optional parameters for the query
 * @returns A promise resolving to the query results
 */
export async function run(sql: string, ...params: unknown[]): Promise<void> {
	const db = await getConnection();
	await db.run(sql, ...params);
}

/**
 * Executes a SQL query and returns all results.
 * Utility function for SELECT queries.
 *
 * @param sql - The SQL query to execute
 * @param params - Optional parameters for the query
 * @returns A promise resolving to array of result objects
 */
export async function all<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
	const db = await getConnection();
	return db.all(sql, ...params) as Promise<T[]>;
}

/**
 * Gets a single row from a query.
 * Utility function for fetching a single result.
 *
 * @param sql - The SQL query to execute
 * @param params - Optional parameters for the query
 * @returns A promise resolving to a single result object or null
 */
export async function get<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null> {
	const db = await getConnection();
	const results = await db.all(sql, ...params);
	return (results[0] as T) ?? null;
}

/**
 * Resets the singleton state (for testing purposes only).
 * This should never be called in production code.
 *
 * @internal
 */
export function _resetForTesting(): void {
	dbInstance = null;
	schemaInitialized = false;
	initPromise = null;
}
