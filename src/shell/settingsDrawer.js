import { saveSettings } from '../shared/settingsStore.js';
import { createSettingsDrawerController } from '../shared/settingsDrawer.js';

export function createSettingsDrawer({
  getTheme,
  getDefaultFilter,
  getSnowEnabled,
  getBlizzardEnabled,
  onThemeChange,
  onDefaultFilterChange,
  onChristmasChange,
  onTriggerBlizzard,
} = {}) {
  const triggerEl = document.getElementById('btn-settings');
  const closeEl = document.getElementById('btn-close-settings');
  const cancelEl = document.getElementById('btn-cancel-settings');
  const saveEl = document.getElementById('btn-save-settings');
  const drawerEl = document.getElementById('settings-drawer');
  const backdropEl = document.getElementById('settings-backdrop');
  const themeSelectEl = document.getElementById('settings-theme');
  const filterSelectEl = document.getElementById('settings-default-filter');
  const snowToggleEl = document.getElementById('settings-christmas-snow');
  const blizzardToggleEl = document.getElementById('settings-christmas-blizzard');
  const triggerBlizzardBtnEl = document.getElementById('btn-trigger-blizzard');
  const versionEl = document.getElementById('settings-version');

  function syncValues() {
    if (themeSelectEl && getTheme) {
      themeSelectEl.value = getTheme() || 'light';
    }
    if (filterSelectEl && getDefaultFilter) {
      filterSelectEl.value = getDefaultFilter() || 'all';
    }
    if (snowToggleEl && getSnowEnabled) {
      snowToggleEl.checked = getSnowEnabled() !== false;
    }
    if (blizzardToggleEl && getBlizzardEnabled) {
      blizzardToggleEl.checked = getBlizzardEnabled() !== false;
    }
  }

  async function commitSettings() {
    const patch = {};
    if (themeSelectEl) patch.theme = themeSelectEl.value;
    if (filterSelectEl) patch.defaultFilter = filterSelectEl.value;
    if (snowToggleEl) patch.snowEnabled = snowToggleEl.checked;
    if (blizzardToggleEl) patch.blizzardEnabled = blizzardToggleEl.checked;
    await saveSettings(patch);
    if (patch.theme) onThemeChange?.(patch.theme);
    if (patch.defaultFilter) onDefaultFilterChange?.(patch.defaultFilter);
    if (snowToggleEl || blizzardToggleEl) {
      onChristmasChange?.({
        snowEnabled: snowToggleEl ? snowToggleEl.checked : undefined,
        blizzardEnabled: blizzardToggleEl ? blizzardToggleEl.checked : undefined,
      });
    }
  }

  const controller = createSettingsDrawerController({
    triggerEl,
    closeEl,
    cancelEl,
    saveEl,
    drawerEl,
    backdropEl,
    versionEl,
    themeSelectEl,
    onThemeChange,
    onSync: syncValues,
    onCommit: commitSettings,
  });

  triggerBlizzardBtnEl?.addEventListener('click', () => {
    controller.close();
    onTriggerBlizzard?.();
  });

  return { open: controller.open, close: controller.close };
}
