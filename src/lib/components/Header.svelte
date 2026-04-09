<script lang="ts">
	import Sun from '@lucide/svelte/icons/sun';
	import Moon from '@lucide/svelte/icons/moon';

	let darkMode = $state(false);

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
			{#if !darkMode}
				<Sun size={18} />
			{:else}
				<Moon size={18} />
			{/if}
		</button>
		<a href="#contact" class="btn btn-primary btn-sm" style="text-decoration: none;"
			>Get Started</a
		>
	</div>
</nav>
