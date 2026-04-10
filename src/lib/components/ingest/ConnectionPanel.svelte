<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import Database from '@lucide/svelte/icons/database';
	import FileUp from '@lucide/svelte/icons/file-up';
	import Globe from '@lucide/svelte/icons/globe';
	import Loader from '@lucide/svelte/icons/loader-circle';

	interface Props {
		onclose?: () => void;
		onconnected?: (result: {
			id: string;
			name: string;
			type: string;
			status: string;
			config: Record<string, unknown>;
		}) => void;
	}

	let { onclose, onconnected }: Props = $props();

	type SourceTab = 'file' | 'database' | 'api';
	let activeTab = $state<SourceTab>('file');
	let loading = $state(false);
	let error = $state('');

	let dbHost = $state('localhost');
	let dbPort = $state('5432');
	let dbName = $state('');
	let dbUser = $state('');
	let dbPassword = $state('');
	let apiUrl = $state('');
	let apiMethod = $state<'GET' | 'POST'>('GET');
	let apiHeaders = $state('');
	let apiBody = $state('');

	function switchTab(tab: SourceTab) {
		activeTab = tab;
		error = '';
	}

	async function handleFileUpload(files: FileList | null) {
		if (!files || files.length === 0) return;
		loading = true;
		error = '';

		try {
			const formData = new FormData();
			formData.append('file', files[0]);

			const res = await fetch('/api/upload', {
				method: 'POST',
				body: formData
			});

			if (!res.ok) {
				const data = await res.json();
				throw new Error(data.message || 'Upload failed');
			}

			const result = await res.json();
			onconnected?.(result);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Upload failed';
		} finally {
			loading = false;
		}
	}

	async function handleDatabaseConnect() {
		if (!dbHost || !dbName) {
			error = 'Host and database name are required';
			return;
		}
		loading = true;
		error = '';

		try {
			const res = await fetch('/api/connections', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: dbName,
					type: 'database',
					config: {
						host: dbHost,
						port: parseInt(dbPort),
						database: dbName,
						username: dbUser,
						passwordEncrypted: dbPassword
					}
				})
			});

			if (!res.ok) {
				const data = await res.json();
				throw new Error(data.message || 'Connection failed');
			}

			const result = await res.json();
			onconnected?.(result);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Connection failed';
		} finally {
			loading = false;
		}
	}

	async function handleApiConnect() {
		if (!apiUrl) {
			error = 'URL is required';
			return;
		}
		loading = true;
		error = '';

		try {
			let parsedHeaders: Record<string, string> = {};
			try {
				parsedHeaders = JSON.parse(apiHeaders || '{}');
			} catch {}

			const res = await fetch('/api/connections', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					name: apiUrl,
					type: 'api',
					config: {
						url: apiUrl,
						method: apiMethod,
						headers: parsedHeaders,
						body: apiBody || undefined
					}
				})
			});

			if (!res.ok) {
				const data = await res.json();
				throw new Error(data.message || 'Connection failed');
			}

			const result = await res.json();
			onconnected?.(result);
		} catch (e) {
			error = e instanceof Error ? e.message : 'Connection failed';
		} finally {
			loading = false;
		}
	}

	function handleDrop(e: DragEvent) {
		e.preventDefault();
		if (e.dataTransfer?.files) {
			handleFileUpload(e.dataTransfer.files);
		}
	}

	function handleDragOver(e: DragEvent) {
		e.preventDefault();
	}
</script>

<div class="modal-overlay" onclick={() => onclose?.()}>
	<div class="modal-content" onclick={(e) => e.stopPropagation()}>
		<div class="modal-header">
			<h2>Connect Data Source</h2>
			<button class="btn-icon" onclick={() => onclose?.()}>
				<X size={20} />
			</button>
		</div>

		<div class="source-tabs">
			<button
				class="source-tab"
				class:active={activeTab === 'file'}
				onclick={() => switchTab('file')}
			>
				<FileUp size={18} />
				<span>File</span>
			</button>
			<button
				class="source-tab"
				class:active={activeTab === 'database'}
				onclick={() => switchTab('database')}
			>
				<Database size={18} />
				<span>Database</span>
			</button>
			<button
				class="source-tab"
				class:active={activeTab === 'api'}
				onclick={() => switchTab('api')}
			>
				<Globe size={18} />
				<span>API</span>
			</button>
		</div>

		<div class="modal-body">
			{#if error}
				<div class="alert alert-error">{error}</div>
			{/if}

			{#if activeTab === 'file'}
				<div class="drop-zone" ondrop={handleDrop} ondragover={handleDragOver}>
					<FileUp size={32} />
					<p>Drag & drop a file here</p>
					<p style="color: var(--fg-muted); font-size: 0.8125rem;">
						CSV, Parquet, or JSON (max 500MB)
					</p>
					<label class="btn btn-secondary" style="margin-top: 1rem; cursor: pointer;">
						Browse Files
						<input
							type="file"
							accept=".csv,.parquet,.json,.ndjson,.jsonl"
							style="display: none;"
							onchange={(e) => handleFileUpload((e.target as HTMLInputElement).files)}
						/>
					</label>
				</div>
			{:else if activeTab === 'database'}
				<form
					class="form-stack"
					onsubmit={(e) => {
						e.preventDefault();
						handleDatabaseConnect();
					}}
				>
					<div class="form-row">
						<div class="form-group" style="flex: 3;">
							<label>Host</label>
							<input type="text" bind:value={dbHost} placeholder="localhost" />
						</div>
						<div class="form-group" style="flex: 1;">
							<label>Port</label>
							<input type="text" bind:value={dbPort} placeholder="5432" />
						</div>
					</div>
					<div class="form-group">
						<label>Database</label>
						<input type="text" bind:value={dbName} placeholder="my_database" />
					</div>
					<div class="form-group">
						<label>Username</label>
						<input type="text" bind:value={dbUser} placeholder="user" />
					</div>
					<div class="form-group">
						<label>Password</label>
						<input type="password" bind:value={dbPassword} placeholder="password" />
					</div>
					<div class="form-actions">
						<button type="submit" class="btn btn-primary" disabled={loading}>
							{#if loading}<Loader size={16} class="spin" />{/if}
							Connect
						</button>
					</div>
				</form>
			{:else if activeTab === 'api'}
				<form
					class="form-stack"
					onsubmit={(e) => {
						e.preventDefault();
						handleApiConnect();
					}}
				>
					<div class="form-group">
						<label>URL</label>
						<input type="url" bind:value={apiUrl} placeholder="https://api.example.com/data" />
					</div>
					<div class="form-group">
						<label>Method</label>
						<div class="btn-group">
							<button
								type="button"
								class="btn btn-sm"
								class:btn-primary={apiMethod === 'GET'}
								class:btn-secondary={apiMethod !== 'GET'}
								onclick={() => (apiMethod = 'GET')}>GET</button
							>
							<button
								type="button"
								class="btn btn-sm"
								class:btn-primary={apiMethod === 'POST'}
								class:btn-secondary={apiMethod !== 'POST'}
								onclick={() => (apiMethod = 'POST')}>POST</button
							>
						</div>
					</div>
					<div class="form-group">
						<label>Headers (JSON)</label>
						<textarea
							bind:value={apiHeaders}
							placeholder={'{"Authorization": "Bearer ..."}'}
							rows={2}
						></textarea>
					</div>
					{#if apiMethod === 'POST'}
						<div class="form-group">
							<label>Body</label>
							<textarea bind:value={apiBody} placeholder={'{"key": "value"}'} rows={3}></textarea>
						</div>
					{/if}
					<div class="form-actions">
						<button type="submit" class="btn btn-primary" disabled={loading}>
							{#if loading}<Loader size={16} class="spin" />{/if}
							Connect
						</button>
					</div>
				</form>
			{/if}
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
		opacity: 1;
		visibility: visible;
	}

	.modal-content {
		background: var(--bg-elevated);
		border: 1px solid var(--border);
		border-radius: 12px;
		width: 90%;
		max-width: 520px;
		max-height: 90vh;
		overflow-y: auto;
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

	.source-tabs {
		display: flex;
		border-bottom: 1px solid var(--border);
	}

	.source-tab {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.5rem;
		padding: 0.875rem;
		background: none;
		border: none;
		border-bottom: 2px solid transparent;
		color: var(--fg-muted);
		cursor: pointer;
		font-family: 'Lekton', monospace;
		font-size: 0.875rem;
		transition: all 0.15s;
	}

	.source-tab:hover {
		color: var(--fg);
		background: var(--accent-light);
	}

	.source-tab.active {
		color: var(--accent);
		border-bottom-color: var(--accent);
	}

	.modal-body {
		padding: 1.5rem;
	}

	.drop-zone {
		border: 2px dashed var(--border-hover);
		border-radius: 8px;
		padding: 3rem 2rem;
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
		color: var(--fg-muted);
		transition:
			border-color 0.15s,
			background 0.15s;
	}

	.drop-zone:hover {
		border-color: var(--accent);
		background: var(--accent-light);
	}

	.form-stack {
		display: flex;
		flex-direction: column;
		gap: 1rem;
	}

	.form-row {
		display: flex;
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
	.form-group textarea {
		padding: 0.5rem 0.75rem;
		background: var(--bg);
		border: 1px solid var(--border);
		border-radius: 6px;
		color: var(--fg);
		font-family: 'JetBrains Mono', monospace;
		font-size: 0.8125rem;
		resize: vertical;
	}

	.form-group input:focus,
	.form-group textarea:focus {
		outline: none;
		border-color: var(--accent);
		box-shadow: 0 0 0 2px var(--accent-light);
	}

	.form-actions {
		display: flex;
		justify-content: flex-end;
		padding-top: 0.5rem;
	}

	.btn-group {
		display: flex;
		gap: 0.5rem;
	}

	.spin {
		animation: spin 1s linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(360deg);
		}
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
</style>
