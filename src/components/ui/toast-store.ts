import { create } from "zustand";

type ToastVariant = "success" | "error" | "info";

interface ToastState {
	message: string;
	variant: ToastVariant;
	id: number;
}

interface ToastStoreState {
	toast: ToastState | undefined;
	show: (message: string, variant?: ToastVariant) => void;
	dismiss: () => void;
}

export const useToastStore = create<ToastStoreState>()((set) => ({
	toast: undefined,
	show: (message, variant = "info") => set({ toast: { message, variant, id: Date.now() } }),
	dismiss: () => set({ toast: undefined }),
}));

export function showToast(message: string, variant: ToastVariant = "info"): void {
	useToastStore.getState().show(message, variant);
}
