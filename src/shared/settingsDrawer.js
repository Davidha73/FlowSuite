import { getVersion } from '@tauri-apps/api/app';
import { saveSettings } from './settingsStore.js';
import { refreshIcons } from './icons.js';
import { attachChristmasSettingsToOverlay } from './christmasSettings.js';

export function flashInlineStatus(el, text, ms = 2200) {
  if (!el) return;
  el.textContent = text;
  window.setTimeout(() => {
    if (el.textContent === text) el.textContent = '';
  }, ms);
}

/**
 * Shared slide-over settings drawer controller used by Shell, BoardFlow, and WordFlow.
 * Each app supplies only the controls/callbacks it exposes.
 */
export function createSettingsDrawerController({
  triggerEl,
  closeEl,
  cancelEl,
  saveEl,
  drawerEl,
  backdropEl,
  versionEl,
  themeSelectEl,
  onThemeChange,
  clearRecentBtnEl,
  clearRecentStatusEl,
  onClearRecentDocuments,
  resetLayoutBtnEl,
  resetLayoutStatusEl,
  onResetWorkspaceLayout,
  onSync,
  onCommit,
} = {}) {
  if (versionEl) {
    getVersion()
      .then((ver) => {
        if (ver) versionEl.textContent = `v${ver}`;
      })
      .catch(() => {});
  }

  function setOpen(isOpen) {
    if (!drawerEl || !backdropEl) return;
    if (isOpen) onSync?.();
    drawerEl.classList.toggle('is-open', isOpen);
    backdropEl.classList.toggle('is-open', isOpen);
    drawerEl.setAttribute('aria-hidden', String(!isOpen));
    backdropEl.setAttribute('aria-hidden', String(!isOpen));
    triggerEl?.setAttribute('aria-expanded', String(isOpen));
  }

  async function commit() {
    await onCommit?.();
    setOpen(false);
  }

  clearRecentBtnEl?.addEventListener('click', async () => {
    await onClearRecentDocuments?.();
    flashInlineStatus(clearRecentStatusEl, 'Cleared');
  });

  resetLayoutBtnEl?.addEventListener('click', () => {
    onResetWorkspaceLayout?.();
    flashInlineStatus(resetLayoutStatusEl, 'Reset');
  });

  themeSelectEl?.addEventListener('change', () => {
    const theme = themeSelectEl.value;
    onThemeChange?.(theme);
    saveSettings({ theme });
  });

  saveEl?.addEventListener('click', () => commit());
  cancelEl?.addEventListener('click', () => setOpen(false));
  closeEl?.addEventListener('click', () => setOpen(false));
  backdropEl?.addEventListener('click', () => setOpen(false));
  triggerEl?.addEventListener('click', () => {
    setOpen(!drawerEl?.classList.contains('is-open'));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && drawerEl?.classList.contains('is-open')) {
      setOpen(false);
    }
  });

  onSync?.();

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    setOpen,
  };
}

/**
 * Shared tabbed overlay settings controller used by NoteFlow and TaskFlow.
 * Handles section switching, Christmas settings injection, icons, backdrop click, and Escape.
 */
export function createSettingsOverlayController({
  overlayEl,
  closeBtnEl,
  doneBtnEl,
  christmasPrefix,
  sectionIdPrefix,
  onSync,
} = {}) {
  const navItems = Array.from(overlayEl?.querySelectorAll('.settings-nav-item') || []);
  const sections = Array.from(overlayEl?.querySelectorAll('.settings-section') || []);

  if (overlayEl && christmasPrefix) {
    attachChristmasSettingsToOverlay(overlayEl, {
      prefix: christmasPrefix,
      closeOverlay: () => closeBtnEl?.click(),
    });
  }

  function activateSection(sectionName) {
    navItems.forEach((n) => n.classList.toggle('is-active', n.dataset.section === sectionName));
    sections.forEach((sec) =>
      sec.classList.toggle('is-active', sec.id === `${sectionIdPrefix}${sectionName}`)
    );
  }

  async function openDrawer() {
    if (!overlayEl) return;
    await onSync?.();
    overlayEl.classList.remove('hidden');
    refreshIcons(overlayEl);
  }

  function closeDrawer() {
    overlayEl?.classList.add('hidden');
  }

  navItems.forEach((item) => {
    item.addEventListener('click', () => {
      activateSection(item.dataset.section);
    });
  });

  closeBtnEl?.addEventListener('click', closeDrawer);
  doneBtnEl?.addEventListener('click', closeDrawer);
  overlayEl?.addEventListener('click', (e) => {
    if (e.target === overlayEl) closeDrawer();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlayEl && !overlayEl.classList.contains('hidden')) {
      closeDrawer();
    }
  });

  return {
    openDrawer,
    closeDrawer,
    activateSection,
    isOpen: () => Boolean(overlayEl && !overlayEl.classList.contains('hidden')),
  };
}
