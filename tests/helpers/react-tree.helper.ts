import { isValidElement, type ReactElement, type ReactNode } from "react";

/** A host element or an opaque component, with the props it rendered and its rendered children. */
export interface RenderedElement {
	type: unknown;
	props: Record<string, unknown>;
	children: RenderedNode[];
}

export type RenderedNode = RenderedElement | string;

export interface RenderOptions {
	/** Components recorded as leaves instead of invoked: they own hooks or native views a test cannot render. */
	opaque?: ReadonlySet<unknown>;
}

const FRAGMENT = Symbol.for("react.fragment");

/**
 * Renders a React element tree without a renderer: function components are invoked directly and host
 * elements are recorded, so no hooks dispatcher is needed. Only hook-free components can be invoked,
 * hence hook-owning dependencies are mocked to plain functions or listed in `opaque`.
 */
export function renderTree(node: ReactNode, options: RenderOptions = {}): RenderedNode[] {
	return renderNodes(node, options.opaque ?? new Set<unknown>());
}

function renderNodes(node: ReactNode, opaque: ReadonlySet<unknown>): RenderedNode[] {
	if (node === null || node === undefined || typeof node === "boolean") return [];
	if (typeof node === "string" || typeof node === "number") return [String(node)];
	if (Array.isArray(node)) return node.flatMap((child: ReactNode) => renderNodes(child, opaque));
	if (!isValidElement(node)) return [];
	const element = node as ReactElement<Record<string, unknown>>;
	const { props } = element;
	const type: unknown = element.type;
	if (type === FRAGMENT) return renderNodes(props.children as ReactNode, opaque);
	if (typeof type === "function" && !opaque.has(type)) {
		return renderNodes((type as (input: Record<string, unknown>) => ReactNode)(props), opaque);
	}
	const children = typeof props.children === "function" ? [] : renderNodes(props.children as ReactNode, opaque);
	return [{ type, props, children }];
}

/** Every element in the tree, depth first, matching `predicate`. */
export function findAll(nodes: RenderedNode[], predicate: (element: RenderedElement) => boolean): RenderedElement[] {
	const matches: RenderedElement[] = [];
	for (const node of nodes) {
		if (typeof node === "string") continue;
		if (predicate(node)) matches.push(node);
		matches.push(...findAll(node.children, predicate));
	}
	return matches;
}

/** The first element of `type`, a host tag or a component identity. */
export function findByType(nodes: RenderedNode[], type: unknown): RenderedElement | undefined {
	return findAll(nodes, (element) => element.type === type)[0];
}

/** The first element of `type`, throwing instead of returning undefined so callers can use it directly. */
export function requireByType(nodes: RenderedNode[], type: unknown): RenderedElement {
	const element = findByType(nodes, type);
	if (element === undefined) throw new Error(`expected a rendered element of type ${String(type)}`);
	return element;
}

/** All text the tree renders, in order. */
export function textContent(nodes: RenderedNode[]): string {
	return nodes.map((node) => (typeof node === "string" ? node : textContent(node.children))).join("");
}
