// Stand-in for phone-only native modules in the TV bundle. Shared files still import them, but every call
// site is gated by `isTvBuild`, so nothing here runs; it only has to survive module-level reads such as
// `AndroidImportance.HIGH`.
/** @type {ProxyHandler<() => void>} */
const handler = {
	get: (_target, key, receiver) => {
		/** @type {unknown} */
		const self = receiver;
		return key === "__esModule" ? false : self;
	},
	apply: () => null,
	construct: () => ({}),
};

function inert() {
	// Intentionally empty: the Proxy target only has to be callable.
}

module.exports = new Proxy(inert, handler);
