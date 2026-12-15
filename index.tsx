import { AccountGate } from './account-gate';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './studio-theme';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AccountGate preserveWorkspace><App /></AccountGate>
  </React.StrictMode>
);
