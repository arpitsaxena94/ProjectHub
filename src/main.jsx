import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './ui.jsx';
import './style.css';

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(error => {
      console.warn('ProjectHub offline shell could not be registered:', error);
    });
  });
}

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>);
