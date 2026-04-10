<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Save from '@lucide/svelte/icons/save';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import AlertCircle from '@lucide/svelte/icons/alert-circle';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';

	interface QueryResult {
		columns: string[];
		rows: unknown[][];
		rowCount: number;
		durationMs: number;
	}

	interface Props {
		onsave?: (detail: { sql: string }) => void;
		onpreview?: (detail: { sql: string }) => void;
	}

	let { onsave, onpreview }: Props = $props();

	let sql = $state('SELECT * FROM ');
	let result = $state<QueryResult | null>(null);
	let error = $state('');
	let loading = $state(false);
	let page = $state(0);
	let pageSize = 1000;

	async function runPreview() {
		if (!sql.trim()) return;
		loading = true;
		error = '';
		result = null;

		try {
			const res = await fetch('/api/query', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ sql, page, pageSize })
			});

			const data = await res.json();

			if (!res.ok) {
				error = data.message || 'Query failed';
				return;
			}

			result = data;
			onpreview?.({ sql });
		} catch (e) {
			error = e instanceof Error ? e.message : 'Query execution failed';
		} finally {
			loading = false;
		}
	}

	function handleSave() {
		onsave?.({ sql });
	}

	function nextPage() {
		page++;
		runPreview();
	}

	function prevPage() {
		if (page > 0) {
			page--;
			runPreview();
		}
	}

	function formatDuration(ms: number): string {
		if (ms < 1000) return `${ms}ms`;
		return `${(ms / 1000).toFixed(2)}s`;
	}

	function formatValue(val: unknown): string {
		if (val === null || val === undefined) return 'NULL';
		if (typeof val === 'string') return val;
		return String(val);
	}
</script>

<div class="editor-panel">
	<div class="editor-toolbar">
		<div class="toolbar-left">
			<span class="toolbar-label">SQL Editor</span>
		</div>
		<div class="toolbar-right">
			<button
				class="btn btn-secondary btn-sm"
				onclick={handleSave}
				disabled={!result && !sql.trim()}
			>
				<Save size={14} />
				Save as Ingest
			</button>
			<button class="btn btn-primary btn-sm" onclick={runPreview} disabled={loading || !sql.trim()}>
				{#if loading}
					<Loader size={14} class="spin" />
				{:else}
					<Play size={14} />
				{/if}
				Preview
			</button>
		</div>
	</div>

	<div class="editor-area">
		<textarea
			bind:value={sql}
			placeholder="SELECT * FROM your_table LIMIT 100"
			spellcheck="false"
			class="sql-input"
		></textarea>
	</div>

	{#if error}
		<div class="query-error">
			<AlertCircle size={16} />
			<span>{error}</span>
		</div>
	{/if}

	{#if result}
		<div class="result-section">
			<div class="result-header">
				<span class="result-info">
					{result.rowCount} rows in {formatDuration(result.durationMs)}
				</span>
				{#if result.rowCount >= pageSize}
					<div class="pagination">
						<button class="btn-icon" onclick={prevPage} disabled={page === 0}>
							<ChevronLeft size={14} />
						</button>
						<span class="page-info">Page {page + 1}</span>
						<button class="btn-icon" onclick={nextPage}>
							<ChevronRight size={14} />
						</button>
					</div>
				{/if}
			</div>

			<div class="result-table-wrapper">
				<table class="result-table">
					<thead>
						<tr>
							{#each result.columns as col}
								<th>{col}</th>
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each result.rows as row}
							<tr>
								{#each row as cell}
									<td>{formatValue(cell)}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
		</div>
	{:else if !error && !loading}
		<div class="result-empty">Write a query and click Preview to see results</div>
	{/if}
</div>

<style>
	.editor-panel {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
	}

	.editor-toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--border);
	}

	.toolbar-label {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: 0.875rem;
		font-weight: 700;
	}

	.toolbar-right {
		display: flex;
		gap: 0.5rem;
		align-items: center;
	}

	.editor-area {
		flex-shrink: 0;
		border-bottom: 1px solid var(--border);
	}

	.sql-input {
		width: 100%;
		min-height: 120px;
		max-height: 200px;
		padding: 0.75rem 1rem;
		background: var(--code-bg);
		border: none;
		color: var(--fg);
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.8125rem;
		line-height: 1.6;
		resize: vertical;
		outline: none;
		tab-size: 2;
	}

	.query-error {
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		background: rgba(181, 74, 74, 0.1);
		border-bottom: 1px solid rgba(181, 74, 74, 0.2);
		color: var(--error);
		font-size: 0.8125rem;
		font-family: 'JetBrains Mono', monospace;
	}

	.result-section {
		flex: 1;
		display: flex;
		flex-direction: column;
		overflow: hidden;
	}

	.result-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.375rem 1rem;
		border-bottom: 1px solid var(--border);
		font-size: 0.75rem;
	}

	.result-info {
		color: var(--fg-muted);
	}

	.pagination {
		display: flex;
		align-items: center;
		gap: 0.375rem;
	}

	.page-info {
		color: var(--fg-muted);
		font-size: 0.75rem;
	}

	.btn-icon {
		background: none;
		border: none;
		color: var(--fg-muted);
		cursor: pointer;
		padding: 2px;
		border-radius: 4px;
		display: flex;
		align-items: center;
	}

	.btn-icon:hover:not(:disabled) {
		background: var(--accent-light);
		color: var(--accent);
	}

	.btn-icon:disabled {
		opacity: 0.3;
		cursor: not-allowed;
	}

	.result-table-wrapper {
		flex: 1;
		overflow: auto;
	}

	.result-table {
		width: 100%;
		border-collapse: collapse;
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.75rem;
	}

	.result-table th {
		position: sticky;
		top: 0;
		background: var(--bg-elevated);
		padding: 0.5rem 0.75rem;
		text-align: left;
		font-weight: 600;
		color: var(--fg-muted);
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
		z-index: 1;
	}

	.result-table td {
		padding: 0.375rem 0.75rem;
		border-bottom: 1px solid var(--border);
		white-space: nowrap;
		max-width: 300px;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.result-table tbody tr:hover {
		background: var(--accent-light);
	}

	.result-empty {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		color: var(--fg-muted);
		font-size: 0.8125rem;
	}

	.spin {
		animation: spin 1s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
	}
</style>
