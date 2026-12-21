import sunSvg from '../assets/weather/sun-2-svgrepo-com.svg';
import moonSvg from '../assets/weather/moon-stars-svgrepo-com.svg';
import cloudSunSvg from '../assets/weather/cloud-sun-2-svgrepo-com.svg';
import cloudMoonSvg from '../assets/weather/cloudy-moon-svgrepo-com.svg';
import cloudsSvg from '../assets/weather/clouds-svgrepo-com.svg';
import rainSvg from '../assets/weather/cloud-rain-svgrepo-com.svg';
import snowSvg from '../assets/weather/cloud-snowfall-svgrepo-com.svg';
import snowflakeSvg from '../assets/weather/snowflake-svgrepo-com.svg';
import boltSvg from '../assets/weather/cloud-bolt-minimalistic-svgrepo-com.svg';
import stormSvg from '../assets/weather/cloud-storm-svgrepo-com.svg';

import { createIconPlaceholder } from '../shared/icons.js';
import { getSettingsSnapshot } from '../shared/settingsStore.js';
import { onSharedSettingsChange } from '../shared/settingsSync.js';

function mapWmoCondition(code, isDay = true) {
  if (code === 0) return { label: 'Clear', icon: isDay ? sunSvg : moonSvg };
  if (code === 1 || code === 2) {
    return { label: 'Partly Cloudy', icon: isDay ? cloudSunSvg : cloudMoonSvg };
  }
  if (code === 3) return { label: 'Overcast', icon: cloudsSvg };
  if (code === 45 || code === 48) return { label: 'Fog', icon: cloudsSvg };
  if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) {
    return { label: code >= 61 ? 'Rain' : 'Drizzle', icon: rainSvg };
  }
  if ([56, 57, 66, 67, 77].includes(code)) {
    return { label: 'Freezing', icon: snowflakeSvg };
  }
  if ([71, 73, 75, 85, 86].includes(code)) {
    return { label: 'Snow', icon: snowSvg };
  }
  if (code === 95) return { label: 'Thunderstorm', icon: boltSvg };
  if (code === 96 || code === 99) return { label: 'Storm & Hail', icon: stormSvg };
  return { label: 'Cloudy', icon: cloudsSvg };
}

function formatDayName(isoDate, idx) {
  if (idx === 0) return 'Today';
  if (idx === 1) return 'Tomorrow';
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString([], { weekday: 'short' });
}

export function createWeatherWidget() {
  const widgetEl = document.getElementById('dash-weather-widget');
  const popoverEl = document.getElementById('dash-weather-popover');
  if (!widgetEl) return null;

  let cachedGeo = null;
  let lastQuery = '';
  let lastForecast = null;
  let inFlight = false;

  function closePopover() {
    if (!popoverEl) return;
    popoverEl.hidden = true;
    widgetEl.setAttribute('aria-expanded', 'false');
    widgetEl.classList.remove('is-expanded');
  }

  function openPopover() {
    if (!popoverEl || !lastForecast) return;
    renderPopover(lastForecast);
    popoverEl.hidden = false;
    widgetEl.setAttribute('aria-expanded', 'true');
    widgetEl.classList.add('is-expanded');
  }

  function renderPlaceholder(text) {
    lastForecast = null;
    closePopover();
    widgetEl.innerHTML = '';
    const icon = document.createElement('img');
    icon.className = 'dash-weather-icon';
    icon.src = cloudSunSvg;
    icon.alt = '';
    icon.setAttribute('aria-hidden', 'true');
    const span = document.createElement('span');
    span.className = 'dash-weather-empty';
    span.textContent = text;
    widgetEl.append(icon, span);
  }

  function renderWeather(data) {
    widgetEl.innerHTML = '';
    const icon = document.createElement('img');
    icon.className = 'dash-weather-icon';
    icon.src = data.iconSrc;
    icon.alt = data.label;

    const tempEl = document.createElement('span');
    tempEl.className = 'dash-weather-temp';
    tempEl.textContent = `${Math.round(data.temp)}${data.unitSymbol}`;

    const condEl = document.createElement('span');
    condEl.className = 'dash-weather-cond';
    condEl.textContent = data.label;

    const sepEl = document.createElement('span');
    sepEl.className = 'dash-weather-sep';
    sepEl.textContent = '•';

    const locEl = document.createElement('span');
    locEl.className = 'dash-weather-loc';
    locEl.textContent = data.locationName;

    const chevron = createIconPlaceholder('chevron-down', 'lucide-xs dash-weather-chevron');

    widgetEl.append(icon, tempEl, condEl, sepEl, locEl, chevron);
    widgetEl.title = `${data.locationName}: ${Math.round(data.temp)}${data.unitSymbol}, ${data.label} (click for 7-day forecast)`;
  }

  function renderPopover(data) {
    if (!popoverEl) return;
    popoverEl.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'dash-wx-pop-header';

    const headLeft = document.createElement('div');
    headLeft.className = 'dash-wx-pop-title-wrap';
    const cityEl = document.createElement('div');
    cityEl.className = 'dash-wx-pop-city';
    cityEl.textContent = data.locationLabel;
    const subEl = document.createElement('div');
    subEl.className = 'dash-wx-pop-sub';
    subEl.textContent = `${data.label} • Feels like ${Math.round(data.feelsLike)}${data.unitSymbol}`;
    headLeft.append(cityEl, subEl);

    const headActions = document.createElement('div');
    headActions.className = 'dash-wx-pop-actions';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'dash-wx-pop-icon-btn';
    refreshBtn.title = 'Refresh weather';
    refreshBtn.setAttribute('aria-label', 'Refresh weather');
    refreshBtn.appendChild(createIconPlaceholder('refresh-cw', 'lucide-xs'));
    refreshBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      refresh();
    });

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'dash-wx-pop-icon-btn';
    settingsBtn.title = 'Weather Settings';
    settingsBtn.setAttribute('aria-label', 'Weather Settings');
    settingsBtn.appendChild(createIconPlaceholder('settings', 'lucide-xs'));
    settingsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closePopover();
      openWeatherSettings();
    });

    headActions.append(refreshBtn, settingsBtn);
    header.append(headLeft, headActions);

    const currentBar = document.createElement('div');
    currentBar.className = 'dash-wx-pop-current';
    const curIcon = document.createElement('img');
    curIcon.className = 'dash-wx-pop-hero-icon dash-weather-icon';
    curIcon.src = data.iconSrc;
    curIcon.alt = data.label;
    const curTemp = document.createElement('span');
    curTemp.className = 'dash-wx-pop-hero-temp';
    curTemp.textContent = `${Math.round(data.temp)}${data.unitSymbol}`;
    const curMeta = document.createElement('div');
    curMeta.className = 'dash-wx-pop-meta';
    const humEl = document.createElement('span');
    humEl.textContent = `Humidity: ${Math.round(data.humidity)}%`;
    const windEl = document.createElement('span');
    windEl.textContent = `Wind: ${Math.round(data.wind)} km/h`;
    curMeta.append(humEl, windEl);
    currentBar.append(curIcon, curTemp, curMeta);

    const dailyList = document.createElement('div');
    dailyList.className = 'dash-wx-pop-daily';

    (data.daily || []).forEach((day) => {
      const row = document.createElement('div');
      row.className = 'dash-wx-daily-row';

      const nameEl = document.createElement('span');
      nameEl.className = 'dash-wx-daily-day';
      nameEl.textContent = day.dayName;

      const condWrap = document.createElement('span');
      condWrap.className = 'dash-wx-daily-cond';
      const dIcon = document.createElement('img');
      dIcon.className = 'dash-weather-icon dash-wx-daily-icon';
      dIcon.src = day.iconSrc;
      dIcon.alt = day.label;
      const precipEl = document.createElement('span');
      precipEl.className = 'dash-wx-daily-precip';
      precipEl.textContent = day.precip > 0 ? `${day.precip}%` : '';
      condWrap.append(dIcon, precipEl);

      const tempsEl = document.createElement('span');
      tempsEl.className = 'dash-wx-daily-temps';
      tempsEl.innerHTML = `<strong>${Math.round(day.max)}${data.unitSymbol}</strong> <span class="dash-wx-daily-min">${Math.round(day.min)}${data.unitSymbol}</span>`;

      row.append(nameEl, condWrap, tempsEl);
      dailyList.appendChild(row);
    });

    popoverEl.append(header, currentBar, dailyList);
  }

  function openWeatherSettings() {
    document.getElementById('btn-settings')?.click();
    requestAnimationFrame(() => {
      const weatherNav = Array.from(
        document.querySelectorAll('#settings-drawer .flow-tp-nav-item')
      ).find((btn) => /weather/i.test(btn.textContent || ''));
      weatherNav?.click();
    });
  }

  async function refresh() {
    if (inFlight) return;
    const s = getSettingsSnapshot();
    const location = String(s.weatherLocation || '').trim();
    const unit = s.weatherUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius';
    const unitSymbol = unit === 'fahrenheit' ? '°F' : '°C';

    if (!location) {
      cachedGeo = null;
      lastQuery = '';
      renderPlaceholder('Set weather location');
      widgetEl.title = 'Click to set your weather location in Settings';
      return;
    }

    inFlight = true;
    try {
      if (!cachedGeo || lastQuery.toLowerCase() !== location.toLowerCase()) {
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(location)}&count=1&language=en&format=json`;
        const geoRes = await fetch(geoUrl);
        if (!geoRes.ok) throw new Error('Geocoding failed');
        const geoJson = await geoRes.json();
        const hit = geoJson?.results?.[0];
        if (!hit) {
          renderPlaceholder(`Location not found: ${location}`);
          return;
        }
        cachedGeo = {
          lat: hit.latitude,
          lon: hit.longitude,
          name: hit.name || location,
          label: [hit.name, hit.country_code].filter(Boolean).join(', ') || location,
        };
        lastQuery = location;
      }

      const wxUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${cachedGeo.lat}&longitude=${cachedGeo.lon}` +
        `&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day` +
        `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
        `&timezone=auto&temperature_unit=${unit}`;
      const wxRes = await fetch(wxUrl);
      if (!wxRes.ok) throw new Error('Weather fetch failed');
      const wxJson = await wxRes.json();
      const cur = wxJson?.current;
      if (!cur || typeof cur.temperature_2m !== 'number') {
        throw new Error('No current weather data');
      }

      const { label, icon } = mapWmoCondition(cur.weather_code, cur.is_day !== 0);
      const dailyTimes = wxJson?.daily?.time || [];
      const dailyCodes = wxJson?.daily?.weather_code || [];
      const dailyMax = wxJson?.daily?.temperature_2m_max || [];
      const dailyMin = wxJson?.daily?.temperature_2m_min || [];
      const dailyPrecip = wxJson?.daily?.precipitation_probability_max || [];

      const daily = dailyTimes.slice(0, 7).map((iso, idx) => {
        const mapped = mapWmoCondition(dailyCodes[idx], true);
        return {
          dayName: formatDayName(iso, idx),
          label: mapped.label,
          iconSrc: mapped.icon,
          max: dailyMax[idx] ?? cur.temperature_2m,
          min: dailyMin[idx] ?? cur.temperature_2m,
          precip: Number(dailyPrecip[idx]) || 0,
        };
      });

      lastForecast = {
        temp: cur.temperature_2m,
        feelsLike: cur.apparent_temperature ?? cur.temperature_2m,
        humidity: cur.relative_humidity_2m ?? 0,
        wind: cur.wind_speed_10m ?? 0,
        unitSymbol,
        label,
        iconSrc: icon,
        locationName: cachedGeo.name,
        locationLabel: cachedGeo.label,
        daily,
      };

      renderWeather(lastForecast);
      if (popoverEl && !popoverEl.hidden) {
        renderPopover(lastForecast);
      }
    } catch {
      renderPlaceholder('Weather unavailable');
    } finally {
      inFlight = false;
    }
  }

  widgetEl.addEventListener('click', (e) => {
    e.stopPropagation();
    const s = getSettingsSnapshot();
    if (!String(s.weatherLocation || '').trim()) {
      openWeatherSettings();
      return;
    }
    if (!lastForecast) {
      refresh();
      return;
    }
    if (popoverEl && popoverEl.hidden) {
      openPopover();
    } else {
      closePopover();
    }
  });

  const onDocClick = (e) => {
    if (
      popoverEl &&
      !popoverEl.hidden &&
      !popoverEl.contains(e.target) &&
      !widgetEl.contains(e.target)
    ) {
      closePopover();
    }
  };
  const onDocKeydown = (e) => {
    if (e.key === 'Escape' && popoverEl && !popoverEl.hidden) {
      closePopover();
    }
  };
  document.addEventListener('click', onDocClick);
  document.addEventListener('keydown', onDocKeydown);

  onSharedSettingsChange((patch) => {
    if (patch && ('weatherLocation' in patch || 'weatherUnit' in patch)) {
      refresh();
    }
  });

  refresh();
  const timer = window.setInterval(refresh, 30 * 60 * 1000);
  return {
    refresh,
    destroy: () => {
      window.clearInterval(timer);
      document.removeEventListener('click', onDocClick);
      document.removeEventListener('keydown', onDocKeydown);
    },
  };
}
