import { open } from '@tauri-apps/plugin-dialog';
import { getSettingsSnapshot, saveSettings } from './settingsStore.js';
import { onSharedSettingsChange } from './settingsSync.js';

const APP_SAVE_FIELDS = {
  dashboard: [
    { key: 'wordSaveDir', label: 'WordFlow Default Folder', placeholder: 'System default (Ask on save)' },
    { key: 'boardSaveDir', label: 'BoardFlow Default Folder', placeholder: 'System default (Ask on save)' },
    { key: 'notesDir', label: 'NoteFlow Storage Folder', placeholder: 'Default AppData folder' },
    { key: 'tasksDir', label: 'TaskFlow Storage Folder', placeholder: 'Default AppData folder' },
  ],
  wordflow: [
    { key: 'wordSaveDir', label: 'Default Save Folder', placeholder: 'System default (Ask on save)' },
  ],
  boardflow: [
    { key: 'boardSaveDir', label: 'Default Save Folder', placeholder: 'System default (Ask on save)' },
  ],
};

function getDrawerTarget(drawerEl) {
  if (drawerEl.id === 'settings-drawer') return 'dashboard';
  if (drawerEl.id === 'wf-settings-drawer') return 'wordflow';
  if (drawerEl.id === 'bf-settings-drawer') return 'boardflow';
  return null;
}

/**
 * Injects default save location pickers into Dashboard, WordFlow, and BoardFlow
 * two-pane settings drawers before upgradeSettingsDrawerToTwoPane groups sections.
 */
export function injectSaveLocationSettingsIntoDrawer(drawerEl, oldBody) {
  if (!drawerEl || !oldBody) return;
  if (oldBody.querySelector('[data-save-location-key]')) return;

  const target = getDrawerTarget(drawerEl);
  const fields = target ? APP_SAVE_FIELDS[target] : null;
  if (!fields?.length) return;

  const header = document.createElement('div');
  header.className = 'settings-section-header';
  header.textContent = target === 'dashboard' ? 'Save Locations' : 'Save Location';

  const inputsByKey = new Map();
  const rows = fields.map(({ key, label, placeholder }) => {
    const row = document.createElement('div');
    row.className = 'settings-row';

    const labelEl = document.createElement('label');
    labelEl.className = 'settings-label';
    labelEl.textContent = label;

    const group = document.createElement('div');
    group.className = 'settings-path-group';

    const input = document.createElement('input');
    input.type = 'text';
    input.readOnly = true;
    input.className = 'settings-text-input settings-path-input';
    input.placeholder = placeholder;
    input.dataset.saveLocationKey = key;

    const browseBtn = document.createElement('button');
    browseBtn.type = 'button';
    browseBtn.className = 'settings-action-btn';
    browseBtn.textContent = 'Browse…';
    browseBtn.addEventListener('click', async () => {
      try {
        const current = getSettingsSnapshot()[key] || undefined;
        const selected = await open({
          directory: true,
          multiple: false,
          defaultPath: current,
          title: `Select ${label}`,
        });
        if (typeof selected === 'string' && selected.trim()) {
          const nextPath = selected.trim();
          input.value = nextPath;
          input.title = nextPath;
          await saveSettings({ [key]: nextPath });
        }
      } catch {
        // Ignore dialog cancel / non-Tauri env
      }
    });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'settings-action-btn';
    resetBtn.textContent = 'Reset';
    resetBtn.addEventListener('click', async () => {
      input.value = '';
      input.title = '';
      await saveSettings({ [key]: '' });
    });

    group.append(input, browseBtn, resetBtn);
    row.append(labelEl, group);
    inputsByKey.set(key, input);
    return row;
  });

  const hint = document.createElement('p');
  hint.className = 'settings-hint';
  hint.textContent =
    target === 'dashboard'
      ? 'Set default folders for Save/Open dialogs (WordFlow, BoardFlow) or local workspace storage (NoteFlow, TaskFlow).'
      : 'Used as the starting folder when saving or opening files.';

  oldBody.append(header, ...rows, hint);

  function sync() {
    const snap = getSettingsSnapshot();
    for (const [key, input] of inputsByKey.entries()) {
      const val = snap[key] || '';
      input.value = val;
      input.title = val;
    }
  }

  sync();
  onSharedSettingsChange((patch) => {
    if (!patch || typeof patch !== 'object') return;
    for (const [key, input] of inputsByKey.entries()) {
      if (typeof patch[key] === 'string') {
        input.value = patch[key];
        input.title = patch[key];
      }
    }
  });

  const observer = new MutationObserver(() => {
    if (drawerEl.classList.contains('is-open')) sync();
  });
  observer.observe(drawerEl, { attributes: true, attributeFilter: ['class'] });
}
