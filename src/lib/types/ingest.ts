/**
 * Ingest to Model - TypeScript Type Definitions
 * Phase: Setup (setup-002)
 *
 * All TypeScript interfaces for the ingest-to-model feature domain.
 * Uses branded types for UUIDs to prevent mixing of ID types at compile time.
 */

// ============================================================================
// Brand Types for UUIDs
// ============================================================================

/** Branded type for Connection IDs */
export type ConnectionId = string & { readonly __brand: 'ConnectionId' };
/** Branded type for Pipeline IDs */
export type PipelineId = string & { readonly __brand: 'PipelineId' };
/** Branded type for FieldLink IDs */
export type FieldLinkId = string & { readonly __brand: 'FieldLinkId' };
/** Branded type for IngestLogEntry IDs */
export type IngestLogId = string & { readonly __brand: 'IngestLogId' };

/** Type guard to check if a string is a valid ConnectionId */
export function isConnectionId(id: string): id is ConnectionId {
	return id.length === 36 && id.includes('-');
}

/** Type guard to check if a string is a valid PipelineId */
export function isPipelineId(id: string): id is PipelineId {
	return id.length === 36 && id.includes('-');
}

/** Create a ConnectionId from a raw string */
export function toConnectionId(id: string): ConnectionId {
	return id as ConnectionId;
}

/** Create a PipelineId from a raw string */
export function toPipelineId(id: string): PipelineId {
	return id as PipelineId;
}

// ============================================================================
// Connection Types
// ============================================================================

/** Supported connection source types */
export type ConnectionType = 'database' | 'file' | 'api';

/** Connection status values */
export type ConnectionStatus = 'active' | 'failed' | 'stale';

/** Database connection configuration */
export interface DatabaseConfig {
	host: string;
	port: number;
	database: string;
	username: string;
	/** Encrypted password - never store plaintext */
	passwordEncrypted: string;
	ssl?: boolean;
}

/** File connection configuration */
export interface FileConfig {
	filePath: string;
	fileName: string;
	format: 'csv' | 'parquet' | 'json';
	delimiter?: string;
	hasHeader?: boolean;
}

/** API connection configuration */
export interface ApiConfig {
	url: string;
	method: 'GET' | 'POST';
	headers: Record<string, string>;
	body?: string;
	responsePath?: string; // JSON path to extract array (e.g., 'data.results')
}

/** Discriminated union of connection configs by type */
export type ConnectionConfig = DatabaseConfig | FileConfig | ApiConfig;

/** Full connection record stored in _dw_connections table */
export interface Connection {
	id: ConnectionId;
	name: string;
	type: ConnectionType;
	/** Type-specific config with sensitive fields encrypted */
	config: ConnectionConfig;
	status: ConnectionStatus;
	lastTestedAt: Date | null;
	createdAt: Date;
	updatedAt: Date;
}

/** Connection config without sensitive fields (for API responses) */
export type ConnectionPublic = Omit<Connection, 'config'> & {
	config: Omit<ConnectionConfig, 'passwordEncrypted' | 'body'>;
};

/** Input for creating a new connection */
export interface CreateConnectionInput {
	name: string;
	type: ConnectionType;
	config: ConnectionConfig;
}

// ============================================================================
// Pipeline Types
// ============================================================================

/** Loading mode for pipeline execution */
export type LoadingMode = 'on-demand' | 'scheduled' | 'event-driven';

/** Schedule configuration for scheduled pipelines */
export interface ScheduleConfig {
	/** Interval in milliseconds OR cron expression */
	intervalMs?: number;
	cronExpression?: string;
}

/** Pipeline execution status */
export type PipelineExecutionStatus = 'success' | 'failed' | 'running';

/** Full pipeline record stored in _dw_pipelines table */
export interface Pipeline {
	id: PipelineId;
	name: string;
	connectionId: ConnectionId;
	queryText: string;
	targetTable: string;
	loadingMode: LoadingMode;
	scheduleConfig: ScheduleConfig | null;
	webhookPath: string | null;
	rowCount: number;
	columnCount: number;
	lastExecutedAt: Date | null;
	lastExecutionStatus: PipelineExecutionStatus | null;
	lastErrorText: string | null;
	createdAt: Date;
	updatedAt: Date;
}

/** Input for creating a new pipeline */
export interface CreatePipelineInput {
	name: string;
	connectionId: ConnectionId;
	queryText: string;
	loadingMode: LoadingMode;
	scheduleConfig?: ScheduleConfig;
}

/** Pipeline with computed/joined fields for UI display */
export interface PipelineDisplay extends Pipeline {
	connectionName: string;
}

// ============================================================================
// Field Link Types
// ============================================================================

/** Field link status */
export type FieldLinkStatus = 'suggested' | 'accepted' | 'rejected';

/** Field link record stored in _dw_field_links table */
export interface FieldLink {
	id: FieldLinkId;
	fromTable: string;
	fromColumn: string;
	toTable: string;
	toColumn: string;
	status: FieldLinkStatus;
	rejectedAt: Date | null;
	createdAt: Date;
}

// ============================================================================
// Ingest Log Types
// ============================================================================

/** Execution trigger type */
export type ExecutionTrigger = 'manual' | 'scheduled' | 'webhook';

/** Ingest log entry stored in _dw_ingest_log table */
export interface IngestLogEntry {
	id: IngestLogId;
	pipelineId: PipelineId;
	startedAt: Date;
	completedAt: Date | null;
	status: 'running' | 'success' | 'failed';
	rowCount: number | null;
	errorText: string | null;
	executionTrigger: ExecutionTrigger;
	durationMs: number | null;
}

// ============================================================================
// Query Result Types
// ============================================================================

/** Column metadata for query results */
export interface QueryColumn {
	name: string;
	type: string;
}

/** Query execution result */
export interface QueryResult {
	columns: string[];
	/** Rows as arrays of values (for efficiency) */
	rows: unknown[][];
	rowCount: number;
	durationMs: number;
}

/** Paginated query request */
export interface QueryRequest {
	sql: string;
	connectionId?: ConnectionId;
	page?: number;
	pageSize?: number;
}

// ============================================================================
// Schema Types
// ============================================================================

/** Column with type information */
export interface SchemaColumn {
	name: string;
	type: string;
}

/** Table with columns */
export interface SchemaTable {
	name: string;
	columns: SchemaColumn[];
}

/** Schema for a single source */
export interface SchemaInfo {
	source: string;
	connectionId: ConnectionId;
	tables: SchemaTable[];
}

/** Full schema tree for all sources */
export interface SchemaTree {
	sources: SchemaInfo[];
}

// ============================================================================
// API Response Types
// ============================================================================

/** Standard API error response */
export interface ApiError {
	error: string;
	message: string;
	details?: Record<string, unknown>;
}

/** Connection test result */
export interface ConnectionTestResult {
	success: boolean;
	message: string;
	schemaPreview?: SchemaInfo;
}

/** Pipeline execution result */
export interface PipelineExecutionResult {
	pipelineId: PipelineId;
	success: boolean;
	rowCount: number;
	durationMs: number;
	errorText?: string;
}

/** Field link detection result */
export interface FieldLinkDetectionResult {
	suggestionsFound: number;
	linksCreated: FieldLinkId[];
}
