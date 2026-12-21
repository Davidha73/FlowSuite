import { getSettingsSnapshot, saveSettings } from './settingsStore.js';
import { onSharedSettingsChange } from './settingsSync.js';

/**
 * Injects the Weather section into two-pane app settings drawers
 * before upgradeSettingsDrawerToTwoPane groups sections.
 */
export function injectWeatherSettingsIntoDrawer(drawerEl, oldBody) {
  if (!drawerEl || !oldBody) return;
  if (oldBody.querySelector('[data-weather-location]')) return;

  const header = document.createElement('div');
  header.className = 'settings-section-header';
  header.textContent = 'Weather';

  const locRow = document.createElement('div');
  locRow.className = 'settings-row';
  const locLabel = document.createElement('label');
  locLabel.className = 'settings-label';
  locLabel.textContent = 'Location (City)';
  const locInput = document.createElement('input');
  locInput.type = 'text';
  locInput.className = 'settings-text-input';
  locInput.placeholder = 'e.g. London, New York';
  locInput.autocomplete = 'off';
  locInput.dataset.weatherLocation = 'true';
  locRow.append(locLabel, locInput);

  const unitRow = document.createElement('div');
  unitRow.className = 'settings-row';
  const unitLabel = document.createElement('label');
  unitLabel.className = 'settings-label';
  unitLabel.textContent = 'Temperature Unit';
  const unitSelect = document.createElement('select');
  unitSelect.className = 'settings-select';
  unitSelect.dataset.weatherUnit = 'true';
  const optC = document.createElement('option');
  optC.value = 'celsius';
  optC.textContent = 'Celsius (°C)';
  const optF = document.createElement('option');
  optF.value = 'fahrenheit';
  optF.textContent = 'Fahrenheit (°F)';
  unitSelect.append(optC, optF);
  unitRow.append(unitLabel, unitSelect);

  const hint = document.createElement('p');
  hint.className = 'settings-hint';
  hint.textContent = 'Powered by Open-Meteo. Displayed in the center of the dashboard title bar.';

  oldBody.append(header, locRow, unitRow, hint);

  function sync() {
    const s = getSettingsSnapshot();
    locInput.value = s.weatherLocation || '';
    unitSelect.value = s.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
  }

  sync();
  onSharedSettingsChange((patch) => {
    if (!patch || typeof patch !== 'object') return;
    if (typeof patch.weatherLocation === 'string') locInput.value = patch.weatherLocation;
    if (typeof patch.weatherUnit === 'string') unitSelect.value = patch.weatherUnit;
  });

  const observer = new MutationObserver(() => {
    if (drawerEl.classList.contains('is-open')) sync();
  });
  observer.observe(drawerEl, { attributes: true, attributeFilter: ['class'] });

  locInput.addEventListener('change', () => {
    saveSettings({ weatherLocation: locInput.value.trim() });
  });
  unitSelect.addEventListener('change', () => {
    saveSettings({ weatherUnit: unitSelect.value });
  });
}
