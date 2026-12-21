const raw = String(import.meta.env?.VITE_NOTES_REMOTE_ENDPOINTS || '');

export const REMOTE_ENDPOINTS = raw
  .split(',')
  .map((url) => url.trim().replace(/\/+$/, ''))
  .filter((url) => url && !url.includes('<'));

export const SSE_ENDPOINTS = REMOTE_ENDPOINTS.map((base) => `${base}/api/events`);
