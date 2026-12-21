import { invoke } from '@tauri-apps/api/core';
import { renderColorPickerContent } from './colorPicker.js';
import { createIconPlaceholder, initIcons } from './icons.js';
import { createPreviewSelectMenu } from './livePreview.js';

const FALLBACK_FONTS = [
  'Arial',
  'Georgia',
  'Helvetica',
  'Inter',
  'Segoe UI',
  'Times New Roman',
  'Verdana',
  'Courier New',
];

const SIZE_OPTIONS = ['8pt', '9pt', '10pt', '11pt', '12pt', '14pt', '16pt', '18pt', '20pt', '24pt'];

const FONT_SIZE_HTML_MAP = {
  '8pt': '1',
  '9pt': '2',
  '10pt': '2',
  '11pt': '3',
  '12pt': '3',
  '14pt': '4',
  '16pt': '5',
  '18pt': '5',
  '20pt': '6',
  '24pt': '6',
};

/**
 * Shared rich-text signature editor using FlowSuite's standard shared formatting
 * modules (livePreview.js select menus, colorPicker.js swatches, and .fmt-btn controls).
 */
export function createSignatureEditor({
  getSignatures,
  getDefaultId,
  onSaveSignatures,
  onSelectDefault,
} = {}) {
  const root = document.createElement('div');
  root.className = 'sig-editor-wrap';

  const managerRow = document.createElement('div');
  managerRow.className = 'sig-manager-row';

  const sigSelect = document.createElement('select');
  sigSelect.className = 'settings-select sig-select';
  sigSelect.setAttribute('aria-label', 'Select signature to edit');

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'settings-text-input sig-name-input';
  nameInput.placeholder = 'Signature name';

  const newBtn = document.createElement('button');
  newBtn.type = 'button';
  newBtn.className = 'settings-action-btn';
  newBtn.textContent = 'New';

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'settings-action-btn';
  deleteBtn.textContent = 'Delete';

  managerRow.append(sigSelect, nameInput, newBtn, deleteBtn);

  const toolbar = document.createElement('div');
  toolbar.className = 'sig-toolbar';
  toolbar.setAttribute('role', 'toolbar');
  toolbar.setAttribute('aria-label', 'Signature formatting');

  const fontSelectEl = document.createElement('select');
  fontSelectEl.className = 'fmt-select';
  fontSelectEl.setAttribute('aria-label', 'Font Family');
  fontSelectEl.title = 'Font Family';
  FALLBACK_FONTS.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f;
    opt.textContent = f;
    fontSelectEl.appendChild(opt);
  });

  const sizeSelectEl = document.createElement('select');
  sizeSelectEl.className = 'fmt-select fmt-select-compact';
  sizeSelectEl.setAttribute('aria-label', 'Font Size');
  sizeSelectEl.title = 'Font Size';
  SIZE_OPTIONS.forEach((sz) => {
    const opt = document.createElement('option');
    opt.value = sz;
    opt.textContent = sz;
    if (sz === '11pt') opt.selected = true;
    sizeSelectEl.appendChild(opt);
  });

  function makeDivider() {
    const div = document.createElement('span');
    div.className = 'sig-toolbar-divider';
    div.setAttribute('aria-hidden', 'true');
    return div;
  }

  function makeCmdBtn(iconName, cmd, title) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fmt-btn sig-fmt-btn';
    btn.title = title;
    btn.setAttribute('aria-label', title);
    btn.appendChild(createIconPlaceholder(iconName, 'lucide-sm'));
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault();
      editorBox.focus();
      document.execCommand(cmd, false, null);
      scheduleCommit();
    });
    return btn;
  }

  // Shared Color Picker (colorPicker.js)
  const colorWrap = document.createElement('div');
  colorWrap.className = 'sig-color-wrap';

  const colorTriggerBtn = document.createElement('button');
  colorTriggerBtn.type = 'button';
  colorTriggerBtn.className = 'fmt-btn sig-fmt-btn sig-color-trigger';
  colorTriggerBtn.title = 'Text Colour';
  colorTriggerBtn.setAttribute('aria-haspopup', 'true');
  colorTriggerBtn.setAttribute('aria-expanded', 'false');
  const colorLetter = document.createElement('span');
  colorLetter.className = 'sig-color-letter';
  colorLetter.textContent = 'A';
  const colorBar = document.createElement('span');
  colorBar.className = 'sig-color-indicator';
  colorTriggerBtn.append(colorLetter, colorBar);

  const colorPopover = document.createElement('div');
  colorPopover.className = 'color-popover sig-color-popover';
  colorPopover.setAttribute('role', 'dialog');
  colorPopover.setAttribute('aria-label', 'Text colour');

  function setColorPopoverOpen(isOpen) {
    colorPopover.classList.toggle('is-open', isOpen);
    colorTriggerBtn.setAttribute('aria-expanded', String(isOpen));
  }

  colorTriggerBtn.addEventListener('mousedown', (e) => e.preventDefault());
  colorTriggerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    setColorPopoverOpen(!colorPopover.classList.contains('is-open'));
  });

  renderColorPickerContent(colorPopover, {
    noneLabel: 'Automatic',
    sectionLabel: 'Standard Colors',
    defaultCustomColor: '#18181b',
    onPick: (hex) => {
      editorBox.focus();
      if (!hex) {
        document.execCommand('removeFormat', false, null);
        colorBar.style.backgroundColor = '';
      } else {
        document.execCommand('foreColor', false, hex);
        colorBar.style.backgroundColor = hex;
      }
      scheduleCommit();
    },
    onClose: () => setColorPopoverOpen(false),
  });

  colorWrap.append(colorTriggerBtn, colorPopover);

  const linkBtn = document.createElement('button');
  linkBtn.type = 'button';
  linkBtn.className = 'fmt-btn sig-fmt-btn';
  linkBtn.title = 'Insert Hyperlink';
  linkBtn.setAttribute('aria-label', 'Insert Hyperlink');
  linkBtn.appendChild(createIconPlaceholder('link', 'lucide-sm'));
  linkBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const url = window.prompt('Enter URL (https://...)');
    if (url && url.trim()) {
      editorBox.focus();
      document.execCommand('createLink', false, url.trim());
      scheduleCommit();
    }
  });

  toolbar.append(
    fontSelectEl,
    sizeSelectEl,
    makeDivider(),
    makeCmdBtn('bold', 'bold', 'Bold'),
    makeCmdBtn('italic', 'italic', 'Italic'),
    makeCmdBtn('underline', 'underline', 'Underline'),
    makeCmdBtn('strikethrough', 'strikeThrough', 'Strikethrough'),
    colorWrap,
    makeDivider(),
    makeCmdBtn('text-align-start', 'justifyLeft', 'Align Left'),
    makeCmdBtn('text-align-center', 'justifyCenter', 'Align Centre'),
    makeCmdBtn('text-align-end', 'justifyRight', 'Align Right'),
    makeDivider(),
    makeCmdBtn('list', 'insertUnorderedList', 'Bullet List'),
    makeCmdBtn('list-ordered', 'insertOrderedList', 'Numbered List'),
    linkBtn,
    makeCmdBtn('remove-formatting', 'removeFormat', 'Clear Formatting')
  );
  initIcons(toolbar);

  const editorBox = document.createElement('div');
  editorBox.className = 'sig-editor-box';
  editorBox.contentEditable = 'true';
  editorBox.setAttribute('role', 'textbox');
  editorBox.setAttribute('aria-multiline', 'true');
  editorBox.dataset.placeholder = 'Write your email signature here…';

  root.append(managerRow, toolbar, editorBox);

  // Wire shared livePreview.js dropdowns
  const fontMenu = createPreviewSelectMenu(fontSelectEl, {
    applyFontPreview: true,
    onOpen: () => setColorPopoverOpen(false),
    onCommit: (val) => {
      editorBox.focus();
      document.execCommand('fontName', false, val);
      scheduleCommit();
    },
  });

  const sizeMenu = createPreviewSelectMenu(sizeSelectEl, {
    compact: true,
    onOpen: () => setColorPopoverOpen(false),
    onCommit: (val) => {
      editorBox.focus();
      document.execCommand('fontSize', false, FONT_SIZE_HTML_MAP[val] || '3');
      scheduleCommit();
    },
  });

  invoke('get_system_fonts')
    .then((fonts) => {
      if (!Array.isArray(fonts) || !fonts.length) return;
      const merged = Array.from(new Set([...FALLBACK_FONTS, ...fonts])).sort((a, b) =>
        a.localeCompare(b, undefined, { sensitivity: 'base' })
      );
      fontSelectEl.innerHTML = '';
      merged.forEach((f) => {
        const opt = document.createElement('option');
        opt.value = f;
        opt.textContent = f;
        fontSelectEl.appendChild(opt);
      });
      fontMenu?.refreshOptions?.();
    })
    .catch(() => {});

  document.addEventListener('mousedown', (e) => {
    if (!colorWrap.contains(e.target)) {
      setColorPopoverOpen(false);
    }
  });

  let activeId = '';
  let saveTimer = 0;

  function listSignatures() {
    const list = getSignatures?.();
    return Array.isArray(list) ? list : [];
  }

  function renderSelectOptions() {
    const list = listSignatures();
    sigSelect.innerHTML = '';
    if (list.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No signatures saved';
      sigSelect.appendChild(opt);
      activeId = '';
      nameInput.value = '';
      editorBox.innerHTML = '';
      nameInput.disabled = true;
      editorBox.contentEditable = 'false';
      deleteBtn.disabled = true;
      return;
    }

    nameInput.disabled = false;
    editorBox.contentEditable = 'true';
    deleteBtn.disabled = false;

    if (!activeId || !list.some((s) => s.id === activeId)) {
      const def = getDefaultId?.();
      activeId = list.some((s) => s.id === def) ? def : list[0].id;
    }

    list.forEach((sig) => {
      const opt = document.createElement('option');
      opt.value = sig.id;
      opt.textContent = sig.name || 'Untitled Signature';
      if (sig.id === activeId) opt.selected = true;
      sigSelect.appendChild(opt);
    });

    const current = list.find((s) => s.id === activeId);
    nameInput.value = current?.name || '';
    if (editorBox.innerHTML !== (current?.html || '')) {
      editorBox.innerHTML = current?.html || '';
    }
  }

  function commitCurrent() {
    if (!activeId) return;
    const list = listSignatures().map((s) =>
      s.id === activeId
        ? {
            ...s,
            name: nameInput.value.trim() || 'Untitled Signature',
            html: editorBox.innerHTML,
          }
        : s
    );
    onSaveSignatures?.(list, activeId);
  }

  function scheduleCommit() {
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = 0;
      commitCurrent();
    }, 180);
  }

  sigSelect.addEventListener('change', () => {
    activeId = sigSelect.value;
    renderSelectOptions();
  });

  nameInput.addEventListener('input', scheduleCommit);
  editorBox.addEventListener('input', scheduleCommit);
  editorBox.addEventListener('blur', commitCurrent);

  newBtn.addEventListener('click', () => {
    const list = listSignatures();
    const id = `sig_${Date.now()}`;
    const created = {
      id,
      name: `Signature ${list.length + 1}`,
      html: '',
    };
    const next = [...list, created];
    activeId = id;
    onSaveSignatures?.(next, id);
    if (!getDefaultId?.()) {
      onSelectDefault?.(id);
    }
    renderSelectOptions();
    editorBox.focus();
  });

  deleteBtn.addEventListener('click', () => {
    if (!activeId) return;
    const next = listSignatures().filter((s) => s.id !== activeId);
    activeId = next[0]?.id || '';
    onSaveSignatures?.(next, activeId);
    if (getDefaultId?.() && !next.some((s) => s.id === getDefaultId?.())) {
      onSelectDefault?.(activeId);
    }
    renderSelectOptions();
  });

  renderSelectOptions();
  return {
    el: root,
    sync: () => {
      renderSelectOptions();
      fontMenu?.syncLabel?.();
      sizeMenu?.syncLabel?.();
    },
  };
}
