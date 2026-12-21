import { invoke } from '@tauri-apps/api/core';

export const EXTERNAL_URL_RE = /https?:\/\/[^\s<>"'`]+/gi;

export function normalizeUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  return /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function isExternalHref(href) {
  const lower = String(href || '').trim().toLowerCase();
  return lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:');
}

export async function openExternalUrl(rawUrl) {
  const url = normalizeUrl(rawUrl);
  if (!url) return;
  try {
    await invoke('open_external_url', { url });
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}

export function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function linkifyPlainText(text) {
  let result = '';
  let lastIndex = 0;
  EXTERNAL_URL_RE.lastIndex = 0;
  let match;

  while ((match = EXTERNAL_URL_RE.exec(text)) !== null) {
    const rawUrl = match[0];
    const cleanUrl = rawUrl.replace(/[),.;!?]+$/, '');
    const trailing = rawUrl.slice(cleanUrl.length);
    result += escapeHtml(text.slice(lastIndex, match.index));
    const safeUrl = escapeHtml(cleanUrl);
    result += `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a>${escapeHtml(trailing)}`;
    lastIndex = match.index + rawUrl.length;
  }

  result += escapeHtml(text.slice(lastIndex));
  return result.replace(/\r?\n/g, '<br>');
}
