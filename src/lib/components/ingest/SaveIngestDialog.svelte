<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import Save from '@lucide/svelte/icons/save';
	import Loader from '@lucide/svelte/icons/loader-circle';
	import Clock from '@lucide/svelte/icons/clock';
	import Webhook from '@lucide/svelte/icons/webhook';
	import Play from '@lucide/svelte/icons/play';
	import Copy from '@lucide/svelte/icons/copy';

	interface Props {
		sql: string;
		connectionId?: string;
		onclose?: () => void;
		oncreated?: (result: { id: string; name: string; webhookPath: string | null }) => void;
	}

	let { sql, connectionId, onclose, oncreated }: Props = $props();

	type LoadingMode = 'on-demand' | 'scheduled' | 'event-driven';
	let name = $state('');
	let loadingMode = $state<LoadingMode>('on-demand');
	let scheduleInterval = $state('every-1-hour');
	let loading = $state(false);
	let error = $state('');
	let createdWebhookUrl = $state('');

	async function handleSubmit() {
		if (!name.trim()) {
			error = 'Pipeline name is required';
			return;
		}

		loading = true;
		error = '';

		try {
			const body: Record<string, unknown> = {
				name,
				connectionId: connectionId || '',
				queryText: sql,
				loadingMode
			};

			if (loadingMode === 'scheduled') {
				const intervalMs = parseInterval(scheduleInterval);
				body.scheduleConfig = { intervalMs, cronExpression: scheduleInterval };
			}

			const res = await fetch('/api/pipelines', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify(body)
			});

			const data = await res.json();

			if (!res.ok) {
				throw new Error(data.message || 'Failed to create pipeline');
			}

			oncreated?.({
				id: data.id,
				name: data.name,
				webhookPath: data.webhookPath || null
			});
		} catch (e) {
			error = e instanceof Error ? e.message : 'Failed to create pipeline';
		} finally {
			loading = false;
		}
	}

	function parseInterval(interval: string): number {
		const map: Record<string, number> = {
			'every-15-minutes': 900000,
			'every-30-minutes': 1800000,
			'every-1-hour': 3600000,
			'every-6-hours': 21600000,
			'every-12-hours': 43200000,
			daily: 86400000
		};
		return map[interval] || 3600000;
	}

	function copyWebhookUrl() {
		if (createdWebhookUrl) {
			navigator.clipboard.writeText(createdWebhookUrl);
		}
	}
</script>

<div class="modal-overlay" onclick={() => onclose?.()}>
	<div class="modal-content" onclick={(e) => e.stopPropagation()}>
		<div class="modal-header">
			<h2>Save as Ingest Pipeline</h2>
			<button class="btn-icon" onclick={() => onclose?.()}>
				<X size={20} />
			</button>
		</div>

		<div class="modal-body">
			{#if error}
				<div class="alert alert-error">{error}</div>
			{/if}

			<form
				class="form-stack"
				onsubmit={(e) => {
					e.preventDefault();
					handleSubmit();
				}}
			>
				<div class="form-group">
					<label>Pipeline Name</label>
					<input type="text" bind:value={name} placeholder="my_pipeline" />
				</div>

				<div class="form-group">
					<label>Loading Mode</label>
					<div class="mode-cards">
						<button
							type="button"
							class="mode-card"
							class:active={loadingMode === 'on-demand'}
							onclick={() => (loadingMode = 'on-demand')}
						>
							<Play size={18} />
							<span>On-demand</span>
						</button>
						<button
							type="button"
							class="mode-card"
							class:active={loadingMode === 'scheduled'}
							onclick={() => (loadingMode = 'scheduled')}
						>
							<Clock size={18} />
							<span>Scheduled</span>
						</button>
						<button
							type="button"
							class="mode-card"
							class:active={loadingMode === 'event-driven'}
							onclick={() => (loadingMode = 'event-driven')}
						>
							<Webhook size={18} />
							<span>Event-driven</span>
						</button>
					</div>
				</div>

				{#if loadingMode === 'scheduled'}
					<div class="form-group">
						<label>Interval</label>
						<select bind:value={scheduleInterval}>
							<option value="every-15-minutes">Every 15 minutes</option>
							<option value="every-30-minutes">Every 30 minutes</option>
							<option value="every-1-hour">Every hour</option>
							<option value="every-6-hours">Every 6 hours</option>
							<option value="every-12-hours">Every 12 hours</option>
							<option value="daily">Daily</option>
						</select>
					</div>
				{/if}

				{#if loadingMode === 'event-driven' && createdWebhookUrl}
					<div class="form-group">
						<label>Webhook URL</label>
						<div class="webhook-display">
							<code>{createdWebhookUrl}</code>
							<button type="button" class="btn-icon" onclick={copyWebhookUrl}>
								<Copy size={14} />
							</button>
						</div>
					</div>
				{/if}

				<div class="form-actions">
					<button type="button" class="btn btn-secondary" onclick={() => onclose?.()}>Cancel</button
					>
					<button type="submit" class="btn btn-primary" disabled={loading || !name.trim()}>
						{#if loading}<Loader size={16} class="spin" />{/if}
						<Save size={14} />
						Create Pipeline
					</button>
				</div>
			</form>
		</div>
	</div>
</div>

<style>
	.modal-overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.5);
		display: flex;
		align-items: center;
		justify-content: center;
		z-index: 100;
		backdrop-filter: blur(4px);
	}

	.modal-content {
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 12px;
		width: 90%;
		max-width: 460px;
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
	}

	.modal-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 1.25rem 1.5rem;
		border-bottom: 1px solid var(--border);
	}

	.modal-header h2 {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: 1.125rem;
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

	.modal-body {
		padding: 1.5rem;
	}

	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.form-group {
		display: flex;
		flex-direction: column;
		gap: 0.375rem;
	}

	.form-group label {
		font-size: 0.75rem;
		font-weight: 600;
		color: var(--fg-muted);
		text-transform: uppercase;
		letter-spacing: 0.05em;
	}

	.form-group input,
	.form-group select {
		padding: 0.5rem 0.75rem;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--fg);
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.8125rem;
	}

	.form-group input:focus,
	.form-group select:focus {
		outline: none;
		border-color: var(--accent);
		box-shadow: 0 0 0 2px var(--accent-light);
	}

	.mode-cards {
		display: flex;
		gap: 0.5rem;
	}

	.mode-card {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.375rem;
		padding: 0.75rem 0.5rem;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 6px;
		cursor: pointer;
		color: var(--fg-muted);
		font-family: 'Lekton', monospace;
		font-size: 0.75rem;
		transition: all 0.15s;
	}

	.mode-card:hover {
		border-color: var(--accent);
		color: var(--fg);
	}

	.mode-card.active {
		background: var(--accent-light);
		border-color: var(--accent);
		color: var(--accent);
	}

	.webhook-display {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.5rem 0.75rem;
		background: var(--code-bg);
		border: 1px solid var(--border);
		border-radius: 6px;
	}

	.webhook-display code {
		flex: 1;
		font-size: 0.75rem;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
		gap: 0.5rem;
		padding-top: 0.5rem;
	}

	.alert {
		padding: 0.75rem 1rem;
		border-radius: 6px;
		font-size: 0.8125rem;
		margin-bottom: 0.5rem;
	}

	.alert-error {
		background: rgba(181, 74, 74, 0.1);
		border: 1px solid rgba(181, 74, 74, 0.2);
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
