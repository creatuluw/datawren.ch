<script lang="ts">
	import Header from '$lib/components/Header.svelte';
	import Plug from '@lucide/svelte/icons/plug';
</script>

<svelte:head>
	<title>DataWren — Intelligent Data Engineering</title>
	<meta
		name="description"
		content="DataWren helps you build, monitor, and optimize your data pipelines with confidence."
	/>
</svelte:head>

<div class="page-wrapper">
	<Header />

	<!-- Main Content -->
	<main class="main-content">
		<div class="connect-section">
			<h1 class="connect-title">
				Welcome to
				<span
					style="background: linear-gradient(135deg, var(--accent) 0%, var(--fg) 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;"
					>DataWren</span
				>
			</h1>
			<p class="connect-description">
				Connect your data sources and start building intelligent pipelines.
			</p>
			<button class="btn btn-primary btn-lg connect-btn">
				<Plug size={20} />
				Connect
			</button>
		</div>
	</main>

	<!-- Footer -->
	<footer class="footer">
		<div class="footer-content">
			<div style="display: flex; align-items: center; gap: 10px; margin-bottom: 1rem;">
				<svg
					width="24"
					height="24"
					viewBox="0 0 28 28"
					fill="none"
					xmlns="http://www.w3.org/2000/svg"
				>
					<circle cx="14" cy="14" r="12" stroke="var(--accent)" stroke-width="2.5" fill="none" />
					<path
						d="M9 10 L14 18 L19 10"
						stroke="var(--accent)"
						stroke-width="2.5"
						stroke-linecap="round"
						stroke-linejoin="round"
						fill="none"
					/>
				</svg>
				<span class="font-display" style="font-weight: 700; font-size: 1rem;">DataWren</span>
			</div>
			<p style="color: var(--fg-muted); font-size: 0.8125rem; line-height: 1.6; max-width: 300px;">
				Building the future of data engineering tooling. Open source, developer-first.
			</p>
		</div>
		<div class="footer-bottom">
			<p style="color: var(--fg-muted); font-size: 0.75rem;">
				© {new Date().getFullYear()} DataWren. All rights reserved.
			</p>
		</div>
	</footer>
</div>

<style>
	.page-wrapper {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}

	.main-content {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: center;
		padding: 4rem 2rem;
	}

	.connect-section {
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1.5rem;
	}

	.connect-title {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: clamp(2rem, 5vw, 3.5rem);
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.02em;
	}

	.connect-description {
		font-size: 1.125rem;
		color: var(--fg-muted);
		line-height: 1.7;
		max-width: 460px;
	}

	.connect-btn {
		display: inline-flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}

	/* Footer */
	.footer {
		border-top: 1px solid var(--border);
		padding: 3rem 2rem 2rem;
		margin-top: auto;
		max-width: 1200px;
		margin-left: auto;
		margin-right: auto;
		width: 100%;
	}

	.footer-content {
		margin-bottom: 2rem;
	}

	.footer-bottom {
		border-top: 1px solid var(--border);
		padding-top: 1.5rem;
	}
</style>
