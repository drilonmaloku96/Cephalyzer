import { mount } from 'svelte';
import './app.css';
import App from './App.svelte';
import { i18n } from '$lib/i18n';
import { isGerman } from '$lib/i18n/clinical';

// The browser's own question has English buttons
const ask = window.confirm.bind(window);
window.confirm = (message = '') => (isGerman() ? window.desktop.confirm(message, 'OK', i18n.t.actions.cancel) : ask(message));

export default mount(App, { target: document.getElementById('app')! });
