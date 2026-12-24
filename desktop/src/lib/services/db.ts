/** Settings of the standalone app live in localStorage (DentVault keeps them in its vault database). */
const PREFIX = 'cephalyzer:';

export async function getSetting(key: string): Promise<string | null> {
	return localStorage.getItem(PREFIX + key);
}

export async function setSetting(key: string, value: string): Promise<void> {
	localStorage.setItem(PREFIX + key, value);
}
