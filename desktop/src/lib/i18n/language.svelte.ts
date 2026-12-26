/** The app's language, per computer: English unless German is chosen in Settings. */
import { setGermanReader } from './clinical';

export type Language = 'en' | 'de';
const KEY = 'cephalyzer:language';

let current = $state<Language>(localStorage.getItem(KEY) === 'de' ? 'de' : 'en');

function apply() {
	document.documentElement.lang = current === 'de' ? 'de' : 'en-GB';
	// The menu bar and the native questions belong to the main process
	window.desktop.setLanguage(current);
}

export const language = {
	get current() {
		return current;
	},
	set current(v: Language) {
		current = v;
		localStorage.setItem(KEY, v);
		apply();
	},
};
setGermanReader(() => current === 'de');
apply();
