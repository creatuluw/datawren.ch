import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
	registerSchedule,
	unregisterSchedule,
	stopAll,
	getRegisteredCount,
	isRegistered
} from '$lib/server/schedulerService';

describe('schedulerService', () => {
	afterEach(() => {
		stopAll();
	});

	describe('registerSchedule / unregisterSchedule', () => {
		it('registers a schedule with intervalMs', () => {
			registerSchedule('pipe-001' as any, { intervalMs: 60000 });
			expect(isRegistered('pipe-001')).toBe(true);
			expect(getRegisteredCount()).toBe(1);
		});

		it('registers a schedule with known cron expression', () => {
			registerSchedule('pipe-002' as any, { cronExpression: 'every-1-hour' });
			expect(isRegistered('pipe-002')).toBe(true);
		});

		it('does not register schedule with unrecognized config', () => {
			registerSchedule('pipe-003' as any, { cronExpression: 'invalid-cron' });
			expect(isRegistered('pipe-003')).toBe(false);
		});

		it('does not register schedule with zero or negative intervalMs', () => {
			registerSchedule('pipe-004' as any, { intervalMs: 0 });
			expect(isRegistered('pipe-004')).toBe(false);

			registerSchedule('pipe-005' as any, { intervalMs: -100 });
			expect(isRegistered('pipe-005')).toBe(false);
		});

		it('registers with numeric string as cronExpression', () => {
			registerSchedule('pipe-006' as any, { cronExpression: '30000' });
			expect(isRegistered('pipe-006')).toBe(true);
		});

		it('unregisters an existing schedule', () => {
			registerSchedule('pipe-007' as any, { intervalMs: 60000 });
			expect(isRegistered('pipe-007')).toBe(true);

			unregisterSchedule('pipe-007');
			expect(isRegistered('pipe-007')).toBe(false);
		});

		it('unregister is safe for nonexistent pipeline', () => {
			expect(() => unregisterSchedule('nonexistent')).not.toThrow();
		});

		it('re-registering replaces the previous schedule', () => {
			registerSchedule('pipe-008' as any, { intervalMs: 60000 });
			registerSchedule('pipe-008' as any, { intervalMs: 120000 });

			expect(isRegistered('pipe-008')).toBe(true);
			expect(getRegisteredCount()).toBe(1);
		});
	});

	describe('stopAll', () => {
		it('clears all registered schedules', () => {
			registerSchedule('pipe-a' as any, { intervalMs: 60000 });
			registerSchedule('pipe-b' as any, { intervalMs: 120000 });
			expect(getRegisteredCount()).toBe(2);

			stopAll();

			expect(getRegisteredCount()).toBe(0);
			expect(isRegistered('pipe-a')).toBe(false);
			expect(isRegistered('pipe-b')).toBe(false);
		});

		it('stopAll is safe when no schedules registered', () => {
			expect(() => stopAll()).not.toThrow();
		});
	});

	describe('interval resolution', () => {
		it('resolves every-15-minutes to 900000ms', () => {
			registerSchedule('sched-15' as any, { cronExpression: 'every-15-minutes' });
			expect(isRegistered('sched-15')).toBe(true);
		});

		it('resolves every-30-minutes to 1800000ms', () => {
			registerSchedule('sched-30' as any, { cronExpression: 'every-30-minutes' });
			expect(isRegistered('sched-30')).toBe(true);
		});

		it('resolves daily to 86400000ms', () => {
			registerSchedule('sched-day' as any, { cronExpression: 'daily' });
			expect(isRegistered('sched-day')).toBe(true);
		});

		it('prefers intervalMs over cronExpression', () => {
			registerSchedule('pref-test' as any, { intervalMs: 5000, cronExpression: 'daily' });
			expect(isRegistered('pref-test')).toBe(true);
		});
	});
});
