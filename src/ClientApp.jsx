'use client';

import { StrictMode, useEffect, useState } from 'react';
import App from './App.jsx';
import AppLockGate from './components/AppLock.jsx';
import { restorePrefs, startMirroring } from './utils/prefsMirror';
import './index.css';

export default function ClientApp() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    restorePrefs().then((restored) => {
      if (cancelled) return;
      startMirroring(restored);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!ready) {
    return (
      <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', color: '#334155' }}>
        Loading Free GST Billing…
      </div>
    );
  }

  return (
    <StrictMode>
      <AppLockGate>
        <App />
      </AppLockGate>
    </StrictMode>
  );
}
