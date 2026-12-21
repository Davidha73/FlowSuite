import { getSettingsSnapshot, saveSettings } from './settingsStore.js';

/**
 * Parses a raw email header/recipient string ("Display Name <user@example.com>" or "user@example.com")
 * into { name, email }, or returns null if no valid email is present.
 */
export function parseContactEntry(raw) {
  const str = String(raw || '').trim();
  if (!str) return null;
  const angleMatch = str.match(/^(.*?)<\s*([^<>\s]+@[^<>\s]+)\s*>$/);
  if (angleMatch) {
    const name = angleMatch[1].replace(/^["']|["']$/g, '').trim();
    const email = angleMatch[2].trim();
    return { name, email };
  }
  const emailMatch = str.match(/([^\s,;<>]+@[^\s,;<>]+)/);
  if (!emailMatch) return null;
  return { name: '', email: emailMatch[1].trim() };
}

/**
 * Returns the stored list of saved email contacts ({ name, email }).
 */
export function getContacts() {
  const list = getSettingsSnapshot().emailContacts;
  return Array.isArray(list) ? list : [];
}

/**
 * Merges and persists new contact entries into settingsStore.emailContacts,
 * deduplicating by lowercase email and preserving/upgrading display names.
 */
export async function addContacts(rawEntries = []) {
  const existing = getContacts();
  const byEmail = new Map();
  for (const item of existing) {
    const email = String(item?.email || '').trim();
    if (!email) continue;
    byEmail.set(email.toLowerCase(), { name: String(item?.name || '').trim(), email });
  }

  let changed = false;
  for (const raw of rawEntries) {
    const parsed = typeof raw === 'string' ? parseContactEntry(raw) : raw;
    const email = String(parsed?.email || '').trim();
    if (!email || !email.includes('@')) continue;
    const key = email.toLowerCase();
    const name = String(parsed?.name || '').trim();
    const prev = byEmail.get(key);
    if (!prev) {
      byEmail.set(key, { name, email });
      changed = true;
    } else if (!prev.name && name) {
      byEmail.set(key, { name, email: prev.email });
      changed = true;
    }
  }

  if (!changed) return existing;
  const merged = Array.from(byEmail.values()).sort((a, b) =>
    (a.name || a.email).localeCompare(b.name || b.email, undefined, { sensitivity: 'base' })
  );
  await saveSettings({ emailContacts: merged });
  return merged;
}

/**
 * Searches saved contacts by name or email substring.
 */
export function searchContacts(query = '', limit = 8) {
  const q = String(query || '').trim().toLowerCase();
  const list = getContacts();
  if (!q) return list.slice(0, limit);
  return list
    .filter(
      (c) =>
        c.email.toLowerCase().includes(q) ||
        (c.name && c.name.toLowerCase().includes(q))
    )
    .slice(0, limit);
}
