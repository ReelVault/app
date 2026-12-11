export interface PlanarPoint {
	readonly x: number;
	readonly y: number;
}

export interface FrameRect {
	readonly left: number;
	readonly top: number;
	readonly width: number;
	readonly height: number;
}

export function frameAroundPoints(points: readonly PlanarPoint[]): FrameRect | undefined {
	if (points.length === 0) return undefined;
	let minX = Number.POSITIVE_INFINITY;
	let maxX = Number.NEGATIVE_INFINITY;
	let minY = Number.POSITIVE_INFINITY;
	let maxY = Number.NEGATIVE_INFINITY;
	for (const point of points) {
		minX = Math.min(minX, point.x);
		maxX = Math.max(maxX, point.x);
		minY = Math.min(minY, point.y);
		maxY = Math.max(maxY, point.y);
	}
	return { left: minX, top: minY, width: maxX - minX, height: maxY - minY };
}
