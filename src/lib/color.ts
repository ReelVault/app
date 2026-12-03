const HEX_COLOR = /^#([0-9a-fA-F]{6})$/;

export function withAlpha(hex: string, alpha: number): string {
	const match = HEX_COLOR.exec(hex);
	if (match === null) return hex;
	const value = Number.parseInt(match[1], 16);
	const red = (value >> 16) & 255;
	const green = (value >> 8) & 255;
	const blue = value & 255;
	return `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}
