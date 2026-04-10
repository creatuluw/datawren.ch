<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Search from '@lucide/svelte/icons/search';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';

	interface SchemaColumn {
		name: string;
		type: string;
	}

	interface SchemaTable {
		name: string;
		columns: SchemaColumn[];
	}

	interface SchemaInfo {
		source: string;
		connectionId: string;
		tables: SchemaTable[];
	}

	interface Props {
		oninsert?: (detail: { reference: string }) => void;
	}

	let { oninsert }: Props = $props();

	let schemas = $state<SchemaInfo[]>([]);
	let expandedTables = $state<Set<string>>(new Set());
	let searchQuery = $state('');
	let loading = $state(false);

	$effect(() => {
		loadSchema();
	});

	async function loadSchema() {
		loading = true;
		try {
			const res = await fetch('/api/schema');
			if (res.ok) {
				schemas = await res.json();
			}
		} catch (e) {
			console.error('Failed to load schema:', e);
		} finally {
			loading = false;
		}
	}

	function toggleTable(tableName: string) {
		const next = new Set(expandedTables);
		if (next.has(tableName)) {
			next.delete(tableName);
		} else {
			next.add(tableName);
		}
		expandedTables = next;
	}

	function getFilteredTables(): SchemaTable[] {
		const allTables = schemas.flatMap((s) => s.tables);
		if (!searchQuery.trim()) return allTables;
		const q = searchQuery.toLowerCase();
		return allTables.filter((t) => t.name.toLowerCase().includes(q));
	}

	function handleDoubleClick(tableName: string, columnName?: string) {
		const ref = columnName ? `${tableName}.${columnName}` : tableName;
		oninsert?.({ reference: ref });
	}
</script>

<div class="schema-panel">
	<div class="panel-header">
		<h3>Schema</h3>
		<button class="btn-icon" onclick={loadSchema} title="Refresh schema" disabled={loading}>
			<RefreshCw size={14} />
		</button>
	</div>

	<div class="search-bar">
		<Search size={14} />
		<input type="text" placeholder="Search tables..." bind:value={searchQuery} />
	</div>

	<div class="table-list">
		{#if loading && schemas.length === 0}
			<div class="empty-state">Loading schema...</div>
		{:else if getFilteredTables().length === 0}
			<div class="empty-state">
				{#if searchQuery}
					No tables match "{searchQuery}"
				{:else}
					No tables yet. Connect a source to get started.
				{/if}
			</div>
		{:else}
			{#each getFilteredTables() as table (table.name)}
				<div class="table-item">
					<button
						class="table-header"
						onclick={() => toggleTable(table.name)}
						ondblclick={() => handleDoubleClick(table.name)}
					>
						{#if expandedTables.has(table.name)}
							<ChevronDown size={14} />
						{:else}
							<ChevronRight size={14} />
						{/if}
						<span class="table-name">{table.name}</span>
						<span class="column-count">{table.columns.length}</span>
					</button>

					{#if expandedTables.has(table.name)}
						<div class="column-list">
							{#each table.columns as col (col.name)}
								<button
									class="column-item"
									ondblclick={() => handleDoubleClick(table.name, col.name)}
								>
									<span class="col-name">{col.name}</span>
									<span class="col-type">{col.type}</span>
								</button>
							{/each}
						</div>
					{/if}
				</div>
			{/each}
		{/if}
	</div>
</div>

<style>
	.schema-panel {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
	}

	.panel-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--border);
	}

	.panel-header h3 {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: 0.875rem;
		font-weight: 700;
	}

	.btn-icon {
		background: none;
		border: none;
		color: var(--fg-muted);
		cursor: pointer;
		padding: 4px;
		border-radius: 4px;
		display: flex;
		align-items: center;
	}

	.btn-icon:hover:not(:disabled) {
		background: var(--accent-light);
		color: var(--accent);
	}

	.btn-icon:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.search-bar {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 1rem;
		border-bottom: 1px solid var(--border);
		color: var(--fg-muted);
	}

	.search-bar input {
		flex: 1;
		background: none;
		border: none;
		color: var(--fg);
		font-family: 'Lekton', monospace;
		font-size: 0.8125rem;
		outline: none;
	}

	.table-list {
		flex: 1;
		overflow-y: auto;
		padding: 0.25rem 0;
	}

	.empty-state {
		padding: 2rem 1rem;
		text-align: center;
		color: var(--fg-muted);
		font-size: 0.8125rem;
	}

	.table-item {
		border-bottom: 1px solid transparent;
	}

	.table-header {
		display: flex;
		align-items: center;
		gap: 0.375rem;
		width: 100%;
		padding: 0.375rem 0.75rem;
		background: none;
		border: none;
		color: var(--fg);
		cursor: pointer;
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.8125rem;
		text-align: left;
		transition: background 0.1s;
	}

	.table-header:hover {
		background: var(--accent-light);
	}

	.table-name {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.column-count {
		font-size: 0.6875rem;
		color: var(--fg-muted);
		background: var(--bg);
		padding: 0.125rem 0.375rem;
		border-radius: 10px;
	}

	.column-list {
		padding-left: 1.5rem;
	}

	.column-item {
		display: flex;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		padding: 0.25rem 0.75rem;
		background: none;
		border: none;
		cursor: pointer;
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.75rem;
		text-align: left;
		transition: background 0.1s;
	}

	.column-item:hover {
		background: var(--accent-light);
	}

	.col-name {
		color: var(--fg);
	}

	.col-type {
		font-size: 0.6875rem;
		color: var(--accent);
		opacity: 0.7;
	}
</style>
