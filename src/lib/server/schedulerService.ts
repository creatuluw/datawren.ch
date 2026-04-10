/**
 * Scheduler Service - Server-side pipeline scheduling
 * Phase: Pipeline Engine (pipeline-002)
 *
 * Manages scheduled pipeline execution using Node.js setInterval.
 * Loads scheduled pipelines from _dw_pipelines and registers timers.
 */

import { all, get } from './duckdb';
import { executePipeline } from './pipelineService';
import type { PipelineId, ExecutionTrigger } from '$lib/types/ingest';

interface ScheduledPipeline {
	pipelineId: PipelineId;
	scheduleConfig: { intervalMs?: number; cronExpression?: string };
	intervalId: ReturnType<typeof setInterval> | null;
}

const scheduledPipelines = new Map<string, ScheduledPipeline>();

const SCHEDULE_INTERVAL_MAP: Record<string, number> = {
	'every-1-hour': 3600000,
	'every-6-hours': 21600000,
	'every-12-hours': 43200000,
	'every-15-minutes': 900000,
	'every-30-minutes': 1800000,
	'daily': 86400000
};

function resolveIntervalMs(config: { intervalMs?: number; cronExpression?: string }): number | null {
	if (config.intervalMs && config.intervalMs > 0) {
		return config.intervalMs;
	}

	if (config.cronExpression && SCHEDULE_INTERVAL_MAP[config.cronExpression]) {
		return SCHEDULE_INTERVAL_MAP[config.cronExpression];
	}

	if (config.cronExpression) {
		const parsed = parseInt(config.cronExpression, 10);
		if (!isNaN(parsed) && parsed > 0) {
			return parsed;
		}
	}

	return null;
}

export function registerSchedule(
	pipelineId: PipelineId | string,
	scheduleConfig: { intervalMs?: number; cronExpression?: string }
): void {
	unregisterSchedule(pipelineId);

	const intervalMs = resolveIntervalMs(scheduleConfig);
	if (!intervalMs) {
		console.warn(`[scheduler] Could not resolve interval for pipeline ${pipelineId}: ${JSON.stringify(scheduleConfig)}`);
		return;
	}

	const id = String(pipelineId);
	const entry: ScheduledPipeline = {
		pipelineId: pipelineId as PipelineId,
		scheduleConfig,
		intervalId: null
	};

	entry.intervalId = setInterval(async () => {
		try {
			await executePipeline(pipelineId, 'scheduled' as ExecutionTrigger);
			console.log(`[scheduler] Executed scheduled pipeline ${pipelineId}`);
		} catch (error) {
			console.error(`[scheduler] Error executing pipeline ${pipelineId}:`, error);
		}
	}, intervalMs);

	scheduledPipelines.set(id, entry);
	console.log(`[scheduler] Registered schedule for pipeline ${pipelineId} (every ${intervalMs}ms)`);
}

export function unregisterSchedule(pipelineId: PipelineId | string): void {
	const id = String(pipelineId);
	const entry = scheduledPipelines.get(id);

	if (entry?.intervalId) {
		clearInterval(entry.intervalId);
		scheduledPipelines.delete(id);
		console.log(`[scheduler] Unregistered schedule for pipeline ${pipelineId}`);
	}
}

export async function startAll(): Promise<void> {
	console.log('[scheduler] Starting all scheduled pipelines...');

	interface PipelineRow {
		id: string;
		schedule_config: string | null;
		loading_mode: string;
	}

	const rows = await all<PipelineRow>(
		`SELECT id, schedule_config, loading_mode
		 FROM _dw_pipelines
		 WHERE loading_mode = 'scheduled'
		 ORDER BY created_at`
	);

	for (const row of rows) {
		if (!row.schedule_config) continue;

		try {
			const config = JSON.parse(row.schedule_config);
			registerSchedule(row.id, config);
		} catch (error) {
			console.error(`[scheduler] Failed to register pipeline ${row.id}:`, error);
		}
	}

	console.log(`[scheduler] Started ${scheduledPipelines.size} scheduled pipelines`);
}

export function stopAll(): void {
	console.log(`[scheduler] Stopping ${scheduledPipelines.size} scheduled pipelines...`);

	for (const [id, entry] of scheduledPipelines) {
		if (entry.intervalId) {
			clearInterval(entry.intervalId);
		}
	}

	scheduledPipelines.clear();
	console.log('[scheduler] All schedules stopped');
}

export function getRegisteredCount(): number {
	return scheduledPipelines.size;
}

export function isRegistered(pipelineId: string): boolean {
	return scheduledPipelines.has(pipelineId);
}
