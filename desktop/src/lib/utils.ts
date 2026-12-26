import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { isGerman } from '$lib/i18n/clinical';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

const p2 = (n: number) => String(n).padStart(2, '0');

/** DD/MM/YYYY, in German DD.MM.YYYY; '—' for empty input. */
export function formatDate(value: string | Date | null | undefined): string {
	if (!value) return '—';
	const d = typeof value === 'string' ? new Date(value.length === 10 ? value + 'T12:00:00' : value) : value;
	if (isNaN(d.getTime())) return String(value);
	return [p2(d.getDate()), p2(d.getMonth() + 1), d.getFullYear()].join(isGerman() ? '.' : '/');
}

/** YYYY-MM-DD by the local clock. */
export function toLocalISODate(d: Date = new Date()): string {
	return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

// Types used by the shadcn-svelte components
export type WithElementRef<T, U extends HTMLElement = HTMLElement> = T & { ref?: U | null };
export type WithoutChildren<T> = Omit<T, 'children'>;
export type WithoutChild<T> = Omit<T, 'child'>;
export type WithoutChildrenOrChild<T> = Omit<T, 'children' | 'child'>;
