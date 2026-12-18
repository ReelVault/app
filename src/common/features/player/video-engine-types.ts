export interface EngineVideoRef {
	seek(positionSeconds: number): void;
	setVolume(volume: number): void;
}

export interface VideoEngineProps {
	uri: string | undefined;
	headers: Record<string, string>;
	paused: boolean;
	videoRef: { current: EngineVideoRef | null };
	onLoad: (durationSeconds: number) => void;
	onProgress: (positionSeconds: number, durationSeconds: number) => void;
	onEnd: () => void;
	onError: (message: string) => void;
	onBufferingChange?: (buffering: boolean) => void;
}
