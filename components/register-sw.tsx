'use client';
import { useEffect } from 'react';

/** Registers the tiny service worker that lets phones install the site like an app. */
export function RegisterServiceWorker() {
  useEffect(() => {
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
  }, []);
  return null;
}
