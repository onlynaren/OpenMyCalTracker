import { render } from 'preact';
import './index.css';
import { App } from './App';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js').catch(() => {});
}

const root = document.getElementById('app')!;
root.textContent = '';
render(<App />, root);
