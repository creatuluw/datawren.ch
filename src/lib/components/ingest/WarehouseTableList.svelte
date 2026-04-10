<script lang="ts">
	import Search from '@lucide/svelte/icons/search';
	import Play from '@lucide/svelte/icons/play';
	import Clock from '@lucide/svelte/icons/clock';
	import Webhook from '@lucide/svelte/icons/webhook';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Table from '@lucide/svelte/icons/table';
	import AlertCircle from '@lucide/svelte/icons/alert-circle';

	interface Pipeline {
		id: string;
		name: string;
		connectionName?: string;
		targetTable: string;
		loadingMode: string;
		queryText?: string;
		scheduleConfig?: Record<string, unknown> | null;
		webhookPath?: string | null;
		rowCount: number;
		columnCount: number;
		lastExecutedAt: string | null;
		lastExecutionStatus: string | null;
		lastErrorText: string | null;
	}

	interface Props {
		onselect?: (pipeline: Pipeline) => void;
	}

	let { onselect }: Props = $props();

	let pipelines = $state<Pipeline[]>([]);
	let searchQuery = $state('');
	let runningIds = $state<Set<string>>(new Set());

	$effect(() => {
		loadPipelines();
	});

	async function loadPipelines() {
		try {
			const res = await fetch('/api/pipelines');
			if (res.ok) {
				pipelines = await res.json();
			}
		} catch (e) {
			console.error('Failed to load pipelines:', e);
		}
	}

	function getFilteredPipelines(): Pipeline[] {
		if (!searchQuery.trim()) return pipelines;
		const q = searchQuery.toLowerCase();
		return pipelines.filter(
			(p) => p.name.toLowerCase().includes(q) || (p.connectionName || '').toLowerCase().includes(q)
		);
	}

	async function runPipeline(id: string, e: Event) {
		e.stopPropagation();
		runningIds = new Set([...runningIds, id]);

		try {
			await fetch(`/api/pipelines/${id}/run`, { method: 'POST' });
			await loadPipelines();
		} catch (err) {
			console.error('Failed to run pipeline:', err);
		} finally {
			const next = new Set(runningIds);
			next.delete(id);
			runningIds = next;
		}
	}

	function getModeIcon(mode: string) {
		switch (mode) {
			case 'scheduled':
				return Clock;
			case 'event-driven':
				return Webhook;
			default:
				return Play;
		}
	}

	function getStatusBadge(status: string | null) {
		if (!status) return { text: 'Not yet loaded', class: 'badge-muted' };
		switch (status) {
			case 'success':
				return { text: 'Success', class: 'badge-success' };
			case 'failed':
				return { text: 'Failed', class: 'badge-error' };
			case 'running':
				return { text: 'Running', class: 'badge-info' };
			default:
				return { text: status, class: 'badge-muted' };
		}
	}

	function formatTime(date: string | null): string {
		if (!date) return 'Never';
		return new Date(date).toLocaleString(undefined, {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	export function refresh() {
		loadPipelines();
	}
</script>

<div class="warehouse-panel">
	<div class="panel-header">
		<h3>Warehouse</h3>
		<span class="count-badge">{pipelines.length}</span>
	</div>

	<div class="search-bar">
		<Search size={14} />
		<input type="text" placeholder="Search pipelines..." bind:value={searchQuery} />
	</div>

	<div class="pipeline-list">
		{#if pipelines.length === 0}
			<div class="empty-state">
				<Table size={24} />
				<p>No pipelines yet</p>
				<p style="font-size: 0.75rem;">Save a query from the SQL editor to create one.</p>
			</div>
		{:else if getFilteredPipelines().length === 0}
			<div class="empty-state">No matching pipelines</div>
		{:else}
			{#each getFilteredPipelines() as pipeline (pipeline.id)}
				{@const badge = getStatusBadge(pipeline.lastExecutionStatus)}
				{@const ModeIcon = getModeIcon(pipeline.loadingMode)}
				<button class="pipeline-card" onclick={() => onselect?.(pipeline)}>
					<div class="card-top">
						<span class="card-name">{pipeline.name}</span>
						<span class="mode-icon" title={pipeline.loadingMode}>
							<ModeIcon size={12} />
						</span>
					</div>
					<div class="card-meta">
						<span class="meta-source">{pipeline.connectionName || 'Unknown'}</span>
						<span class="badge {badge.class}">{badge.text}</span>
					</div>
					<div class="card-stats">
						<span>{pipeline.rowCount.toLocaleString()} rows</span>
						<span>{pipeline.columnCount} cols</span>
						<span>{formatTime(pipeline.lastExecutedAt)}</span>
					</div>
					{#if pipeline.lastExecutionStatus === 'failed' && pipeline.lastErrorText}
						<div class="card-error">
							<AlertCircle size={12} />
							{pipeline.lastErrorText.substring(0, 80)}
						</div>
					{/if}
					{#if pipeline.loadingMode === 'on-demand' || !pipeline.lastExecutionStatus}
						<div class="card-actions">
							<button class="pipeline-card" onclick={() => onselect?.(pipeline)}>
								{#if runningIds.has(pipeline.id)}
									<Loader size={12} class="spin" />
								{:else}
									<Play size={12} />
								{/if}
								Run Now
							</button>
						</div>
					{/if}
				</button>
			{/each}
		{/if}
	</div>
</div>

<style>
	.warehouse-panel {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
	}

	.panel-header {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--border);
	}

	.panel-header h3 {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: 0.875rem;
		font-weight: 700;
	}

	.count-badge {
		font-size: 0.6875rem;
		color: var(--fg-muted);
		background: var(--bg);
		padding: 0.125rem 0.5rem;
		border-radius: 10px;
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

	.pipeline-list {
		flex: 1;
		overflow-y: auto;
		padding: 0.5rem;
	}

	.empty-state {
		padding: 2rem 1rem;
		text-align: center;
		color: var(--fg-muted);
		font-size: 0.8125rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
	}

	.pipeline-card {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
		width: 100%;
		padding: 0.75rem;
		background: none;
		border: 1px solid transparent;
		border-radius: 6px;
		cursor: pointer;
		text-align: left;
		color: var(--fg);
		font-family: 'Lekton', monospace;
		transition: all 0.1s;
		margin-bottom: 0.25rem;
	}

	.pipeline-card:hover {
		background: var(--accent-light);
		border-color: var(--border);
	}

	.card-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
	}

	.card-name {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-weight: 600;
		font-size: 0.8125rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mode-icon {
		color: var(--fg-muted);
		flex-shrink: 0;
	}

	.card-meta {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
	}

	.meta-source {
		font-size: 0.75rem;
		color: var(--fg-muted);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.badge {
		font-size: 0.625rem;
		padding: 0.125rem 0.375rem;
		border-radius: 10px;
		white-space: nowrap;
		flex-shrink: 0;
	}

	.badge-success {
		background: rgba(32, 139, 58, 0.15);
		color: var(--success);
	}

	.badge-error {
		background: rgba(181, 74, 74, 0.15);
		color: var(--error);
	}

	.badge-info {
		background: rgba(74, 107, 124, 0.15);
		color: var(--info);
	}

	.badge-muted {
		background: var(--bg);
		color: var(--fg-muted);
	}

	.card-stats {
		display: flex;
		gap: 0.75rem;
		font-size: 0.6875rem;
		color: var(--fg-muted);
	}

	.card-error {
		display: flex;
		align-items: flex-start;
		gap: 0.25rem;
		font-size: 0.6875rem;
		color: var(--error);
		opacity: 0.8;
	}

	.card-actions {
		display: flex;
		justify-content: flex-end;
		padding-top: 0.25rem;
	}

	.btn-xs {
		font-size: 0.6875rem;
		padding: 0.25rem 0.5rem;
		gap: 0.25rem;
		display: flex;
		align-items: center;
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
