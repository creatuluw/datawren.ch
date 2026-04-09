<script lang="ts">
	let darkMode = $state(false);

	const pipelineCode = `<pre><code><span style="color: var(--fg-muted);"># DataWren Pipeline Configuration</span>
<span style="color: var(--accent);">source</span> <span style="color: var(--warning);">"postgres"</span> {
  host     = <span style="color: var(--warning);">"db.internal"</span>
  database = <span style="color: var(--warning);">"analytics"</span>
}

<span style="color: var(--accent);">transform</span> <span style="color: var(--warning);">"clean_events"</span> {
  filter    = <span style="color: var(--warning);">"status = 200"</span>
  aggregate = <span style="color: var(--warning);">"hourly"</span>
}

<span style="color: var(--accent);">sink</span> <span style="color: var(--warning);">"datawarehouse"</span> {
  type = <span style="color: var(--warning);">"bigquery"</span>
  table = <span style="color: var(--warning);">"events.clean"</span>
}</code></pre>`;

	function toggleTheme() {
		darkMode = !darkMode;
		if (darkMode) {
			document.documentElement.setAttribute('data-theme', 'dark');
			localStorage.setItem('datawren-theme', 'dark');
		} else {
			document.documentElement.removeAttribute('data-theme');
			localStorage.setItem('datawren-theme', 'light');
		}
	}

	$effect(() => {
		const saved = localStorage.getItem('datawren-theme');
		if (saved === 'dark') {
			darkMode = true;
			document.documentElement.setAttribute('data-theme', 'dark');
		}
	});
</script>

<svelte:head>
	<title>DataWren — Intelligent Data Engineering</title>
	<meta
		name="description"
		content="DataWren helps you build, monitor, and optimize your data pipelines with confidence."
	/>
</svelte:head>

<div class="page-wrapper">
	<!-- Navbar -->
	<nav class="navbar" style="position: sticky; top: 0; z-index: 50; backdrop-filter: blur(12px);">
		<a href="/" class="navbar-brand">
			<svg
				width="28"
				height="28"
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
			DataWren
		</a>
		<div class="navbar-nav">
			<a href="#features" class="navbar-link">Features</a>
			<a href="#about" class="navbar-link">About</a>
			<a href="#status" class="navbar-link">Status</a>
		</div>
		<div class="navbar-actions">
			<button class="theme-toggle" onclick={toggleTheme} aria-label="Toggle theme">
				<svg
					class="sun-icon"
					xmlns="http://www.w3.org/2000/svg"
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<circle cx="12" cy="12" r="5"></circle>
					<line x1="12" y1="1" x2="12" y2="3"></line>
					<line x1="12" y1="21" x2="12" y2="23"></line>
					<line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
					<line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
					<line x1="1" y1="12" x2="3" y2="12"></line>
					<line x1="21" y1="12" x2="23" y2="12"></line>
					<line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
					<line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
				</svg>
				<svg
					class="moon-icon"
					xmlns="http://www.w3.org/2000/svg"
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
				</svg>
			</button>
			<a href="#contact" class="btn btn-primary btn-sm" style="text-decoration: none;"
				>Get Started</a
			>
		</div>
	</nav>

	<!-- Hero Section -->
	<section class="hero-section">
		<div class="hero-content">
			<div class="hero-badge">
				<span class="tag active" style="font-size: 0.75rem;">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="12"
						height="12"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" /></svg
					>
					Under Development
				</span>
			</div>
			<h1 class="hero-title">
				Intelligent Data<br />
				<span
					style="background: linear-gradient(135deg, var(--accent) 0%, var(--fg) 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;"
					>Engineering</span
				>
			</h1>
			<p class="hero-description">
				DataWren helps you build, monitor, and optimize your data pipelines with confidence. Modern
				tooling for modern data teams.
			</p>
			<div class="hero-actions">
				<a href="#features" class="btn btn-primary btn-lg" style="text-decoration: none;">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg
					>
					Explore Features
				</a>
				<a href="#about" class="btn btn-outline btn-lg" style="text-decoration: none;">Learn More</a
				>
			</div>
		</div>
		<div class="hero-visual">
			<div class="code-preview">
				<div class="preview-toolbar">
					<div class="preview-dots">
						<span class="preview-dot"></span>
						<span class="preview-dot"></span>
						<span class="preview-dot"></span>
					</div>
					<span class="code-language">pipeline.config</span>
				</div>
				<div class="code-preview-body">
					{@html pipelineCode}
				</div>
			</div>
		</div>
	</section>

	<!-- Divider -->
	<div style="max-width: 1200px; margin: 0 auto; padding: 0 2rem;">
		<div class="divider-text">Built for Data Engineers</div>
	</div>

	<!-- Features Section -->
	<section id="features" class="features-section">
		<div class="section-heading">
			<h2 class="font-display" style="font-size: 2rem; font-weight: 800; margin-bottom: 0.5rem;">
				What We're Building
			</h2>
			<p style="color: var(--fg-muted); font-size: 1.05rem; max-width: 560px;">
				A comprehensive toolkit designed to simplify every stage of your data engineering workflow.
			</p>
		</div>
		<div class="features-grid">
			<div class="card card-hover">
				<div class="card-body" style="padding: 2rem;">
					<div
						style="width: 44px; height: 44px; background: var(--accent-light); border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							><polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" /></svg
						>
					</div>
					<h3 class="card-title" style="font-size: 1.25rem; margin-bottom: 0.75rem;">
						Pipeline Builder
					</h3>
					<p class="card-text">
						Design and configure data pipelines with an intuitive, code-first approach. Version
						control and collaborate with your team.
					</p>
					<div style="display: flex; gap: 0.5rem; margin-top: 1.25rem;">
						<span class="badge badge-success" style="font-size: 0.625rem; padding: 3px 8px;"
							>In Progress</span
						>
					</div>
				</div>
			</div>

			<div class="card card-hover">
				<div class="card-body" style="padding: 2rem;">
					<div
						style="width: 44px; height: 44px; background: var(--accent-light); border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg
						>
					</div>
					<h3 class="card-title" style="font-size: 1.25rem; margin-bottom: 0.75rem;">
						Real-time Monitoring
					</h3>
					<p class="card-text">
						Track pipeline health, data freshness, and quality metrics in real time. Get alerted
						before issues become incidents.
					</p>
					<div style="display: flex; gap: 0.5rem; margin-top: 1.25rem;">
						<span
							class="badge"
							style="font-size: 0.625rem; padding: 3px 8px; background: var(--fg-muted);"
							>Planned</span
						>
					</div>
				</div>
			</div>

			<div class="card card-hover">
				<div class="card-body" style="padding: 2rem;">
					<div
						style="width: 44px; height: 44px; background: var(--accent-light); border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" /></svg
						>
					</div>
					<h3 class="card-title" style="font-size: 1.25rem; margin-bottom: 0.75rem;">
						Data Quality Gates
					</h3>
					<p class="card-text">
						Define expectations and constraints for your data. Automatically validate schemas,
						distributions, and business rules.
					</p>
					<div style="display: flex; gap: 0.5rem; margin-top: 1.25rem;">
						<span
							class="badge"
							style="font-size: 0.625rem; padding: 3px 8px; background: var(--fg-muted);"
							>Planned</span
						>
					</div>
				</div>
			</div>

			<div class="card card-hover">
				<div class="card-body" style="padding: 2rem;">
					<div
						style="width: 44px; height: 44px; background: var(--accent-light); border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							><circle cx="12" cy="12" r="3" /><path
								d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"
							/></svg
						>
					</div>
					<h3 class="card-title" style="font-size: 1.25rem; margin-bottom: 0.75rem;">
						Smart Optimization
					</h3>
					<p class="card-text">
						Automatically optimize query performance, resource allocation, and cost. Let DataWren
						handle the tuning.
					</p>
					<div style="display: flex; gap: 0.5rem; margin-top: 1.25rem;">
						<span
							class="badge"
							style="font-size: 0.625rem; padding: 3px 8px; background: var(--fg-muted);"
							>Planned</span
						>
					</div>
				</div>
			</div>

			<div class="card card-hover">
				<div class="card-body" style="padding: 2rem;">
					<div
						style="width: 44px; height: 44px; background: var(--accent-light); border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><line
								x1="3"
								y1="9"
								x2="21"
								y2="9"
							/><line x1="9" y1="21" x2="9" y2="9" /></svg
						>
					</div>
					<h3 class="card-title" style="font-size: 1.25rem; margin-bottom: 0.75rem;">
						Data Catalog
					</h3>
					<p class="card-text">
						Discover, understand, and trust your data. Automatic lineage tracking and documentation
						generation.
					</p>
					<div style="display: flex; gap: 0.5rem; margin-top: 1.25rem;">
						<span
							class="badge"
							style="font-size: 0.625rem; padding: 3px 8px; background: var(--fg-muted);"
							>Planned</span
						>
					</div>
				</div>
			</div>

			<div class="card card-hover">
				<div class="card-body" style="padding: 2rem;">
					<div
						style="width: 44px; height: 44px; background: var(--accent-light); border-radius: 12px; display: flex; align-items: center; justify-content: center; margin-bottom: 1.25rem;"
					>
						<svg
							xmlns="http://www.w3.org/2000/svg"
							width="22"
							height="22"
							viewBox="0 0 24 24"
							fill="none"
							stroke="var(--accent)"
							stroke-width="2"
							stroke-linecap="round"
							stroke-linejoin="round"
							><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle
								cx="9"
								cy="7"
								r="4"
							/><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg
						>
					</div>
					<h3 class="card-title" style="font-size: 1.25rem; margin-bottom: 0.75rem;">
						Team Collaboration
					</h3>
					<p class="card-text">
						Share pipelines, review changes, and manage access controls. Built for teams that move
						fast together.
					</p>
					<div style="display: flex; gap: 0.5rem; margin-top: 1.25rem;">
						<span
							class="badge"
							style="font-size: 0.625rem; padding: 3px 8px; background: var(--fg-muted);"
							>Planned</span
						>
					</div>
				</div>
			</div>
		</div>
	</section>

	<!-- About / Stats Section -->
	<section id="about" class="stats-section">
		<div class="section-heading">
			<h2 class="font-display" style="font-size: 2rem; font-weight: 800; margin-bottom: 0.5rem;">
				The Journey
			</h2>
			<p style="color: var(--fg-muted); font-size: 1.05rem; max-width: 560px;">
				We're just getting started. Here's a look at where we are on the roadmap.
			</p>
		</div>
		<div class="steps" style="max-width: 800px; margin: 2rem auto 0;">
			<div class="step completed">
				<div class="step-indicator">✓</div>
				<div class="step-content">
					<div class="step-title">Foundation</div>
					<div class="step-description">Core architecture & design system</div>
				</div>
			</div>
			<div class="step active">
				<div class="step-indicator">2</div>
				<div class="step-content">
					<div class="step-title">Pipeline Builder</div>
					<div class="step-description">Visual pipeline configuration</div>
				</div>
			</div>
			<div class="step">
				<div class="step-indicator">3</div>
				<div class="step-content">
					<div class="step-title">Monitoring</div>
					<div class="step-description">Real-time observability</div>
				</div>
			</div>
			<div class="step">
				<div class="step-indicator">4</div>
				<div class="step-content">
					<div class="step-title">Launch</div>
					<div class="step-description">Public beta release</div>
				</div>
			</div>
		</div>
	</section>

	<!-- CTA Section -->
	<section id="contact" class="cta-section">
		<div class="cta-card">
			<h2
				class="font-display"
				style="font-size: 2rem; font-weight: 800; margin-bottom: 0.75rem; background: linear-gradient(135deg, var(--fg) 0%, var(--accent) 100%); -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;"
			>
				Ready to Transform Your Data Stack?
			</h2>
			<p style="color: var(--fg-muted); font-size: 1.05rem; margin-bottom: 2rem; max-width: 500px;">
				We're building DataWren in the open. Follow our progress and be the first to know when we
				launch.
			</p>
			<div class="input-group" style="max-width: 400px; margin-bottom: 1.5rem;">
				<label class="input-label" for="email">Email Address</label>
				<input type="email" id="email" class="input-field" placeholder="you@example.com" />
			</div>
			<div style="display: flex; gap: 1rem; flex-wrap: wrap;">
				<button class="btn btn-primary btn-lg">
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="none"
						stroke="currentColor"
						stroke-width="2"
						stroke-linecap="round"
						stroke-linejoin="round"
						><path
							d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"
						/><polyline points="22,6 12,13 2,6" /></svg
					>
					Notify Me at Launch
				</button>
				<a
					href="https://github.com"
					target="_blank"
					rel="noopener noreferrer"
					class="btn btn-outline btn-lg"
					style="text-decoration: none;"
				>
					<svg
						xmlns="http://www.w3.org/2000/svg"
						width="18"
						height="18"
						viewBox="0 0 24 24"
						fill="currentColor"
						><path
							d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z"
						/></svg
					>
					Star on GitHub
				</a>
			</div>
		</div>
	</section>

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

	/* Hero */
	.hero-section {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 3rem;
		align-items: center;
		max-width: 1200px;
		margin: 0 auto;
		padding: 4rem 2rem;
	}

	@media (max-width: 900px) {
		.hero-section {
			grid-template-columns: 1fr;
			padding: 3rem 1.5rem;
		}
		.hero-visual {
			display: none;
		}
	}

	.hero-badge {
		margin-bottom: 1.5rem;
	}

	.hero-title {
		font-family: 'Bricolage Grotesque', sans-serif;
		font-size: clamp(2.5rem, 5vw, 3.75rem);
		font-weight: 800;
		line-height: 1.1;
		letter-spacing: -0.02em;
		margin-bottom: 1.25rem;
	}

	.hero-description {
		font-size: 1.125rem;
		color: var(--fg-muted);
		line-height: 1.7;
		margin-bottom: 2rem;
		max-width: 500px;
	}

	.hero-actions {
		display: flex;
		gap: 1rem;
		flex-wrap: wrap;
	}

	.code-preview {
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: 16px;
		overflow: hidden;
		box-shadow: 0 20px 60px rgba(0, 0, 0, 0.08);
	}

	.code-preview-body {
		padding: 1.5rem;
		background: var(--code-bg);
		border-radius: 0 0 16px 16px;
	}

	.code-preview-body :global(pre) {
		margin: 0;
		font-size: 0.8125rem;
		line-height: 1.8;
		overflow-x: auto;
	}

	.code-preview-body :global(code) {
		font-family: 'JetBrains Mono', monospace;
		color: var(--fg);
	}

	/* Features */
	.features-section {
		max-width: 1200px;
		margin: 0 auto;
		padding: 3rem 2rem 4rem;
	}

	.section-heading {
		text-align: center;
		margin-bottom: 3rem;
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.features-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 1.5rem;
	}

	@media (max-width: 900px) {
		.features-grid {
			grid-template-columns: repeat(2, 1fr);
		}
	}

	@media (max-width: 600px) {
		.features-grid {
			grid-template-columns: 1fr;
		}
	}

	/* Stats */
	.stats-section {
		max-width: 1200px;
		margin: 0 auto;
		padding: 3rem 2rem 4rem;
	}

	/* CTA */
	.cta-section {
		max-width: 1200px;
		margin: 0 auto;
		padding: 2rem 2rem 4rem;
	}

	.cta-card {
		text-align: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 4rem 2rem;
		background: var(--bg-card);
		border: 1px solid var(--border);
		border-radius: 24px;
		position: relative;
		overflow: hidden;
	}

	.cta-card::before {
		content: '';
		position: absolute;
		top: 0;
		left: 50%;
		transform: translateX(-50%);
		width: 200px;
		height: 2px;
		background: linear-gradient(90deg, transparent, var(--accent), transparent);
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
