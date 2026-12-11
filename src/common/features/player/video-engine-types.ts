export interface EngineVideoRef {
	seek(positionSeconds: number): void;
}

export interface VideoEngineProps {
	uri: string | undefined;
	headers: Record<string, string>;
	paused: boolean;
	/** Embedded subtitle stream chosen by the server; applied once the source has loaded. */
	selectedTextTrackIndex?: number | null;
	videoRef: { current: EngineVideoRef | null };
	onLoad: (durationSeconds: number) => void;
	onProgress: (positionSeconds: number, durationSeconds: number) => void;
	onEnd: () => void;
	onError: (message: string) => void;
}
