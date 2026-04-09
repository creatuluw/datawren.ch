# Ingest to Model — Feature Specification

## Feature Overview

DataWren's "Ingest to Model" feature transforms the homepage into an interactive data workspace powered by a server-side DuckDB instance. Users connect to external data sources—databases (PostgreSQL, MySQL, SQLite), files (CSV, Parquet, JSON), or REST APIs—and explore their data through a browser-based UI. DuckDB runs on the server as a persistent process, acting as both the query engine and the single source of truth for all state: connections, credentials, pipelines, ingested data, and field links.

SvelteKit server routes expose the DuckDB engine to the browser via a thin API layer. The browser is a stateless UI that communicates through fetch calls—no localStorage, no IndexedDB, no client-side state persistence. When the user connects a source, writes a query, or saves a pipeline, everything is written to DuckDB's internal metadata tables and committed to disk. On page refresh, the UI rehydrates by reading state from the server.

The system introspects connected sources, presents schemas as an explorable tree, and lets users write SQL queries with inline preview. Saved queries become named ingest pipelines that populate the warehouse table list. The system automatically detects columns with matching names across tables and suggests field links as the foundation of a semantic data model. Three loading modes—on-demand, scheduled, and event-driven—control when pipelines execute, with scheduled pipelines running server-side and surviving browser disconnects.

## Success Criteria

- A user can connect to a PostgreSQL database, upload a CSV file, and configure a REST API endpoint from the homepage within 60 seconds.
- Schema introspection returns visible table/column lists within 2 seconds for any connected source.
- Query preview renders up to 1,000 rows in a scrollable table with column headers matching the source schema.
- Saved pipelines appear in the warehouse table list within 500ms of saving, persisted to DuckDB.
- All connections, credentials (encrypted at rest), pipelines, ingested data, and field links survive a full server restart.
- Field linking suggests relationships between tables sharing identically-named columns and displays them as visual links.
- Scheduled pipelines execute on the server independently of any browser tab being open.
- Event-driven pipelines respond to webhook calls within 1 second of receipt.

## Design Goals

**Primary (Must Have)**
- Server-side DuckDB (Node.js native) as the sole query engine and persistence layer.
- DuckDB internal metadata schema (`_dw_*` tables) storing connections, pipelines, field links, and execution history.
- SvelteKit API routes as the interface between browser and DuckDB—no direct database access from the client.
- Encrypted credential storage at rest using AES-256 with a configurable encryption key.
- Connection configuration via modal/form with source-type selection (Database / File / API).
- Real-time schema introspection after connection is established.
- SQL editor with syntax highlighting and server-side preview execution.
- Warehouse table list showing all ingested data with source metadata.
- Automatic field linking based on matching column names across tables.
- Server-side scheduler for timed pipeline execution (survives browser disconnect).

**Secondary (Nice to Have)**
- WebSocket-based live updates when scheduled pipelines complete.
- Query execution history with diff comparison between runs.
- Visual ER diagram rendering for the data model with linked fields.
- API polling with configurable retry and backoff strategies.

## User Experience

The user lands on the homepage and sees the existing "Connect" button. Clicking it opens a full-screen or large modal connection panel with three source types: Database, File, and API. Selecting "Database" reveals fields for host, port, database name, username, and password. Selecting "File" opens a file upload area accepting CSV, Parquet, and JSON via drag-and-drop or file picker—files are uploaded to the server and registered in DuckDB. Selecting "API" shows fields for URL, method, headers, and request body.

After connecting, the left panel populates with the source's schema tree—expandable tables with columns and types, fetched from the server. The main area shows a SQL editor. The user writes a query (or the system suggests `SELECT * FROM table LIMIT 100`), clicks "Preview," and the query executes server-side against DuckDB, returning results in a paginated table below the editor.

When satisfied, the user clicks "Save as Ingest," names the query, and chooses a loading mode. The pipeline definition is written to DuckDB's `_dw_pipelines` table. The query executes and its results are stored as a named table in DuckDB. The new table appears in the warehouse table list on the right panel, showing source name, query name, row count, and last loaded timestamp. Columns matching other tables' columns are automatically highlighted with a link icon, and clicking that icon reveals the relationship.

If the user configures a scheduled pipeline, the server-side scheduler picks it up and executes it at the configured interval—even if no browser tab is open. When the user returns to the app, the warehouse list reflects all executions that happened in the background.

## Design Rationale

**Server-side DuckDB as the engine.** DuckDB is an in-process analytical database that runs embedded in the Node.js server. It requires no separate database server, no installation, and no configuration—just a `.db` file on disk. This makes it ideal for a self-contained data tool: the server starts, opens the DuckDB file, and everything is immediately available. All state lives in one place, eliminating the consistency problems of scattering data across localStorage, IndexedDB, and browser memory.

**DuckDB as the metadata store.** Rather than maintaining a separate metadata database or using flat files, the system stores its own operational data (connections, pipelines, links, logs) in DuckDB itself, using a `_dw_` prefixed internal schema. This keeps everything in a single transactional store—connection configs, credentials, pipeline definitions, ingested data, and relationships all live in the same `.db` file. Backups become a single file copy.

**Encrypted credentials at rest.** Connection credentials (database passwords, API keys) are encrypted using AES-256 before being written to the `_dw_connections` table. The encryption key is loaded from an environment variable (`DATAWREN_ENCRYPTION_KEY`). If the key is not set, the system generates an ephemeral key at startup and warns that credentials will not survive a restart with a different key. This is not meant to replace a proper secrets manager—it is a baseline protection for the single-user MVP.

**Thin browser, thick server.** The browser is a rendering layer. It holds no persistent state. Every action—connecting a source, running a query, saving a pipeline—goes through a SvelteKit API route that reads from and writes to DuckDB. This means the user can open multiple tabs, close them all, come back tomorrow, and everything is exactly as they left it. It also means scheduled pipelines run reliably on the server without depending on a browser tab staying open.

**Automatic field linking by column name.** This is a deliberate simplification. While foreign-key analysis would be more accurate, name-matching provides immediate value with zero configuration and covers the common case where teams use consistent naming conventions (e.g., `user_id` everywhere). Users can accept or ignore suggested links.

## Constraints/Assumptions

- **Server-side DuckDB only**: All query execution happens in the Node.js server process via the `duckdb` or `duckdb-async` npm package. The browser never runs SQL directly.
- **Single DuckDB instance**: One `.db` file, one process. No clustering, no concurrent multi-process access. DuckDB supports concurrent reads from a single process, which is sufficient for the single-user MVP.
- **Node.js runtime required**: The app runs as a Node.js server via `@sveltejs/adapter-node`. Serverless or static deployments are out of scope for this feature.
- **File storage**: Uploaded files are stored in a configurable directory on the server (default: `./data/uploads/`). DuckDB references these files via their server-local path. If files are deleted from disk, the corresponding connection shows a "file missing" status.
- **API limitations**: REST API connections support GET and POST with JSON responses. GraphQL, SOAP, and streaming APIs are out of scope.
- **File formats**: CSV (with auto-delimiter detection), Parquet, and JSON (array of objects or newline-delimited). Excel, XML, and other formats are deferred.
- **No authentication system**: The MVP assumes a single user on a single server. Multi-user, RBAC, and authentication scenarios are out of scope. The API routes have no auth middleware.
- **Encryption key management**: The encryption key is an environment variable. If lost, encrypted credentials are unrecoverable. The system does not implement key rotation or a key management service.
- **Scheduler limitations**: Scheduled pipelines run via `setInterval` in the server process. They do not survive a server restart unless combined with a process manager (e.g., PM2, systemd). The system logs missed executions and can catch up on restart if configured.

## DuckDB Internal Schema

The system creates and manages the following metadata tables inside the DuckDB instance:

```sql
-- Connection definitions with encrypted credentials
CREATE TABLE _dw_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL,
    type VARCHAR NOT NULL CHECK (type IN ('database', 'file', 'api')),
    config JSON NOT NULL,           -- type-specific config, credentials encrypted
    status VARCHAR DEFAULT 'active' CHECK (status IN ('active', 'failed', 'stale')),
    last_tested_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT current_timestamp,
    updated_at TIMESTAMP DEFAULT current_timestamp
);

-- Saved ingest pipelines
CREATE TABLE _dw_pipelines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR NOT NULL UNIQUE,
    connection_id UUID NOT NULL REFERENCES _dw_connections(id),
    query_text VARCHAR NOT NULL,
    target_table VARCHAR NOT NULL,  -- the DuckDB table name where results are stored
    loading_mode VARCHAR NOT NULL CHECK (loading_mode IN ('on-demand', 'scheduled', 'event-driven')),
    schedule_config JSON,           -- cron expression or interval for scheduled mode
    webhook_path VARCHAR,           -- for event-driven mode
    row_count BIGINT DEFAULT 0,
    column_count INTEGER DEFAULT 0,
    last_executed_at TIMESTAMP,
    last_execution_status VARCHAR CHECK (last_execution_status IN ('success', 'failed', 'running')),
    last_error_text VARCHAR,
    created_at TIMESTAMP DEFAULT current_timestamp,
    updated_at TIMESTAMP DEFAULT current_timestamp
);

-- Detected and confirmed field links
CREATE TABLE _dw_field_links (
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
CREATE TABLE _dw_ingest_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pipeline_id UUID NOT NULL REFERENCES _dw_pipelines(id),
    started_at TIMESTAMP NOT NULL,
    completed_at TIMESTAMP,
    status VARCHAR NOT NULL CHECK (status IN ('running', 'success', 'failed')),
    row_count BIGINT,
    error_text VARCHAR,
    execution_trigger VARCHAR CHECK (execution_trigger IN ('manual', 'scheduled', 'webhook')),
    duration_ms INTEGER
);
```

User data tables created by pipelines are stored alongside these metadata tables in the same DuckDB instance, with no prefix.

## Functional Requirements

### FR-1: Connection Management
The system shall provide a connection interface supporting three source types: Database (PostgreSQL, MySQL, SQLite), File (CSV, Parquet, JSON via server-side upload), and API (REST endpoint with configurable URL, method, headers, and body). Each connection shall have a user-defined name and persist its configuration—including encrypted credentials—to the `_dw_connections` table in DuckDB.

**Acceptance Criteria:**
- Given the user clicks "Connect," when the connection panel opens, then three source type options are visible (Database, File, API).
- Given the user selects "File," when they upload a valid CSV file, then the file is stored on the server, a connection record is created in `_dw_connections`, and schema introspection begins automatically.
- Given the user fills in database credentials and clicks "Test Connection," when the connection succeeds, then the config (with encrypted credentials) is persisted to `_dw_connections` and the schema tree populates.
- Given the user configures an API endpoint with valid URL, when they click "Test," then the server fetches the endpoint, detects JSON structure, persists the connection, and presents inferred schema.
- Given the server restarts, when the system initializes, then all connections are loaded from `_dw_connections` and their statuses are validated (active connections verified, stale ones marked).

### FR-2: Schema Introspection
The system shall introspect connected sources server-side and present their schemas as an expandable tree showing database → schema → table → column with data types. For files, the schema is inferred by DuckDB's `DESCRIBE` after registration. For APIs, the schema is inferred from the JSON response structure. For databases, DuckDB queries the remote information_schema.

**Acceptance Criteria:**
- Given a successful database connection, when introspection completes, then all user-accessible tables and their columns are visible in the schema tree within 2 seconds.
- Given a CSV file with headers, when the file is loaded into DuckDB, then column names and inferred types (VARCHAR, BIGINT, DOUBLE, TIMESTAMP) appear in the schema tree via `DESCRIBE`.
- Given an API returning `{ "users": [{ "id": 1, "name": "Alice" }] }`, when introspected, then a "users" table with columns "id" (BIGINT) and "name" (VARCHAR) appears.

### FR-3: SQL Query Editor with Preview
The system shall provide a SQL editor where users can write queries against any connected source's schema. A "Preview" button sends the query to the server, which executes it against DuckDB and returns results in a paginated table (max 1,000 rows per preview). The editor shall provide basic SQL syntax highlighting.

**Acceptance Criteria:**
- Given a connected source with tables, when the user writes `SELECT * FROM users LIMIT 10` and clicks "Preview," then the server executes the query and returns a table with up to 10 rows and all columns.
- Given a query with a syntax error, when "Preview" is clicked, then the server returns a structured error with message and position, displayed inline in the UI.
- Given preview results with more than 1,000 rows, when the user clicks "Next Page," then the server re-executes with OFFSET/LIMIT and returns the next batch.
- Given the schema tree, when the user double-clicks a table or column name, then it inserts into the editor at the cursor position.

### FR-4: Save Query as Ingest Pipeline
The system shall allow users to save a validated query as a named ingest pipeline. Each saved pipeline stores to `_dw_pipelines`: the query text, the source connection reference, a user-defined name (unique), the target table name, the selected loading mode, and any mode-specific configuration. Saving also triggers the first execution, which creates the target table and populates it with results.

**Acceptance Criteria:**
- Given a query with successful preview results, when the user clicks "Save as Ingest," then a form appears asking for name and loading mode.
- Given the user provides a name and selects "On-demand," when they confirm, then the pipeline is saved to `_dw_pipelines`, the query executes, results are stored in the target table, and the pipeline appears in the warehouse table list.
- Given the user selects "Scheduled" with interval "Every 6 hours," when they confirm, then the schedule config is stored in `_dw_pipelines` and the server-side scheduler queues the next execution.
- Given the user selects "Event-driven," when they confirm, then a webhook path is generated, stored in `_dw_pipelines`, and a URL is displayed for external configuration.
- Given a pipeline name that already exists, when the user tries to save, then a conflict error is shown and the save is blocked.

### FR-5: Warehouse Table List
The system shall display all ingested data as entries in a warehouse table list panel, populated by querying `_dw_pipelines`. Each entry shows: the pipeline name, the source connection name (joined from `_dw_connections`), row count, column count, last executed timestamp, execution status, and loading mode icon. The list is searchable and filterable by source.

**Acceptance Criteria:**
- Given multiple saved pipelines, when the warehouse panel is viewed, then all pipelines are listed with correct metadata from `_dw_pipelines`.
- Given a pipeline that has never run, when viewed in the list, then it shows "Not yet loaded" with a run button.
- Given the user types in the search box, when input is detected, then the list filters server-side to show only matching pipeline names or source names.
- Given the user clicks a pipeline entry, when the detail view opens, then the full query, last result preview, execution history (from `_dw_ingest_log`), and configuration are shown.

### FR-6: Automatic Field Linking
The system shall automatically detect and suggest links between tables that share column names. When a column name appears in two or more tables, the system creates a record in `_dw_field_links` with status `suggested`. Users can accept (status → `accepted`) or reject (status → `rejected`) suggestions. Link detection runs after every pipeline execution.

**Acceptance Criteria:**
- Given two tables where both contain a column named `user_id`, when both are loaded into the warehouse, then a `suggested` link record is created in `_dw_field_links` connecting those columns.
- Given a link suggestion, when the user clicks "Accept," then the link status changes to `accepted` in `_dw_field_links` and the UI updates.
- Given a link suggestion, when the user clicks "Reject," then the link status changes to `rejected` in `_dw_field_links` and the suggestion will not reappear.
- Given the user views a table in the warehouse list, when columns with accepted links are present, then those columns display a link icon indicating the relationship.

### FR-7: Loading Modes (On-demand, Scheduled, Event-driven)
The system shall support three loading modes for ingest pipelines. **On-demand**: user manually triggers execution via the UI, which calls the server API. **Scheduled**: the server-side scheduler auto-executes at configured intervals using `setInterval`, independent of browser state. **Event-driven**: the server exposes a SvelteKit API route as a webhook endpoint that triggers execution when called.

**Acceptance Criteria:**
- Given an on-demand pipeline, when the user clicks "Run Now," then the server executes the query, updates the target table, increments `row_count` in `_dw_pipelines`, and logs to `_dw_ingest_log`.
- Given a scheduled pipeline with interval "Every hour," when the interval elapses on the server, then the query auto-executes regardless of whether a browser tab is open, and the result is logged.
- Given a scheduled pipeline, when the server restarts, then the scheduler re-registers all scheduled pipelines from `_dw_pipelines` and resumes execution.
- Given an event-driven pipeline with webhook path `/hooks/user-sync`, when an external system sends a POST to that path, then the pipeline executes within 1 second and the result is logged with trigger `webhook`.

### FR-8: Credential Encryption and Security
The system shall encrypt all connection credentials before writing them to `_dw_connections`. Encryption uses AES-256 with a key loaded from the `DATAWREN_ENCRYPTION_KEY` environment variable. If the key is not set, the system generates an ephemeral key at startup and warns that credentials will not survive a restart with a different key. Credentials are decrypted only at execution time, never sent to the browser.

**Acceptance Criteria:**
- Given a connection with a password field, when the connection is saved, then the password is stored as an AES-256 encrypted string in the `config` JSON column.
- Given a saved connection, when the UI loads the connection list, then credential fields are not included in the API response—only non-sensitive config (host, port, database name) is sent.
- Given the encryption key is not set, when the server starts, then a warning is logged and the UI displays a banner explaining that credentials are ephemeral.
- Given a connection with encrypted credentials, when the pipeline executes, then the server decrypts the credentials in memory, uses them to connect, and never writes the plaintext to disk or logs.

### FR-9: Full State Persistence and Recovery
All system state shall persist in the DuckDB `.db` file. On server startup, the system opens the DuckDB file, verifies the internal schema exists (creating `_dw_*` tables if missing), loads connections, resumes scheduled pipelines, and makes everything available to the UI. No data is lost on browser refresh, browser close, or server restart.

**Acceptance Criteria:**
- Given the user has connections, pipelines, and ingested data, when the server restarts, then all state is available immediately after startup.
- Given the user refreshes the browser, when the page loads, then the UI fetches all state from the server API and renders identically to before the refresh.
- Given a pipeline's source file is missing from disk, when the system tries to execute it, then the pipeline status is set to `failed` with error "Source file not found" and the connection status is set to `stale`.
- Given a corrupted DuckDB file, when the server tries to start, then a clear error message is shown with instructions to restore from backup or reinitialize.

## Edge Cases

- **Stale connections**: A database connection that was valid at save time may fail on reload (server down, credentials changed, network issue). The system shall set the connection status to `failed` in `_dw_connections` and display a "Reconnect" action in the UI.
- **Schema drift**: A source schema may change between pipeline executions (columns added/removed). The system shall detect schema changes by comparing `DESCRIBE` output before execution, warn the user, and offer to update the pipeline or keep the old schema.
- **Empty results**: A query may return zero rows. The system shall create the target table with correct column definitions but zero rows, display "No results" in the UI, and log the execution as `success` with `row_count: 0`.
- **Oversized API responses**: An API endpoint may return megabytes of JSON. The server shall stream-parse the response, enforce a configurable row limit (default 10,000), and log a warning in `_dw_ingest_log` if truncated.
- **Duplicate column names in joins**: A JOIN query may produce duplicate column names. The system shall disambiguate with table prefixes in the target table's column names.
- **Concurrent pipeline executions**: Multiple pipelines may trigger simultaneously (e.g., scheduled + manual). The system shall serialize writes to the same target table and execute independent pipelines in parallel using separate DuckDB connections.
- **File upload limits**: Large files may exceed server upload limits. The system shall configure a maximum upload size (default 500MB), reject oversized files with a clear error, and support streaming uploads for supported formats.
- **File encoding issues**: A CSV file may use a non-UTF-8 encoding. DuckDB's `read_csv_auto` handles encoding detection natively; if it fails, the system shall return the DuckDB error to the UI.
- **Malformed JSON API responses**: An API may return invalid JSON or an unexpected structure. The server shall validate the response before processing and return a structured error with a preview of the raw response.
- **Self-referencing schema**: A database table may have foreign keys to itself. The schema tree and linking logic shall handle self-references without infinite loops by tracking visited nodes during traversal.
- **Pipeline name collision with metadata tables**: A user may try to name a pipeline's target table something like `_dw_connections`. The system shall reject names starting with `_dw_` as reserved.
- **Server disk full**: DuckDB may fail to write if disk is full. The system shall catch the error, set the pipeline status to `failed`, and alert the UI.