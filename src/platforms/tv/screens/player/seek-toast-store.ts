const SEEK_TOAST_MS = 1200;

interface SeekToastState {
	label: string;
	time: string;
}

export interface SeekToastStore {
	subscribe: (listener: () => void) => () => void;
	getSnapshot: () => SeekToastState | null;
	show: (toast: SeekToastState) => void;
	dispose: () => void;
}

export function createSeekToastStore(ttlMs: number = SEEK_TOAST_MS): SeekToastStore {
	let current: SeekToastState | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;
	const listeners = new Set<() => void>();
	const emit = (): void => {
		for (const listener of listeners) listener();
	};
	const clearTimer = (): void => {
		if (timer !== null) clearTimeout(timer);
		timer = null;
	};
	return {
		subscribe: (listener) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		getSnapshot: () => current,
		show: (toast) => {
			current = toast;
			emit();
			clearTimer();
			timer = setTimeout(() => {
				current = null;
				timer = null;
				emit();
			}, ttlMs);
		},
		dispose: () => {
			clearTimer();
			listeners.clear();
		},
	};
}
