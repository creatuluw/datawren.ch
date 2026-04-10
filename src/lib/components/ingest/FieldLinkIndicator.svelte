<script lang="ts">
	interface Props {
		status: 'suggested' | 'accepted' | 'rejected';
		fromTable: string;
		fromColumn: string;
		toTable: string;
		toColumn: string;
		linkId: string;
	}

	let {
		status,
		fromTable,
		fromColumn,
		toTable,
		toColumn,
		linkId
	}: Props = $props();

	let showPopover = $state(false);
	let loading = $state(false);

	async function accept() {
		loading = true;
		try {
			await fetch(`/api/links/${linkId}/accept`, { method: 'POST' });
			status = 'accepted';
		} catch {}
		loading = false;
		showPopover = false;
	}

	async function reject() {
		loading = true;
		try {
			await fetch(`/api/links/${linkId}/reject`, { method: 'POST' });
			status = 'rejected';
		} catch {}
		loading = false;
		showPopover = false;
	}
</script>

<div class="link-indicator" onclick={() => showPopover = !showPopover}>
	{#if status === 'accepted'}
		<span class="link-icon link-accepted" title="Linked: {fromTable}.{fromColumn} → {toTable}.{toColumn}">
			&#x1F517;
		</span>
	{:else if status === 'suggested'}
		<span class="link-icon link-suggested" title="Suggested link: {fromTable}.{fromColumn} → {toTable}.{toColumn}">
			&#x1F517;
		</span>
	{/if}

	{#if showPopover && status === 'suggested'}
		<div class="popover">
			<div class="popover-title">Suggested Link</div>
			<div class="popover-detail">
				{fromTable}.{fromColumn} &harr; {toTable}.{toColumn}
			</div>
			<div class="popover-actions">
				<button class="btn btn-primary btn-xs" onclick={accept} disabled={loading}>Accept</button>
				<button class="btn btn-secondary btn-xs" onclick={reject} disabled={loading}>Reject</button>
			</div>
		</div>
	{/if}
</div>

<style>
	.link-indicator {
		position: relative;
		display: inline-flex;
		cursor: pointer;
	}

	.link-icon {
		font-size: 0.75rem;
		line-height: 1;
	}

	.link-accepted {
		opacity: 1;
	}

	.link-suggested {
		opacity: 0.5;
		border-bottom: 1px dashed var(--accent);
	}

	.popover {
		position: absolute;
		bottom: 100%;
		left: 0;
		z-index: 50;
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 6px;
		padding: 0.5rem 0.75rem;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
		white-space: nowrap;
		margin-bottom: 4px;
	}

	.popover-title {
		font-size: 0.6875rem;
		font-weight: 600;
		color: var(--fg-muted);
		margin-bottom: 0.25rem;
	}

	.popover-detail {
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.75rem;
		margin-bottom: 0.5rem;
	}

	.popover-actions {
		display: flex;
		gap: 0.375rem;
	}

	.btn-xs {
		font-size: 0.625rem;
		padding: 0.125rem 0.375rem;
	}
</style>
