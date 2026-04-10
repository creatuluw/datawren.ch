<script lang="ts">
	import Play from '@lucide/svelte/icons/play';
	import Trash from '@lucide/svelte/icons/trash-2';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import X from '@lucide/svelte/icons/x';
	import Clock from '@lucide/svelte/icons/clock';
	import CheckCircle from '@lucide/svelte/icons/check-circle';
	import XCircle from '@lucide/svelte/icons/x-circle';

	interface Props {
		pipeline: {
			id: string;
			name: string;
			queryText: string;
			targetTable: string;
			loadingMode: string;
			scheduleConfig: Record<string, unknown> | null;
			webhookPath: string | null;
			rowCount: number;
			columnCount: number;
			lastExecutedAt: string | null;
			lastExecutionStatus: string | null;
			lastErrorText: string | null;
			connectionName?: string;
		} | null;
		onclose?: () => void;
		ondeleted?: () => void;
		onrefresh?: () => void;
	}

	let { pipeline, onclose, ondeleted, onrefresh }: Props = $props();

	let history = $state<
		Array<{
			id: string;
			status: string;
			rowCount: number | null;
			durationMs: number | null;
			executionTrigger: string | null;
			startedAt: string;
		}>
	>([]);
	let loading = $state(false);
	let showDeleteConfirm = $state(false);
	let running = $state(false);

	$effect(() => {
		if (pipeline) {
			loadHistory();
		}
	});

	async function loadHistory() {
		if (!pipeline) return;
		try {
			const res = await fetch(`/api/pipelines/${pipeline.id}/history`);
			if (res.ok) {
				history = await res.json();
			}
		} catch {}
	}

	async function runPipeline() {
		if (!pipeline) return;
		running = true;
		try {
			await fetch(`/api/pipelines/${pipeline.id}/run`, { method: 'POST' });
			onrefresh?.();
			loadHistory();
		} catch {}
		running = false;
	}

	async function deletePipeline() {
		if (!pipeline) return;
		loading = true;
		try {
			await fetch(`/api/pipelines/${pipeline.id}`, { method: 'DELETE' });
			ondeleted?.();
			onclose?.();
		} catch {}
		loading = false;
	}

	function formatDuration(ms: number | null): string {
		if (!ms) return '-';
		if (ms < 1000) return `${ms}ms`;
		return `${(ms / 1000).toFixed(2)}s`;
	}

	function formatTime(date: string): string {
		return new Date(date).toLocaleString(undefined, {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			second: '2-digit'
		});
	}

	function getStatusIcon(status: string) {
		switch (status) {
			case 'success':
				return CheckCircle;
			case 'failed':
				return XCircle;
			default:
				return Clock;
		}
	}
</script>

{#if pipeline}
	<div class="detail-panel">
		<div class="detail-header">
			<h3>{pipeline.name}</h3>
			<button class="btn-icon" onclick={() => onclose?.()}>
				<X size={18} />
			</button>
		</div>

		<div class="detail-body">
			<section class="detail-section">
				<h4>Query</h4>
				<pre class="query-preview"><code>{pipeline.queryText}</code></pre>
			</section>

			<section class="detail-section">
				<h4>Configuration</h4>
				<div class="config-grid">
					<span class="config-label">Target Table</span>
					<code>{pipeline.targetTable}</code>
					<span class="config-label">Source</span>
					<code>{pipeline.connectionName || 'Unknown'}</code>
					<span class="config-label">Loading Mode</span>
					<code>{pipeline.loadingMode}</code>
					<span class="config-label">Rows / Columns</span>
					<code>{pipeline.rowCount.toLocaleString()} / {pipeline.columnCount}</code>
					{#if pipeline.webhookPath}
						<span class="config-label">Webhook Path</span>
						<code>{pipeline.webhookPath}</code>
					{/if}
				</div>
			</section>

			<section class="detail-section">
				<h4>Execution History</h4>
				{#if history.length === 0}
					<div class="empty">No executions yet</div>
				{:else}
					<div class="history-list">
						{#each history.slice(0, 20) as entry (entry.id)}
							{@const StatusIcon = getStatusIcon(entry.status)}
							<div class="history-entry">
								<span
									class:icon-success={entry.status === 'success'}
									class:icon-failed={entry.status === 'failed'}
								>
									<StatusIcon size={14} />
								</span>
								<div class="history-info">
									<span class="history-trigger">{entry.executionTrigger || 'manual'}</span>
									<span class="history-time">{formatTime(entry.startedAt)}</span>
								</div>
								<div class="history-stats">
									<span>{entry.rowCount ?? 0} rows</span>
									<span>{formatDuration(entry.durationMs)}</span>
								</div>
							</div>
						{/each}
					</div>
				{/if}
			</section>

			<div class="detail-actions">
				{#if pipeline.loadingMode === 'on-demand' || !pipeline.lastExecutionStatus}
					<button class="btn btn-primary" onclick={runPipeline} disabled={running}>
						{#if running}<Loader size={14} class="spin" />{:else}<Play size={14} />{/if}
						Run Now
					</button>
				{/if}

				{#if showDeleteConfirm}
					<div class="delete-confirm">
						<span>Delete this pipeline and its data?</span>
						<button
							class="btn btn-sm"
							style="background: var(--error); color: white; border: none;"
							onclick={deletePipeline}
							disabled={loading}>Delete</button
						>
						<button class="btn btn-secondary btn-sm" onclick={() => (showDeleteConfirm = false)}
							>Cancel</button
						>
					</div>
				{:else}
					<button class="btn btn-secondary" onclick={() => (showDeleteConfirm = true)}>
						<Trash size={14} />
						Delete
					</button>
				{/if}
			</div>
		</div>
	</div>
{/if}

<style>
	.detail-panel {
		display: flex;
		flex-direction: column;
		height: 100%;
		overflow: hidden;
	}

	.detail-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0.75rem 1rem;
		border-bottom: 1px solid var(--border);
	}

	.detail-header h3 {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: 0.9375rem;
		font-weight: 700;
	}

	.btn-icon {
		background: none;
		border: none;
		color: var(--fg-muted);
		cursor: pointer;
		padding: 4px;
		border-radius: 6px;
		display: flex;
		align-items: center;
	}

	.btn-icon:hover {
		background: var(--accent-light);
		color: var(--fg);
	}

	.detail-body {
		flex: 1;
		overflow-y: auto;
		padding: 1rem;
		display: flex;
		flex-direction: column;
		gap: 1.25rem;
	}

	.detail-section h4 {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: 0.75rem;
		font-weight: 700;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--fg-muted);
		margin-bottom: 0.5rem;
	}

	.query-preview {
		background: var(--code-bg);
		border: 1px solid var(--border);
		border-radius: 6px;
		padding: 0.75rem;
		overflow-x: auto;
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.75rem;
		line-height: 1.6;
		white-space: pre-wrap;
		word-break: break-all;
	}

	.config-grid {
		display: grid;
		grid-template-columns: auto 1fr;
		gap: 0.375rem 1rem;
		font-size: 0.8125rem;
	}

	.config-label {
		color: var(--fg-muted);
		font-size: 0.75rem;
	}

	.config-grid code {
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.75rem;
	}

	.empty {
		color: var(--fg-muted);
		font-size: 0.8125rem;
	}

	.history-list {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}

	.history-entry {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.375rem 0;
		font-size: 0.75rem;
		border-bottom: 1px solid var(--border);
	}

	.history-info {
		flex: 1;
		display: flex;
		flex-direction: column;
	}

	.history-trigger {
		font-weight: 600;
		text-transform: capitalize;
	}

	.history-time {
		color: var(--fg-muted);
		font-size: 0.6875rem;
	}

	.history-stats {
		display: flex;
		gap: 0.75rem;
		color: var(--fg-muted);
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.6875rem;
	}

	.icon-success {
		color: var(--success);
	}
	.icon-failed {
		color: var(--error);
	}

	.detail-actions {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding-top: 0.5rem;
		border-top: 1px solid var(--border);
	}

	.delete-confirm {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		font-size: 0.8125rem;
		color: var(--error);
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
