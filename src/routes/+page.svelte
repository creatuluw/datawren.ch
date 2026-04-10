<script lang="ts">
	import Header from '$lib/components/Header.svelte';
	import ConnectionPanel from '$lib/components/ingest/ConnectionPanel.svelte';
	import SchemaTree from '$lib/components/ingest/SchemaTree.svelte';
	import SqlEditor from '$lib/components/ingest/SqlEditor.svelte';
	import WarehouseTableList from '$lib/components/ingest/WarehouseTableList.svelte';
	import SaveIngestDialog from '$lib/components/ingest/SaveIngestDialog.svelte';
	import PipelineDetail from '$lib/components/ingest/PipelineDetail.svelte';

	let showConnectionPanel = $state(false);
	let showSaveDialog = $state(false);
	let editorSql = $state('');
	let activeConnectionId = $state('');
	let selectedPipeline = $state<{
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
	} | null>(null);

	function handleConnected(connection: {
		id: string;
		type: string;
		name: string;
		status: string;
		config: Record<string, unknown>;
	}) {
		activeConnectionId = connection.id;
		showConnectionPanel = false;
	}

	function handleInsert(detail: { reference: string }) {
		editorSql += ' ' + detail.reference;
	}

	function handlePreview(detail: { sql: string }) {
		editorSql = detail.sql;
	}

	function handleSaveRequest(detail: { sql: string }) {
		editorSql = detail.sql;
		showSaveDialog = true;
	}

	function handlePipelineCreated(_result: {
		id: string;
		name: string;
		webhookPath: string | null;
	}) {
		showSaveDialog = false;
	}

	function handlePipelineSelect(pipeline: {
		id: string;
		name: string;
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
		connectionName?: string;
	}) {
		selectedPipeline = {
			...pipeline,
			queryText: pipeline.queryText ?? '',
			scheduleConfig: pipeline.scheduleConfig ?? null,
			webhookPath: pipeline.webhookPath ?? null
		};
	}

	function refreshWarehouse() {}
</script>

<svelte:head>
	<title>DataWren — Ingest Workspace</title>
	<meta
		name="description"
		content="Connect data sources, write queries, and build ingest pipelines."
	/>
</svelte:head>

<div class="workspace">
	<Header onConnect={() => (showConnectionPanel = true)} />

	<main class="workspace-main">
		<aside class="panel-left">
			<SchemaTree oninsert={handleInsert} />
		</aside>

		<section class="panel-center">
			{#if selectedPipeline}
				<PipelineDetail
					pipeline={selectedPipeline}
					onclose={() => (selectedPipeline = null)}
					ondeleted={refreshWarehouse}
					onrefresh={refreshWarehouse}
				/>
			{:else}
				<SqlEditor onsave={handleSaveRequest} onpreview={handlePreview} />
			{/if}
		</section>

		<aside class="panel-right">
			<WarehouseTableList onselect={handlePipelineSelect} />
		</aside>
	</main>
</div>

{#if showConnectionPanel}
	<ConnectionPanel onclose={() => (showConnectionPanel = false)} onconnected={handleConnected} />
{/if}

{#if showSaveDialog}
	<SaveIngestDialog
		sql={editorSql}
		connectionId={activeConnectionId}
		onclose={() => (showSaveDialog = false)}
		oncreated={handlePipelineCreated}
	/>
{/if}

<style>
	.workspace {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
		background: var(--bg);
	}

	.workspace-main {
		flex: 1;
		display: grid;
		grid-template-columns: 260px 1fr 300px;
		gap: 0;
		overflow: hidden;
		height: calc(100vh - 52px);
	}

	.panel-left,
	.panel-right {
		border-right: 1px solid var(--border);
		overflow: hidden;
		display: flex;
		flex-direction: column;
		background: var(--bg-elevated);
	}

	.panel-right {
		border-right: none;
		border-left: 1px solid var(--border);
	}

	.panel-center {
		overflow: hidden;
		display: flex;
		flex-direction: column;
		background: var(--bg);
	}

	@media (max-width: 900px) {
		.workspace-main {
			grid-template-columns: 1fr;
			grid-template-rows: auto 1fr auto;
		}

		.panel-left,
		.panel-right {
			border: none;
			border-bottom: 1px solid var(--border);
			max-height: 200px;
		}

		.panel-right {
			border-bottom: none;
			border-top: 1px solid var(--border);
		}
	}
</style>
