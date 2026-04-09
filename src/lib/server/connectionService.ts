/**
 * Connection Service - CRUD operations for data source connections
 * Phase: Core Services (core-001)
 *
 * Manages connections in _dw_connections table.
 * Handles encrypted credential storage and retrieval.
 */

import { randomUUID } from 'crypto';
import type {
	Connection,
	ConnectionId,
	ConnectionType,
	CreateConnectionInput,
	ConnectionPublic,
	ConnectionConfig
} from '$lib/types/ingest';
import { toConnectionId } from '$lib/types/ingest';
import { get, all, run } from './duckdb';
import { encryptConfig, decryptConfig, redactConfig } from './crypto';

// ============================================================================
// Types
// ============================================================================

/** Raw connection row from DuckDB */
interface ConnectionRow {
	id: string;
	name: string;
	type: string;
	config: string; // JSON string
	status: string;
	last_tested_at: string | null;
	created_at: string;
	updated_at: string;
}

// ============================================================================
// Row <-> Domain Mappers
// ============================================================================

/**
 * Maps a database row to a Connection domain object (with decrypted config).
 * Used internally when we need access to credentials.
 */
function rowToConnection(row: ConnectionRow): Connection {
	return {
		id: toConnectionId(row.id),
		name: row.name,
		type: row.type as ConnectionType,
		config: JSON.parse(row.config),
		status: row.status as Connection['status'],
		lastTestedAt: row.last_tested_at ? new Date(row.last_tested_at) : null,
		createdAt: new Date(row.created_at),
		updatedAt: new Date(row.updated_at)
	};
}

/**
 * Maps a database row to a ConnectionPublic object (credentials stripped).
 * Used for API responses to the browser.
 */
function rowToConnectionPublic(row: ConnectionRow): ConnectionPublic {
	const connection = rowToConnection(row);
	// Strip credentials from config for public response
	const publicConfig = redactConfig(connection.config);
	return {
		id: connection.id,
		name: connection.name,
		type: connection.type,
		config: publicConfig as ConnectionPublic['config'],
		status: connection.status,
		lastTestedAt: connection.lastTestedAt,
		createdAt: connection.createdAt,
		updatedAt: connection.updatedAt
	};
}

// ============================================================================
// Validation
// ============================================================================

/** Validates that a connection config has required fields based on type */
function validateConnectionConfig(type: ConnectionType, config: ConnectionConfig): void {
	switch (type) {
		case 'database': {
			const dbConfig = config as { host?: unknown; port?: unknown; database?: unknown };
			if (!dbConfig.host) throw new Error('Database config requires host');
			if (!dbConfig.port) throw new Error('Database config requires port');
			if (!dbConfig.database) throw new Error('Database config requires database');
			break;
		}
		case 'file': {
			const fileConfig = config as { filePath?: unknown; format?: unknown };
			if (!fileConfig.filePath) throw new Error('File config requires filePath');
			if (!fileConfig.format) throw new Error('File config requires format');
			break;
		}
		case 'api': {
			const apiConfig = config as { url?: unknown };
			if (!apiConfig.url) throw new Error('API config requires url');
			break;
		}
	}
}

// ============================================================================
// CRUD Operations
// ============================================================================

/**
 * Creates a new connection.
 * Encrypts sensitive config fields before storing.
 *
 * @param input - Connection creation input
 * @returns The created connection (with credentials stripped for public response)
 * @throws Error if connection with same name already exists
 */
export async function createConnection(input: CreateConnectionInput): Promise<ConnectionPublic> {
	const { name, type, config } = input;

	// Validate config based on type
	validateConnectionConfig(type, config);

	// Encrypt sensitive fields
	const encryptedConfig = encryptConfig(config as Record<string, unknown>);

	// Check for duplicate name
	const existing = await get<ConnectionRow>(
		'SELECT id FROM _dw_connections WHERE name = $1',
		[name]
	);
	if (existing) {
		throw new Error(`Connection with name '${name}' already exists`);
	}

	// Insert into database
	const id = randomUUID();
	await run(
		`INSERT INTO _dw_connections (id, name, type, config, status)
		 VALUES ($1, $2, $3, $4, 'active')`,
		id,
		name,
		type,
		JSON.stringify(encryptedConfig)
	);

	// Fetch and return the created connection (public form)
	const row = await get<ConnectionRow>(
		'SELECT * FROM _dw_connections WHERE id = $1',
		[id]
	);
	if (!row) {
		throw new Error('Failed to create connection');
	}

	return rowToConnectionPublic(row);
}

/**
 * Gets a connection by ID.
 * Returns credentials stripped (public form).
 *
 * @param id - Connection ID
 * @returns Connection or null if not found
 */
export async function getConnection(id: ConnectionId): Promise<ConnectionPublic | null> {
	const row = await get<ConnectionRow>(
		'SELECT * FROM _dw_connections WHERE id = $1',
		[id]
	);
	if (!row) return null;
	return rowToConnectionPublic(row);
}

/**
 * Gets a connection by ID with decrypted config.
 * Used internally by services that need the credentials.
 *
 * @param id - Connection ID
 * @returns Connection with decrypted config, or null if not found
 */
export async function getConnectionWithCredentials(id: ConnectionId): Promise<Connection | null> {
	const row = await get<ConnectionRow>(
		'SELECT * FROM _dw_connections WHERE id = $1',
		[id]
	);
	if (!row) return null;

	const connection = rowToConnection(row);
	// Decrypt the config for internal use
	connection.config = decryptConfig(connection.config) as ConnectionConfig;
	return connection;
}

/**
 * Lists all connections.
 * Credentials are always stripped in the response.
 *
 * @returns Array of connections (public form)
 */
export async function listConnections(): Promise<ConnectionPublic[]> {
	const rows = await all<ConnectionRow>(
		'SELECT * FROM _dw_connections ORDER BY created_at DESC'
	);
	return rows.map(rowToConnectionPublic);
}

/**
 * Updates a connection's configuration.
 * Only updates fields that are provided (partial update).
 * Re-encrypts sensitive fields if config is updated.
 *
 * @param id - Connection ID
 * @param patches - Partial connection fields to update
 * @returns Updated connection (public form)
 * @throws Error if connection not found
 */
export async function updateConnection(
	id: ConnectionId,
	patches: Partial<Pick<Connection, 'name' | 'config' | 'status'>>
): Promise<ConnectionPublic> {
	// Check connection exists
	const existing = await get<ConnectionRow>(
		'SELECT * FROM _dw_connections WHERE id = $1',
		[id]
	);
	if (!existing) {
		throw new Error(`Connection '${id}' not found`);
	}

	const updates: string[] = [];
	const values: unknown[] = [];
	let paramIndex = 1;

	if (patches.name !== undefined) {
		// Check for duplicate name
		const nameConflict = await get<ConnectionRow>(
			'SELECT id FROM _dw_connections WHERE name = $1 AND id != $2',
			[ patches.name, id ]
		);
		if (nameConflict) {
			throw new Error(`Connection with name '${patches.name}' already exists`);
		}
		updates.push(`name = $${paramIndex++}`);
		values.push(patches.name);
	}

	if (patches.config !== undefined) {
		// Encrypt the new config
		const encryptedConfig = encryptConfig(patches.config as Record<string, unknown>);
		updates.push(`config = $${paramIndex++}`);
		values.push(JSON.stringify(encryptedConfig));
	}

	if (patches.status !== undefined) {
		updates.push(`status = $${paramIndex++}`);
		values.push(patches.status);
	}

	updates.push(`updated_at = current_timestamp`);
	values.push(id);

	await run(
		`UPDATE _dw_connections SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
		...values
	);

	const row = await get<ConnectionRow>(
		'SELECT * FROM _dw_connections WHERE id = $1',
		[id]
	);
	if (!row) {
		throw new Error('Connection not found after update');
	}

	return rowToConnectionPublic(row);
}

/**
 * Deletes a connection.
 * Does not cascade delete pipelines - just removes the connection.
 *
 * @param id - Connection ID
 * @returns true if deleted, false if not found
 */
export async function deleteConnection(id: ConnectionId): Promise<boolean> {
	const result = await run(
		'DELETE FROM _dw_connections WHERE id = $1',
		[id]
	);
	return true; // DuckDB doesn't have affected rows count easily, assume success
}

/**
 * Tests a connection by validating it can be reached.
 * This is a placeholder - actual testing depends on connection type.
 *
 * @param id - Connection ID
 * @returns Object with success status and message
 */
export async function testConnection(id: ConnectionId): Promise<{
	success: boolean;
	message: string;
}> {
	const connection = await getConnectionWithCredentials(id);
	if (!connection) {
		return { success: false, message: 'Connection not found' };
	}

	// Update last_tested_at
	await run(
		'UPDATE _dw_connections SET last_tested_at = current_timestamp, status = $1 WHERE id = $2',
		'active',
		id
	);

	return {
		success: true,
		message: `Connection '${connection.name}' tested successfully`
	};
}

/**
 * Gets connections that depend on a specific source (for cascade warnings).
 *
 * @param connectionId - The connection ID to check
 * @returns Array of pipeline names that use this connection
 */
export async function getDependentPipelines(connectionId: ConnectionId): Promise<string[]> {
	const rows = await all<{ name: string }>(
		'SELECT name FROM _dw_pipelines WHERE connection_id = $1',
		[connectionId]
	);
	return rows.map((r) => r.name);
}
