import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import App from './App';
import './index.css';

// HashRouter so the build works from GitHub Pages or any static folder without rewrites
ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
      <Toaster position="bottom-right" toastOptions={{ style: { fontSize: 14 } }} />
    </HashRouter>
  </React.StrictMode>
);
