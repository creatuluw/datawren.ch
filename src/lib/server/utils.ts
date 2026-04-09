import { Database, type Database as DuckDBDatabase } from 'duckdb-async';

/**
 * Creates a fresh in-memory DuckDB instance for testing.
 * Each call creates an isolated database that is not shared with other instances.
 *
 * @returns A promise that resolves to a DuckDB Database instance
 *
 * @example
 * ```ts
 * const db = await createTestDb();
 * const rows = await db.all('SELECT 1 AS val');
 * await db.close();
 * ```
 */
export async function createTestDb(): Promise<DuckDBDatabase> {
	const db = await Database.create(':memory:');
	return db;
}

/**
 * Closes a DuckDB database instance safely.
 * Does nothing if the instance is null or already closed.
 *
 * @param db - The DuckDB Database instance to close
 */
export async function closeTestDb(db: DuckDBDatabase | null): Promise<void> {
	if (db) {
		await db.close();
	}
}
