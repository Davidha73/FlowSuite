import { invoke } from '@tauri-apps/api/core';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import { createIconPlaceholder, initIcons } from '../../../shared/icons.js';
import { getSettingsSnapshot } from '../../../shared/settingsStore.js';
import { addContacts, searchContacts } from '../../../shared/contactsStore.js';
import { showFlowToast } from '../../../shared/flowLink.js';
import { wrapEmailSandboxHtml } from '../../../shared/emailHtml.js';

function parseRecipients(raw) {
  return String(raw || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function wrapEmailHtml(fragment, fontFamily) {
  const safeFont = fontFamily && String(fontFamily).trim()
    ? String(fontFamily).trim()
    : 'Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  return [
    '<!doctype html>',
    '<html>',
    '<head>',
    '<meta charset="utf-8" />',
    '<style>',
    `body { font-family: ${safeFont}; font-size: 15px; line-height: 1.55; color: #1f2937; margin: 0; padding: 16px; }`,
    'table { border-collapse: collapse; }',
    'th, td { border: 1px solid #cbd5e1; padding: 6px 10px; }',
    'img { max-width: 100%; height: auto; }',
    '</style>',
    '</head>',
    `<body>${fragment || ''}</body>`,
    '</html>',
  ].join('');
}

function fileBaseName(pathStr) {
  const parts = String(pathStr || '').split(/[\\/]/);
  return parts[parts.length - 1] || pathStr;
}

/**
 * Creates the WordFlow Email Compose panel inside the Tool Inspector.
 */
export function createEmailModal({ editor, getDocumentTitle, onOpenSettings, onClose }) {
  let paneEl = null;
  let headerTitleEl = null;
  let savedHeaderTitle = '';
  let panelEl = null;
  let sentOverlayEl = null;
  let sentSubtextEl = null;
  let fromValueEl = null;
  let configWarnEl = null;
  let toInput = null;
  let ccInput = null;
  let subjectInput = null;
  let sigCheckboxEl = null;
  let sigSelectEl = null;
  let attachmentsListEl = null;
  let statusEl = null;
  let sendBtn = null;
  let attachments = [];
  let isSending = false;
  let returnToMailflow = false;
  let threadHeaders = { inReplyTo: '', references: '' };
  let cancelBtn = null;
  let readPanelEl = null;
  let readFrameEl = null;
  let quoteWrapEl = null;
  let quoteHeaderEl = null;
  let quoteFrameEl = null;
  let quotedEmail = null;
  let activeReadMail = null;

  function fitQuoteFrameHeight() {
    if (!quoteFrameEl || !quoteWrapEl?.classList.contains('is-expanded')) return;
    try {
      const doc = quoteFrameEl.contentDocument;
      if (!doc) return;
      const bodyH = doc.body?.scrollHeight || 0;
      const docH = doc.documentElement?.scrollHeight || 0;
      const nextH = Math.max(200, bodyH, docH);
      quoteFrameEl.style.height = `${nextH}px`;
    } catch {
      // Fallback to CSS height
    }
  }

  function ensureQuoteFrame() {
    if (quoteWrapEl && quoteWrapEl.isConnected) return { wrap: quoteWrapEl, header: quoteHeaderEl, frame: quoteFrameEl };
    const docContainer = document.querySelector('#view-wordflow .document-container');
    if (!docContainer) return null;
    let wrap = document.getElementById('wf-email-quote-wrap');
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.id = 'wf-email-quote-wrap';
      wrap.className = 'wf-email-quote-wrap';
      const header = document.createElement('div');
      header.className = 'wf-email-quote-header';
      const headerText = document.createElement('span');
      headerText.className = 'wf-email-quote-header-text';
      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'wf-email-quote-toggle';
      toggleBtn.setAttribute('aria-expanded', 'false');
      toggleBtn.setAttribute('title', 'Show / hide quoted message');
      toggleBtn.textContent = '•••';
      toggleBtn.addEventListener('click', () => {
        const nextOpen = !wrap.classList.contains('is-expanded');
        wrap.classList.toggle('is-expanded', nextOpen);
        toggleBtn.setAttribute('aria-expanded', String(nextOpen));
        if (nextOpen) {
          requestAnimationFrame(fitQuoteFrameHeight);
          setTimeout(fitQuoteFrameHeight, 120);
        }
      });
      header.append(toggleBtn, headerText);
      const frame = document.createElement('iframe');
      frame.id = 'wf-email-quote-frame';
      frame.className = 'wf-email-quote-frame';
      frame.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
      frame.setAttribute('scrolling', 'no');
      frame.title = 'Quoted email';
      frame.addEventListener('load', () => {
        fitQuoteFrameHeight();
        try {
          frame.contentDocument?.querySelectorAll('img').forEach((img) => {
            if (!img.complete) {
              img.addEventListener('load', fitQuoteFrameHeight, { once: true });
              img.addEventListener('error', fitQuoteFrameHeight, { once: true });
            }
          });
        } catch {
          // Ignore if inaccessible
        }
      });
      wrap.append(header, frame);
      docContainer.appendChild(wrap);
    }
    quoteWrapEl = wrap;
    quoteHeaderEl = wrap.querySelector('.wf-email-quote-header-text');
    quoteFrameEl = wrap.querySelector('#wf-email-quote-frame');
    return { wrap: quoteWrapEl, header: quoteHeaderEl, frame: quoteFrameEl };
  }

  function showQuoteFrame(headerHtml, htmlBody, textBody = '') {
    quotedEmail = { headerHtml, htmlBody, textBody };
    const parts = ensureQuoteFrame();
    if (!parts) return;
    parts.header.innerHTML = headerHtml;
    parts.frame.srcdoc = wrapEmailSandboxHtml(htmlBody);
    parts.wrap.classList.add('is-visible', 'is-expanded');
    parts.wrap.querySelector('.wf-email-quote-toggle')?.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(fitQuoteFrameHeight);
    setTimeout(fitQuoteFrameHeight, 120);
    document.querySelector('#view-wordflow .app-shell')?.classList.add('has-email-quote');
  }

  function clearQuoteFrame() {
    quotedEmail = null;
    if (quoteFrameEl) quoteFrameEl.srcdoc = '';
    if (quoteHeaderEl) quoteHeaderEl.innerHTML = '';
    quoteWrapEl?.classList.remove('is-visible', 'is-expanded');
    document.querySelector('#view-wordflow .app-shell')?.classList.remove('has-email-quote');
  }

  function fitReadFrameHeight() {
    if (!readFrameEl) return;
    try {
      const doc = readFrameEl.contentDocument;
      if (!doc) return;
      const bodyH = doc.body?.scrollHeight || 0;
      const docH = doc.documentElement?.scrollHeight || 0;
      const nextH = Math.max(400, bodyH, docH);
      readFrameEl.style.height = `${nextH}px`;
    } catch {
      // Fallback to CSS height
    }
  }

  function ensureReadFrame() {
    if (readFrameEl && readFrameEl.isConnected) return readFrameEl;
    const workspace = document.getElementById('wf-workspace');
    if (!workspace) return null;
    let existing = document.getElementById('wf-email-read-frame');
    if (!existing) {
      existing = document.createElement('iframe');
      existing.id = 'wf-email-read-frame';
      existing.className = 'wf-email-read-frame';
      existing.setAttribute('sandbox', 'allow-same-origin allow-popups allow-popups-to-escape-sandbox');
      existing.setAttribute('scrolling', 'no');
      existing.title = 'Email preview';
      existing.addEventListener('load', () => {
        fitReadFrameHeight();
        setTimeout(fitReadFrameHeight, 120);
        try {
          existing.contentDocument?.querySelectorAll('img').forEach((img) => {
            if (!img.complete) {
              img.addEventListener('load', fitReadFrameHeight, { once: true });
              img.addEventListener('error', fitReadFrameHeight, { once: true });
            }
          });
        } catch {
          // Ignore if inaccessible
        }
      });
      workspace.appendChild(existing);
    }
    readFrameEl = existing;
    return readFrameEl;
  }

  function setEditorReadOnly(readOnly) {
    const surface = document.getElementById('wf-word-editor');
    if (surface) {
      surface.contentEditable = readOnly ? 'false' : 'true';
      surface.classList.toggle('is-email-readonly', Boolean(readOnly));
    }
    const shell = document.querySelector('#view-wordflow .app-shell');
    shell?.classList.toggle('is-email-readonly', Boolean(readOnly));
    if (!readOnly && readFrameEl) {
      readFrameEl.srcdoc = '';
    }
  }

  function extractEmailAddr(raw) {
    const str = String(raw || '').trim();
    const m = str.match(/<([^>]+)>/);
    return (m ? m[1] : str).trim();
  }

  function buildReadPanel() {
    readPanelEl = document.createElement('div');
    readPanelEl.className = 'wf-email-read-panel';

    const actionsBar = document.createElement('div');
    actionsBar.className = 'wf-email-read-actions';

    function makeActionIconBtn(iconName, title, onClick, extraClass = '') {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `wf-email-read-icon-btn${extraClass ? ` ${extraClass}` : ''}`;
      btn.title = title;
      btn.setAttribute('aria-label', title);
      btn.appendChild(createIconPlaceholder(iconName, 'lucide-sm'));
      btn.addEventListener('click', onClick);
      return btn;
    }

    const replyBtn = makeActionIconBtn('reply', 'Reply', () => {
      if (!activeReadMail) return;
      const m = activeReadMail;
      const baseSubj = m.subject || '';
      const quote = m.htmlBody || (m.textBody || '').replace(/\n/g, '<br>');
      const headerHtml = `On ${m.date || ''}, ${m.from || ''} wrote:`;
      setEditorReadOnly(false);
      editor?.loadDocumentContent?.('docx', '<p><br></p>');
      showQuoteFrame(headerHtml, quote, m.textBody || '');
      open({
        to: extractEmailAddr(m.from),
        subject: /^re:/i.test(baseSubj) ? baseSubj : `Re: ${baseSubj}`,
        inReplyTo: m.messageId || '',
        references: [m.references, m.messageId].filter(Boolean).join(' '),
        returnToMailflow: true,
      });
    });

    const forwardBtn = makeActionIconBtn('forward', 'Forward', () => {
      if (!activeReadMail) return;
      const m = activeReadMail;
      const baseSubj = m.subject || '';
      const body = m.htmlBody || (m.textBody || '').replace(/\n/g, '<br>');
      const headerHtml = `<strong>Forwarded message</strong><br>From: ${m.from || ''}<br>Subject: ${m.subject || ''}`;
      setEditorReadOnly(false);
      editor?.loadDocumentContent?.('docx', '<p><br></p>');
      showQuoteFrame(headerHtml, body, m.textBody || '');
      open({
        to: '',
        subject: /^fwd:/i.test(baseSubj) ? baseSubj : `Fwd: ${baseSubj}`,
        returnToMailflow: true,
      });
    });

    const starBtn = makeActionIconBtn('star', 'Star / Unstar', async () => {
      if (!activeReadMail) return;
      const s = getSettingsSnapshot();
      const nextStar = !activeReadMail.isStarred;
      try {
        await invoke('set_gmail_message_flag', {
          payload: {
            email: s.emailAddress,
            appPassword: s.emailAppPassword,
            folder: activeReadMail.folder || 'INBOX',
            uid: activeReadMail.uid,
            action: nextStar ? 'star' : 'unstar',
          },
        });
        activeReadMail.isStarred = nextStar;
        starBtn.classList.toggle('is-active', nextStar);
        showFlowToast(nextStar ? 'Starred' : 'Unstarred');
      } catch (err) {
        showFlowToast(String(err || 'Failed to update star.'), 4000);
      }
    });

    const unreadBtn = makeActionIconBtn('mail', 'Mark as Unread', async () => {
      if (!activeReadMail) return;
      const s = getSettingsSnapshot();
      try {
        await invoke('set_gmail_message_flag', {
          payload: {
            email: s.emailAddress,
            appPassword: s.emailAppPassword,
            folder: activeReadMail.folder || 'INBOX',
            uid: activeReadMail.uid,
            action: 'unread',
          },
        });
        showFlowToast('Marked as unread');
      } catch (err) {
        showFlowToast(String(err || 'Failed to mark unread.'), 4000);
      }
    });

    const deleteBtn = makeActionIconBtn(
      'trash-2',
      'Delete Email',
      async () => {
        if (!activeReadMail) return;
        const s = getSettingsSnapshot();
        try {
          await invoke('set_gmail_message_flag', {
            payload: {
              email: s.emailAddress,
              appPassword: s.emailAppPassword,
              folder: activeReadMail.folder || 'INBOX',
              uid: activeReadMail.uid,
              action: 'delete',
            },
          });
          showFlowToast('Moved to Trash');
          close(true);
        } catch (err) {
          showFlowToast(String(err || 'Failed to delete email.'), 4000);
        }
      },
      'is-danger'
    );

    const backBtn = makeActionIconBtn('arrow-left', 'Back to MailFlow', () => close(true));

    actionsBar.append(replyBtn, forwardBtn, starBtn, unreadBtn, deleteBtn, backBtn);
    initIcons(actionsBar);

    const metaBox = document.createElement('div');
    metaBox.className = 'wf-email-read-meta';
    metaBox.innerHTML =
      '<div class="wf-email-read-subj" data-read-subj></div>' +
      '<div class="wf-email-read-line" data-read-from></div>' +
      '<div class="wf-email-read-line" data-read-to></div>' +
      '<div class="wf-email-read-line" data-read-date></div>' +
      '<div class="wf-email-read-att" data-read-att></div>';

    readPanelEl.append(actionsBar, metaBox);
    readPanelEl._starBtn = starBtn;
    return readPanelEl;
  }

  function ensureDom() {
    if (panelEl) return;
    paneEl = document.getElementById('wf-inspector-pane');
    if (!paneEl) return;
    headerTitleEl = paneEl.querySelector('#wf-inspector-header .inspector-title, #wf-inspector-header span');
    if (headerTitleEl && !savedHeaderTitle) {
      savedHeaderTitle = headerTitleEl.textContent || 'Tools & Inspector';
    }

    panelEl = document.createElement('div');
    panelEl.className = 'wf-email-inspector';

    const body = document.createElement('div');
    body.className = 'wf-email-body';

    const fromRow = document.createElement('div');
    fromRow.className = 'wf-email-from-row';
    const fromLabel = document.createElement('span');
    fromLabel.className = 'wf-email-label';
    fromLabel.textContent = 'From';
    fromValueEl = document.createElement('span');
    fromValueEl.className = 'wf-email-from-value';
    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'wf-email-link-btn';
    settingsBtn.textContent = 'Settings';
    settingsBtn.addEventListener('click', () => {
      onOpenSettings?.();
    });
    fromRow.append(fromLabel, fromValueEl, settingsBtn);

    configWarnEl = document.createElement('div');
    configWarnEl.className = 'wf-email-warning';
    configWarnEl.textContent =
      'Gmail address or App Password is not configured yet. Open Settings → Email (Gmail) to add them.';

    function makeField(labelText, inputType, placeholder) {
      const wrap = document.createElement('label');
      wrap.className = 'wf-email-field';
      const lbl = document.createElement('span');
      lbl.className = 'wf-email-label';
      lbl.textContent = labelText;
      const input = document.createElement('input');
      input.type = inputType;
      input.className = 'wf-email-input';
      input.placeholder = placeholder;
      wrap.append(lbl, input);
      return { wrap, input };
    }

    function attachContactAutocomplete(inputEl) {
      const acWrap = document.createElement('div');
      acWrap.className = 'wf-email-ac-wrap';
      inputEl.parentNode.replaceChild(acWrap, inputEl);
      const popover = document.createElement('div');
      popover.className = 'wf-email-ac-popover';
      popover.setAttribute('role', 'listbox');
      acWrap.append(inputEl, popover);

      let matches = [];
      let selectedIdx = 0;

      function getCurrentToken() {
        const val = inputEl.value || '';
        const lastSep = Math.max(val.lastIndexOf(','), val.lastIndexOf(';'));
        return lastSep >= 0 ? val.slice(lastSep + 1).trim() : val.trim();
      }

      function insertContact(contact) {
        const val = inputEl.value || '';
        const lastSep = Math.max(val.lastIndexOf(','), val.lastIndexOf(';'));
        const prefix = lastSep >= 0 ? val.slice(0, lastSep + 1) + ' ' : '';
        inputEl.value = `${prefix}${contact.email}`;
        closePopover();
        inputEl.focus();
      }

      function closePopover() {
        popover.classList.remove('is-open');
        popover.innerHTML = '';
        matches = [];
        selectedIdx = 0;
      }

      function renderPopover() {
        const token = getCurrentToken();
        matches = searchContacts(token, 7);
        if (!matches.length) {
          closePopover();
          return;
        }
        if (selectedIdx >= matches.length) selectedIdx = 0;
        popover.innerHTML = '';
        matches.forEach((contact, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = `wf-email-ac-item${idx === selectedIdx ? ' is-selected' : ''}`;
          btn.setAttribute('role', 'option');
          const nameSpan = document.createElement('span');
          nameSpan.className = 'wf-email-ac-name';
          nameSpan.textContent = contact.name || contact.email;
          const addrSpan = document.createElement('span');
          addrSpan.className = 'wf-email-ac-addr';
          addrSpan.textContent = contact.name ? contact.email : '';
          btn.append(nameSpan, addrSpan);
          btn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            insertContact(contact);
          });
          popover.appendChild(btn);
        });
        popover.classList.add('is-open');
      }

      inputEl.addEventListener('focus', renderPopover);
      inputEl.addEventListener('input', () => {
        selectedIdx = 0;
        renderPopover();
      });
      inputEl.addEventListener('blur', () => {
        window.setTimeout(closePopover, 120);
      });
      inputEl.addEventListener('keydown', (e) => {
        if (!popover.classList.contains('is-open') || !matches.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          selectedIdx = (selectedIdx + 1) % matches.length;
          renderPopover();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          selectedIdx = (selectedIdx - 1 + matches.length) % matches.length;
          renderPopover();
        } else if (e.key === 'Enter' && matches[selectedIdx]) {
          e.preventDefault();
          insertContact(matches[selectedIdx]);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closePopover();
        }
      });
    }

    const toField = makeField('To', 'text', 'recipient@example.com');
    toInput = toField.input;
    attachContactAutocomplete(toInput);

    const ccField = makeField('Cc (optional)', 'text', 'cc@example.com');
    ccInput = ccField.input;
    attachContactAutocomplete(ccInput);

    const subjectField = makeField('Subject', 'text', 'Email subject');
    subjectInput = subjectField.input;

    const sigRow = document.createElement('div');
    sigRow.className = 'wf-email-sig-row';
    const sigToggleLabel = document.createElement('label');
    sigToggleLabel.className = 'wf-email-sig-toggle';
    sigCheckboxEl = document.createElement('input');
    sigCheckboxEl.type = 'checkbox';
    const sigToggleText = document.createElement('span');
    sigToggleText.textContent = 'Add signature';
    sigToggleLabel.append(sigCheckboxEl, sigToggleText);

    sigSelectEl = document.createElement('select');
    sigSelectEl.className = 'wf-email-sig-select';
    sigSelectEl.setAttribute('aria-label', 'Select email signature');
    sigCheckboxEl.addEventListener('change', () => {
      if (sigSelectEl) {
        sigSelectEl.disabled = !sigCheckboxEl.checked || sigSelectEl.options.length === 0;
      }
      syncSignatureInEditor();
    });
    sigSelectEl.addEventListener('change', () => {
      syncSignatureInEditor();
    });
    sigRow.append(sigToggleLabel, sigSelectEl);

    const attachSection = document.createElement('div');
    attachSection.className = 'wf-email-attachments';
    const attachTop = document.createElement('div');
    attachTop.className = 'wf-email-attach-top';
    const attachLabel = document.createElement('span');
    attachLabel.className = 'wf-email-label';
    attachLabel.textContent = 'Attachments';
    const attachAddBtn = document.createElement('button');
    attachAddBtn.type = 'button';
    attachAddBtn.className = 'wf-email-secondary-btn';
    attachAddBtn.textContent = 'Add…';
    attachAddBtn.addEventListener('click', pickAttachments);
    attachTop.append(attachLabel, attachAddBtn);

    attachmentsListEl = document.createElement('div');
    attachmentsListEl.className = 'wf-email-attach-list';
    attachSection.append(attachTop, attachmentsListEl);

    statusEl = document.createElement('div');
    statusEl.className = 'wf-email-status';
    statusEl.setAttribute('aria-live', 'polite');

    body.append(
      fromRow,
      configWarnEl,
      toField.wrap,
      ccField.wrap,
      subjectField.wrap,
      sigRow,
      attachSection,
      statusEl
    );

    const footer = document.createElement('div');
    footer.className = 'wf-email-footer';
    cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'wf-email-secondary-btn';
    cancelBtn.textContent = 'Close';
    cancelBtn.addEventListener('click', () => close(false));

    sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'wf-email-primary-btn';
    sendBtn.textContent = 'Send Email';
    sendBtn.addEventListener('click', handleSend);

    footer.append(cancelBtn, sendBtn);

    sentOverlayEl = document.createElement('div');
    sentOverlayEl.className = 'wf-email-sent-overlay';
    sentOverlayEl.setAttribute('aria-hidden', 'true');
    sentOverlayEl.innerHTML =
      '<div class="wf-email-sent-badge">' +
      '<svg class="wf-email-sent-svg" viewBox="0 0 52 52" aria-hidden="true">' +
      '<circle class="wf-email-sent-circle" cx="26" cy="26" r="24" fill="none" />' +
      '<path class="wf-email-sent-check" fill="none" d="M15 27l7 7 15-15" />' +
      '</svg>' +
      '</div>' +
      '<div class="wf-email-sent-title">Email Sent!</div>';
    sentSubtextEl = document.createElement('div');
    sentSubtextEl.className = 'wf-email-sent-subtext';
    sentOverlayEl.appendChild(sentSubtextEl);

    panelEl.append(body, footer, sentOverlayEl, buildReadPanel());
    paneEl.appendChild(panelEl);
  }

  function renderAttachments() {
    if (!attachmentsListEl) return;
    attachmentsListEl.innerHTML = '';
    attachments.forEach((filePath, idx) => {
      const chip = document.createElement('span');
      chip.className = 'wf-email-attach-chip';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = fileBaseName(filePath);
      nameSpan.title = filePath;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'wf-email-attach-remove';
      removeBtn.setAttribute('aria-label', `Remove ${fileBaseName(filePath)}`);
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        attachments.splice(idx, 1);
        renderAttachments();
      });
      chip.append(nameSpan, removeBtn);
      attachmentsListEl.appendChild(chip);
    });
  }

  async function pickAttachments() {
    try {
      const selected = await openDialog({ multiple: true });
      if (!selected) return;
      const paths = Array.isArray(selected) ? selected : [selected];
      paths.forEach((p) => {
        if (typeof p === 'string' && p && !attachments.includes(p)) {
          attachments.push(p);
        }
      });
      renderAttachments();
    } catch (err) {
      setStatus(String(err || 'Could not select attachments.'), true);
    }
  }

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message || '';
    statusEl.classList.toggle('is-error', Boolean(message && isError));
  }

  function syncFromSettings() {
    const s = getSettingsSnapshot();
    const hasEmail = Boolean(s.emailAddress?.trim() && s.emailAppPassword?.trim());
    if (fromValueEl) {
      fromValueEl.textContent = s.emailAddress?.trim()
        ? (s.emailSenderName?.trim()
            ? `${s.emailSenderName.trim()} <${s.emailAddress.trim()}>`
            : s.emailAddress.trim())
        : 'Not configured';
    }
    configWarnEl?.classList.toggle('is-visible', !hasEmail);
    if (sendBtn) sendBtn.disabled = !hasEmail || isSending;
    syncSignatureControls(s);
  }

  function syncSignatureControls(s = getSettingsSnapshot()) {
    if (!sigCheckboxEl || !sigSelectEl) return;
    const list = Array.isArray(s.emailSignatures) ? s.emailSignatures : [];
    const defaultId = s.emailDefaultSignatureId || list[0]?.id || '';
    sigSelectEl.innerHTML = '';
    if (list.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'No signatures saved';
      sigSelectEl.appendChild(opt);
      sigCheckboxEl.checked = false;
      sigCheckboxEl.disabled = true;
      sigSelectEl.disabled = true;
      return;
    }
    sigCheckboxEl.disabled = false;
    sigCheckboxEl.checked = Boolean(s.emailSignatureEnabled);
    list.forEach((sig) => {
      const opt = document.createElement('option');
      opt.value = sig.id;
      opt.textContent = sig.name || 'Untitled Signature';
      if (sig.id === defaultId) opt.selected = true;
      sigSelectEl.appendChild(opt);
    });
    sigSelectEl.disabled = !sigCheckboxEl.checked;
  }

  function getSelectedSignatureHtml() {
    if (!sigCheckboxEl?.checked || !sigSelectEl?.value) return '';
    const list = getSettingsSnapshot().emailSignatures || [];
    const found = list.find((s) => s.id === sigSelectEl.value);
    return found?.html?.trim() || '';
  }

  function syncSignatureInEditor() {
    const surface = document.getElementById('wf-word-editor') || document.querySelector('#view-wordflow .paper-canvas');
    if (!surface) return;
    surface.querySelectorAll('[data-wf-email-signature-block="true"]').forEach((el) => el.remove());

    const sigHtml = getSelectedSignatureHtml();
    if (!sigHtml) return;

    const block = document.createElement('div');
    block.dataset.wfEmailSignatureBlock = 'true';
    for (let i = 0; i < 5; i += 1) {
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      block.appendChild(p);
    }
    const sigInner = document.createElement('div');
    sigInner.className = 'wf-email-signature';
    sigInner.innerHTML = sigHtml;
    block.appendChild(sigInner);
    const afterP = document.createElement('p');
    afterP.innerHTML = '<br>';
    block.appendChild(afterP);

    const quoteHr = surface.querySelector('hr');
    if (quoteHr) {
      quoteHr.parentNode.insertBefore(block, quoteHr);
    } else {
      surface.appendChild(block);
    }
  }

  async function handleSend() {
    if (isSending) return;
    const s = getSettingsSnapshot();
    const to = parseRecipients(toInput?.value);
    const cc = parseRecipients(ccInput?.value);
    const subject = (subjectInput?.value || '').trim() || 'Untitled Document';

    if (to.length === 0) {
      setStatus('Please enter at least one recipient in the To field.', true);
      toInput?.focus();
      return;
    }

    isSending = true;
    sendBtn.disabled = true;
    sendBtn.textContent = 'Sending…';
    setStatus('');

    try {
      const composeHtml = editor?.getHtml?.() || '';
      const composeText = editor?.getPlainText?.() || '';
      const finalHtml = quotedEmail
        ? `${composeHtml}<hr><p>${quotedEmail.headerHtml}</p><blockquote>${quotedEmail.htmlBody}</blockquote>`
        : composeHtml;
      const finalText = quotedEmail?.textBody
        ? `${composeText}\n\n---\n${quotedEmail.textBody}`
        : composeText;
      await invoke('send_gmail_smtp', {
        payload: {
          fromEmail: s.emailAddress || '',
          fromName: s.emailSenderName || null,
          appPassword: s.emailAppPassword || '',
          to,
          cc: cc.length ? cc : null,
          subject,
          htmlBody: wrapEmailHtml(
            finalHtml,
            editor?.getDocumentStyles?.()?.fontFamily
          ),
          textBody: finalText,
          attachmentPaths: attachments.length ? attachments : null,
          inReplyTo: threadHeaders.inReplyTo || null,
          references: threadHeaders.references || null,
        },
      });
      addContacts([...to, ...cc]);
      isSending = false;
      if (sentSubtextEl) {
        sentSubtextEl.textContent = `Delivered to ${to.join(', ')}`;
      }
      panelEl?.classList.add('is-sent');
      await new Promise((resolve) => window.setTimeout(resolve, 900));
      close(true);
      showFlowToast?.(`Email sent to ${to.join(', ')}`);
    } catch (err) {
      setStatus(String(err || 'Failed to send email.'), true);
    } finally {
      isSending = false;
      syncFromSettings();
      if (sendBtn) sendBtn.textContent = 'Send Email';
    }
  }

  function openRead(mailData) {
    ensureDom();
    if (!paneEl || !panelEl || !readPanelEl || !mailData) return;
    activeReadMail = { ...mailData };
    returnToMailflow = true;
    setEditorReadOnly(true);
    const frame = ensureReadFrame();
    if (frame) {
      const rawHtml =
        mailData.htmlBody ||
        (mailData.textBody || '').replace(/\n/g, '<br>') ||
        '<p>(Empty message)</p>';
      frame.srcdoc = wrapEmailSandboxHtml(rawHtml);
    }
    panelEl.classList.remove('is-sent');
    panelEl.classList.add('is-read-mode');

    const subjEl = readPanelEl.querySelector('[data-read-subj]');
    const fromEl = readPanelEl.querySelector('[data-read-from]');
    const toEl = readPanelEl.querySelector('[data-read-to]');
    const dateEl = readPanelEl.querySelector('[data-read-date]');
    const attEl = readPanelEl.querySelector('[data-read-att]');
    if (subjEl) subjEl.textContent = mailData.subject || '(No Subject)';
    if (fromEl) fromEl.textContent = `From: ${mailData.from || 'Unknown'}`;
    if (toEl) {
      toEl.textContent = mailData.cc
        ? `To: ${mailData.to || ''} • Cc: ${mailData.cc}`
        : `To: ${mailData.to || ''}`;
    }
    if (dateEl) {
      dateEl.textContent = mailData.date ? new Date(mailData.date).toLocaleString() : '';
    }
    readPanelEl._starBtn?.classList.toggle('is-active', Boolean(mailData.isStarred));

    if (attEl) {
      attEl.innerHTML = '';
      const s = getSettingsSnapshot();
      (mailData.attachments || []).forEach((att, idx) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'wf-email-read-att-chip';
        chip.textContent = `${att.filename} (${Math.max(1, Math.round(att.size / 1024))} KB)`;
        chip.addEventListener('click', async () => {
          try {
            await invoke('open_gmail_attachment', {
              payload: {
                email: s.emailAddress,
                appPassword: s.emailAppPassword,
                folder: mailData.folder || 'INBOX',
                uid: mailData.uid,
                index: idx,
              },
            });
          } catch (err) {
            showFlowToast(String(err || 'Failed to open attachment.'), 4000);
          }
        });
        attEl.appendChild(chip);
      });
    }

    if (paneEl.classList.contains('is-collapsed')) {
      document.getElementById('wf-btn-inspector-toggle')?.click();
    }
    if (headerTitleEl) headerTitleEl.textContent = 'Email';
    paneEl.classList.add('is-email-compose');
  }

  function open(prefill = null) {
    ensureDom();
    if (!paneEl || !panelEl) return;
    setEditorReadOnly(false);
    panelEl.classList.remove('is-sent', 'is-read-mode');

    const rawTitle = (getDocumentTitle?.() || 'Untitled').replace(/\.[^/.]+$/, '');
    returnToMailflow = Boolean(prefill?.returnToMailflow);
    if (cancelBtn) {
      cancelBtn.textContent = returnToMailflow ? 'Discard' : 'Close';
    }
    if (prefill && typeof prefill === 'object') {
      if (toInput) toInput.value = prefill.to || '';
      if (ccInput) ccInput.value = prefill.cc || '';
      if (subjectInput) subjectInput.value = prefill.subject || rawTitle;
      threadHeaders = {
        inReplyTo: prefill.inReplyTo || '',
        references: prefill.references || '',
      };
      if (prefill.quoteHtmlBody) {
        showQuoteFrame(
          prefill.quoteHeaderHtml || '',
          prefill.quoteHtmlBody,
          prefill.quoteTextBody || ''
        );
      } else if (!quotedEmail) {
        clearQuoteFrame();
      }
    } else {
      threadHeaders = { inReplyTo: '', references: '' };
      if (subjectInput) subjectInput.value = rawTitle;
      clearQuoteFrame();
    }

    setStatus('');
    syncFromSettings();
    syncSignatureInEditor();
    renderAttachments();

    if (paneEl.classList.contains('is-collapsed')) {
      document.getElementById('wf-btn-inspector-toggle')?.click();
    }
    if (headerTitleEl) headerTitleEl.textContent = 'Compose Email';
    paneEl.classList.add('is-email-compose');

    if (prefill && !prefill.to) {
      toInput?.focus();
    } else {
      document.querySelector('#view-wordflow .paper-canvas')?.focus?.();
    }
  }

  function close(force = false) {
    if (!paneEl || !panelEl || (isSending && !force)) return;
    setEditorReadOnly(false);
    clearQuoteFrame();
    activeReadMail = null;
    const shouldReturn = returnToMailflow;
    returnToMailflow = false;
    panelEl.classList.remove('is-sent', 'is-read-mode');
    paneEl.classList.remove('is-email-compose');
    if (headerTitleEl && savedHeaderTitle) headerTitleEl.textContent = savedHeaderTitle;
    onClose?.({ returnToMailflow: shouldReturn });
  }

  return { open, openRead, close };
}
