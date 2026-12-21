import { createIconPlaceholder, initIcons } from './icons.js';
import { getSettingsSnapshot, saveSettings } from './settingsStore.js';
import { onSharedSettingsChange } from './settingsSync.js';
import { createSignatureEditor } from './signatureEditor.js';

/**
 * Injects the Email (Gmail) section into two-pane app settings drawers
 * before upgradeSettingsDrawerToTwoPane groups sections.
 */
export function injectEmailSettingsIntoDrawer(drawerEl, oldBody) {
  if (!drawerEl || !oldBody) return;
  if (oldBody.querySelector('[data-email-address]')) return;

  const header = document.createElement('div');
  header.className = 'settings-section-header';
  header.textContent = 'Email (Gmail)';

  function makeTextRow(labelText, inputType, placeholder, dataAttr) {
    const row = document.createElement('div');
    row.className = 'settings-row';
    const label = document.createElement('label');
    label.className = 'settings-label';
    label.textContent = labelText;
    const input = document.createElement('input');
    input.type = inputType;
    input.className = 'settings-text-input';
    input.placeholder = placeholder;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.dataset[dataAttr] = 'true';
    row.append(label, input);
    return { row, input };
  }

  const { row: addressRow, input: addressInput } = makeTextRow(
    'Gmail Address',
    'email',
    'you@gmail.com',
    'emailAddress'
  );
  const { row: nameRow, input: nameInput } = makeTextRow(
    'Sender Name',
    'text',
    'Optional display name',
    'emailSenderName'
  );
  const { row: passRow, input: passInput } = makeTextRow(
    'App Password',
    'password',
    '16-character App Password',
    'emailAppPassword'
  );

  const passWrap = document.createElement('div');
  passWrap.className = 'settings-password-wrap';
  const passToggleBtn = document.createElement('button');
  passToggleBtn.type = 'button';
  passToggleBtn.className = 'settings-password-toggle';
  passToggleBtn.setAttribute('aria-label', 'Show password');
  passToggleBtn.title = 'Show password';
  passToggleBtn.appendChild(createIconPlaceholder('eye', 'lucide-xs'));

  passRow.replaceChild(passWrap, passInput);
  passWrap.append(passInput, passToggleBtn);
  initIcons(passToggleBtn);

  function setPasswordVisible(visible) {
    passInput.type = visible ? 'text' : 'password';
    const label = visible ? 'Hide password' : 'Show password';
    passToggleBtn.setAttribute('aria-label', label);
    passToggleBtn.title = label;
    passToggleBtn.replaceChildren(
      createIconPlaceholder(visible ? 'eye-off' : 'eye', 'lucide-xs')
    );
    initIcons(passToggleBtn);
  }

  passToggleBtn.addEventListener('click', () => {
    setPasswordVisible(passInput.type === 'password');
  });

  const hint = document.createElement('p');
  hint.className = 'settings-hint';
  hint.textContent =
    'Uses Gmail SMTP (smtp.gmail.com). Generate a 16-character App Password in your Google Account → Security → 2-Step Verification → App passwords.';

  const pollRow = document.createElement('div');
  pollRow.className = 'settings-row';
  const pollLabel = document.createElement('label');
  pollLabel.className = 'settings-label';
  pollLabel.textContent = 'Check for emails every';
  const pollSelect = document.createElement('select');
  pollSelect.className = 'settings-select';
  [
    { value: '30', label: '30 seconds' },
    { value: '60', label: '1 minute' },
    { value: '120', label: '2 minutes' },
    { value: '300', label: '5 minutes' },
    { value: '600', label: '10 minutes' },
    { value: '900', label: '15 minutes' },
    { value: '1800', label: '30 minutes' },
    { value: '0', label: 'Never (manual only)' },
  ].forEach(({ value, label }) => {
    const opt = document.createElement('option');
    opt.value = value;
    opt.textContent = label;
    pollSelect.appendChild(opt);
  });
  pollRow.append(pollLabel, pollSelect);

  const sigSubHeader = document.createElement('div');
  sigSubHeader.className = 'settings-section-header sig-sub-header';
  sigSubHeader.textContent = 'Signatures';

  const sigEnableRow = document.createElement('div');
  sigEnableRow.className = 'settings-row';
  const sigEnableLabel = document.createElement('label');
  sigEnableLabel.className = 'settings-label';
  sigEnableLabel.textContent = 'Add signature to email';
  const sigEnableInput = document.createElement('input');
  sigEnableInput.type = 'checkbox';
  sigEnableInput.className = 'settings-switch';
  sigEnableRow.append(sigEnableLabel, sigEnableInput);

  const sigPickerRow = document.createElement('div');
  sigPickerRow.className = 'settings-row';
  const sigPickerLabel = document.createElement('label');
  sigPickerLabel.className = 'settings-label';
  sigPickerLabel.textContent = 'Default Signature';
  const sigPickerSelect = document.createElement('select');
  sigPickerSelect.className = 'settings-select';
  sigPickerRow.append(sigPickerLabel, sigPickerSelect);

  function renderDefaultPicker() {
    const s = getSettingsSnapshot();
    const list = Array.isArray(s.emailSignatures) ? s.emailSignatures : [];
    const currentId = s.emailDefaultSignatureId || '';
    sigPickerSelect.innerHTML = '';
    if (list.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'None saved';
      sigPickerSelect.appendChild(opt);
      sigPickerSelect.disabled = true;
      return;
    }
    sigPickerSelect.disabled = false;
    list.forEach((sig) => {
      const opt = document.createElement('option');
      opt.value = sig.id;
      opt.textContent = sig.name || 'Untitled Signature';
      if (sig.id === currentId) opt.selected = true;
      sigPickerSelect.appendChild(opt);
    });
  }

  const sigEditor = createSignatureEditor({
    getSignatures: () => getSettingsSnapshot().emailSignatures || [],
    getDefaultId: () => getSettingsSnapshot().emailDefaultSignatureId || '',
    onSaveSignatures: async (nextList) => {
      await saveSettings({ emailSignatures: nextList });
      renderDefaultPicker();
    },
    onSelectDefault: async (id) => {
      await saveSettings({ emailDefaultSignatureId: id });
      renderDefaultPicker();
    },
  });

  sigEnableInput.addEventListener('change', () => {
    saveSettings({ emailSignatureEnabled: sigEnableInput.checked });
  });
  sigPickerSelect.addEventListener('change', () => {
    saveSettings({ emailDefaultSignatureId: sigPickerSelect.value });
  });

  oldBody.append(
    header,
    addressRow,
    nameRow,
    passRow,
    pollRow,
    hint,
    sigSubHeader,
    sigEnableRow,
    sigPickerRow,
    sigEditor.el
  );

  function formatPollValue(raw) {
    const num = Number(raw);
    return Number.isFinite(num) && num >= 0 ? String(num) : '60';
  }

  function sync() {
    const s = getSettingsSnapshot();
    addressInput.value = s.emailAddress || '';
    nameInput.value = s.emailSenderName || '';
    passInput.value = s.emailAppPassword || '';
    pollSelect.value = formatPollValue(s.emailPollIntervalSec);
    sigEnableInput.checked = Boolean(s.emailSignatureEnabled);
    renderDefaultPicker();
    sigEditor.sync();
  }

  sync();
  onSharedSettingsChange((patch) => {
    if (!patch || typeof patch !== 'object') return;
    if (typeof patch.emailAddress === 'string') addressInput.value = patch.emailAddress;
    if (typeof patch.emailSenderName === 'string') nameInput.value = patch.emailSenderName;
    if (typeof patch.emailAppPassword === 'string') passInput.value = patch.emailAppPassword;
    if ('emailPollIntervalSec' in patch) {
      pollSelect.value = formatPollValue(patch.emailPollIntervalSec);
    }
    if (typeof patch.emailSignatureEnabled === 'boolean') {
      sigEnableInput.checked = patch.emailSignatureEnabled;
    }
    if ('emailSignatures' in patch || 'emailDefaultSignatureId' in patch) {
      renderDefaultPicker();
      sigEditor.sync();
    }
  });

  const observer = new MutationObserver(() => {
    if (drawerEl.classList.contains('is-open')) {
      sync();
    } else {
      setPasswordVisible(false);
    }
  });
  observer.observe(drawerEl, { attributes: true, attributeFilter: ['class'] });

  addressInput.addEventListener('change', () => {
    saveSettings({ emailAddress: addressInput.value.trim() });
  });
  nameInput.addEventListener('change', () => {
    saveSettings({ emailSenderName: nameInput.value.trim() });
  });
  passInput.addEventListener('change', () => {
    saveSettings({ emailAppPassword: passInput.value.trim() });
  });
  pollSelect.addEventListener('change', () => {
    const sec = Number(pollSelect.value);
    saveSettings({ emailPollIntervalSec: Number.isFinite(sec) && sec >= 0 ? sec : 60 });
  });
}
