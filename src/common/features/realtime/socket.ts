export interface RnWebSocket {
	readonly readyState: number;
	readonly OPEN: number;
	close(code?: number, reason?: string): void;
	send(data: string): void;
	addEventListener(type: "open", listener: () => void): void;
	addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
	addEventListener(type: "close", listener: (event: { code: number }) => void): void;
	addEventListener(type: "error", listener: (event: { message?: string }) => void): void;
	removeEventListener(type: "open", listener: () => void): void;
	removeEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
	removeEventListener(type: "close", listener: (event: { code: number }) => void): void;
	removeEventListener(type: "error", listener: (event: { message?: string }) => void): void;
}

interface RnWebSocketConstructor {
	new (url: string | URL, protocols?: string | string[]): RnWebSocket;
	new (url: string | URL, protocols: string | string[] | undefined, options: { headers: Record<string, string> }): RnWebSocket;
	readonly CONNECTING: number;
	readonly OPEN: number;
	readonly CLOSING: number;
	readonly CLOSED: number;
}

export function createHeaderWebSocket(url: string, headers: Record<string, string>): RnWebSocket {
	const websocketCtor: RnWebSocketConstructor = WebSocket;
	return new websocketCtor(url, undefined, { headers });
}
