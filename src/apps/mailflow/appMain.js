import './styles/mailflow.css';
import { invoke } from '@tauri-apps/api/core';
import { createIconPlaceholder, initIcons } from '../../shared/icons.js';
import { getSettingsSnapshot, loadSettings, saveSettings } from '../../shared/settingsStore.js';
import { addContacts } from '../../shared/contactsStore.js';
import { onSharedSettingsChange } from '../../shared/settingsSync.js';
import { closeFlowApp, returnToFlowSuite, sendFlowHandoff, showFlowToast, startFlowHandoffListener } from '../../shared/flowLink.js';
import { wrapEmailSandboxHtml } from '../../shared/emailHtml.js';

function formatShortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  return sameDay
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

function extractEmailAddress(raw) {
  const str = String(raw || '').trim();
  const match = str.match(/<([^>]+)>/);
  return (match ? match[1] : str).trim();
}

const wrapSandboxHtml = wrapEmailSandboxHtml;

export async function initApp() {
  initIcons();
  await loadSettings();

  const switchBtn = document.getElementById('mf-btn-switch-flowsuite');
  const toggleSidebarBtn = document.getElementById('mf-btn-toggle-sidebar');
  const togglePreviewBtn = document.getElementById('mf-btn-toggle-preview');
  const closeAppBtn = document.getElementById('mf-btn-close-app');
  const workspaceEl = document.querySelector('#view-mailflow .mf-workspace');
  const listPaneEl = document.querySelector('#view-mailflow .mf-list-pane');
  const composeBtn = document.getElementById('mf-btn-compose');
  const refreshBtn = document.getElementById('mf-btn-refresh');
  const settingsBtn = document.getElementById('mf-btn-settings');
  const searchInput = document.getElementById('mf-search-input');
  const sidebarEl = document.querySelector('#view-mailflow .mf-sidebar');
  const labelsSectionEl = document.getElementById('mf-labels-section');
  const labelsListEl = document.getElementById('mf-labels-list');
  const accountPillEl = document.getElementById('mf-account-pill');
  const listTitleEl = document.getElementById('mf-list-title');
  const emptyTrashBtn = document.getElementById('mf-btn-empty-trash');
  const syncStatusEl = document.getElementById('mf-sync-status');
  const progressTrackEl = document.getElementById('mf-progress-track');
  const listCountEl = document.getElementById('mf-list-count');
  const messageListEl = document.getElementById('mf-message-list');

  const readerEmptyEl = document.getElementById('mf-reader-empty');
  const emptyTextEl = document.getElementById('mf-empty-text');
  const readerContentEl = document.getElementById('mf-reader-content');
  const subjectEl = document.getElementById('mf-reader-subject');
  const fromEl = document.getElementById('mf-reader-from');
  const dateEl = document.getElementById('mf-reader-date');
  const toEl = document.getElementById('mf-reader-to');
  const readerLabelsEl = document.getElementById('mf-reader-labels');
  const attachmentsEl = document.getElementById('mf-reader-attachments');
  const frameEl = document.getElementById('mf-reader-frame');
  const textEl = document.getElementById('mf-reader-text');

  const replyBtn = document.getElementById('mf-btn-reply');
  const forwardBtn = document.getElementById('mf-btn-forward');
  const toggleReadBtn = document.getElementById('mf-btn-toggle-read');
  const readLabelEl = document.getElementById('mf-read-label');
  const toggleStarBtn = document.getElementById('mf-btn-toggle-star');
  const starLabelEl = document.getElementById('mf-star-label');
  const labelMenuWrapEl = document.getElementById('mf-label-menu-wrap');
  const labelsBtn = document.getElementById('mf-btn-labels');
  const labelPopoverEl = document.getElementById('mf-label-popover');
  const labelOptionsEl = document.getElementById('mf-label-options');
  const newLabelInput = document.getElementById('mf-new-label-input');
  const addLabelBtn = document.getElementById('mf-btn-add-label');
  const deleteBtn = document.getElementById('mf-btn-delete');

  let currentFolder = 'INBOX';
  let currentFolderLabel = 'Inbox';
  let messages = [];
  let availableLabels = [];
  let totalMessages = 0;
  let hasMoreMessages = false;
  let selectedUid = null;
  let selectedDetail = null;
  let isLoading = false;

  function updateAccountPill() {
    const s = getSettingsSnapshot();
    const hasCreds = Boolean(s.emailAddress?.trim() && s.emailAppPassword?.trim());
    if (accountPillEl) {
      accountPillEl.textContent = s.emailAddress?.trim() || 'Gmail not configured';
    }
    return hasCreds;
  }

  function renderMessageList() {
    if (!messageListEl) return;
    const query = (searchInput?.value || '').trim().toLowerCase();
    const filtered = query
      ? messages.filter(
          (m) =>
            m.subject.toLowerCase().includes(query) ||
            m.from.toLowerCase().includes(query) ||
            m.to.toLowerCase().includes(query) ||
            (m.labels || []).some((lbl) => lbl.toLowerCase().includes(query))
        )
      : messages;

    if (listCountEl) {
      if (query) {
        listCountEl.textContent = `${filtered.length} / ${totalMessages || messages.length}`;
      } else if (totalMessages > 0) {
        listCountEl.textContent =
          messages.length < totalMessages
            ? `${messages.length} / ${totalMessages}`
            : `${totalMessages}`;
      } else {
        listCountEl.textContent = '';
      }
    }

    messageListEl.innerHTML = '';
    if (isLoading && messages.length === 0) {
      const loadingDiv = document.createElement('div');
      loadingDiv.className = 'mf-list-status';
      loadingDiv.textContent = 'Loading messages…';
      messageListEl.appendChild(loadingDiv);
      return;
    }

    if (filtered.length === 0) {
      const emptyDiv = document.createElement('div');
      emptyDiv.className = 'mf-list-status';
      emptyDiv.textContent = updateAccountPill()
        ? 'No messages in this folder.'
        : 'Add your Gmail address & App Password in Settings to view mail.';
      messageListEl.appendChild(emptyDiv);
      return;
    }

    filtered.forEach((msg) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'mf-msg-row';
      if (!msg.isRead) row.classList.add('is-unread');
      if (msg.uid === selectedUid) row.classList.add('is-selected');

      const top = document.createElement('div');
      top.className = 'mf-msg-top';
      const sender = document.createElement('span');
      sender.className = 'mf-msg-sender';
      sender.textContent = msg.from || msg.to || 'Unknown';
      const date = document.createElement('span');
      date.className = 'mf-msg-date';
      date.textContent = formatShortDate(msg.date);
      top.append(sender, date);

      const subj = document.createElement('div');
      subj.className = 'mf-msg-subject';
      subj.textContent = msg.subject || '(No Subject)';

      row.append(top, subj);
      if (Array.isArray(msg.labels) && msg.labels.length > 0) {
        const pills = document.createElement('div');
        pills.className = 'mf-label-pills';
        msg.labels.forEach((lbl) => {
          const pill = document.createElement('span');
          pill.className = 'mf-label-pill';
          pill.textContent = lbl;
          pills.appendChild(pill);
        });
        row.appendChild(pills);
      }
      row.addEventListener('click', () => openMessage(msg.uid));
      messageListEl.appendChild(row);
    });

    if (hasMoreMessages && !query) {
      const remaining = Math.max(0, totalMessages - messages.length);
      const loadMoreBtn = document.createElement('button');
      loadMoreBtn.type = 'button';
      loadMoreBtn.className = 'mf-load-more-btn';
      loadMoreBtn.disabled = isLoading;
      loadMoreBtn.textContent = isLoading
        ? 'Loading…'
        : `Load older messages (${remaining} remaining)`;
      loadMoreBtn.addEventListener('click', () => loadFolder(currentFolder, { append: true }));
      messageListEl.appendChild(loadMoreBtn);
    }
  }

  function updateReaderActionLabels() {
    const summary = messages.find((m) => m.uid === selectedUid);
    if (readLabelEl) {
      readLabelEl.textContent = summary?.isRead ? 'Mark Unread' : 'Mark Read';
    }
    if (starLabelEl) {
      starLabelEl.textContent = summary?.isStarred ? 'Unstar' : 'Star';
    }
  }

  async function loadLabels() {
    const s = getSettingsSnapshot();
    if (!updateAccountPill() || !labelsListEl || !labelsSectionEl) return;
    try {
      const labels = await invoke('fetch_gmail_labels', {
        payload: {
          email: s.emailAddress,
          appPassword: s.emailAppPassword,
        },
      });
      const list = Array.isArray(labels) ? labels : [];
      availableLabels = list;
      labelsListEl.innerHTML = '';
      labelsSectionEl.classList.toggle('is-hidden', list.length === 0);
      list.forEach((labelName) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'mf-folder-btn';
        if (currentFolder === labelName) btn.classList.add('is-active');
        btn.dataset.folder = labelName;
        btn.appendChild(createIconPlaceholder('tag', 'lucide-xs'));
        const span = document.createElement('span');
        span.textContent = labelName;
        btn.appendChild(span);
        labelsListEl.appendChild(btn);
      });
    } catch {
      // Keep sidebar clean if labels fail
    }
  }

  async function loadFolder(folder = currentFolder, { append = false } = {}) {
    const s = getSettingsSnapshot();
    if (!updateAccountPill()) {
      messages = [];
      totalMessages = 0;
      hasMoreMessages = false;
      selectedUid = null;
      selectedDetail = null;
      readerContentEl?.classList.add('is-hidden');
      readerEmptyEl?.classList.remove('is-hidden');
      if (emptyTextEl) {
        emptyTextEl.textContent = 'Configure your Gmail address and App Password in Settings.';
      }
      renderMessageList();
      return;
    }

    isLoading = true;
    refreshBtn?.classList.add('is-spinning');
    progressTrackEl?.classList.add('is-active');
    if (syncStatusEl) syncStatusEl.textContent = 'Checking…';
    renderMessageList();

    try {
      const page = await invoke('fetch_gmail_messages', {
        payload: {
          email: s.emailAddress,
          appPassword: s.emailAppPassword,
          folder,
          limit: 100,
          offset: append ? messages.length : 0,
        },
      });
      const nextList = Array.isArray(page?.messages) ? page.messages : [];
      messages = append ? [...messages, ...nextList] : nextList;
      addContacts(nextList.map((m) => m?.from).filter(Boolean));
      totalMessages = Number(page?.total) || messages.length;
      hasMoreMessages = Boolean(page?.hasMore);
      if (syncStatusEl) {
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        syncStatusEl.textContent = `Checked ${now}`;
      }
    } catch (err) {
      showFlowToast(String(err || 'Failed to load Gmail messages.'), 4500);
      if (syncStatusEl) syncStatusEl.textContent = 'Check failed';
      if (!append) {
        messages = [];
        totalMessages = 0;
        hasMoreMessages = false;
      }
    } finally {
      isLoading = false;
      refreshBtn?.classList.remove('is-spinning');
      progressTrackEl?.classList.remove('is-active');
      renderMessageList();
    }
  }

  async function openMessage(uid) {
    const s = getSettingsSnapshot();
    selectedUid = uid;
    renderMessageList();
    readerEmptyEl?.classList.add('is-hidden');
    readerContentEl?.classList.remove('is-hidden');
    if (subjectEl) subjectEl.textContent = 'Loading…';
    if (fromEl) fromEl.textContent = '';
    if (toEl) toEl.textContent = '';
    if (dateEl) dateEl.textContent = '';
    if (attachmentsEl) attachmentsEl.innerHTML = '';

    try {
      const detail = await invoke('fetch_gmail_message_detail', {
        payload: {
          email: s.emailAddress,
          appPassword: s.emailAppPassword,
          folder: currentFolder,
          uid,
        },
      });
      selectedDetail = detail;
      if (subjectEl) subjectEl.textContent = detail.subject || '(No Subject)';
      if (fromEl) fromEl.textContent = detail.from || 'Unknown';
      if (dateEl) dateEl.textContent = detail.date ? new Date(detail.date).toLocaleString() : '';
      if (toEl) {
        toEl.textContent = detail.cc ? `To: ${detail.to} • Cc: ${detail.cc}` : `To: ${detail.to}`;
      }
      if (attachmentsEl) {
        attachmentsEl.innerHTML = '';
        (detail.attachments || []).forEach((att, attIdx) => {
          const chip = document.createElement('button');
          chip.type = 'button';
          chip.className = 'mf-attach-chip';
          chip.title = `Open ${att.filename}`;
          chip.textContent = `${att.filename} (${Math.max(1, Math.round(att.size / 1024))} KB)`;
          chip.addEventListener('click', async () => {
            chip.disabled = true;
            showFlowToast(`Opening ${att.filename}…`);
            try {
              await invoke('open_gmail_attachment', {
                payload: {
                  email: s.emailAddress,
                  appPassword: s.emailAppPassword,
                  folder: currentFolder,
                  uid,
                  index: attIdx,
                },
              });
            } catch (err) {
              showFlowToast(String(err || 'Failed to open attachment.'), 4000);
            } finally {
              chip.disabled = false;
            }
          });
          attachmentsEl.appendChild(chip);
        });
      }

      if (detail.htmlBody) {
        frameEl?.classList.remove('is-hidden');
        textEl?.classList.add('is-hidden');
        if (frameEl) frameEl.srcdoc = wrapSandboxHtml(detail.htmlBody);
      } else {
        frameEl?.classList.add('is-hidden');
        textEl?.classList.remove('is-hidden');
        if (textEl) textEl.textContent = detail.textBody || '(Empty message)';
      }

      const summary = messages.find((m) => m.uid === uid);
      renderReaderLabels(summary);
      if (summary && !summary.isRead) {
        summary.isRead = true;
        renderMessageList();
        invoke('set_gmail_message_flag', {
          payload: {
            email: s.emailAddress,
            appPassword: s.emailAppPassword,
            folder: currentFolder,
            uid,
            action: 'read',
          },
        }).catch(() => {});
      }
      updateReaderActionLabels();

      if (workspaceEl?.classList.contains('is-reader-collapsed')) {
        sendFlowHandoff('wordflow', {
          sourceApp: 'mailflow',
          kind: 'mailflow-read',
          data: {
            uid,
            folder: currentFolder,
            isRead: true,
            isStarred: Boolean(summary?.isStarred),
            subject: detail.subject || '(No Subject)',
            from: detail.from || 'Unknown',
            to: detail.to || '',
            cc: detail.cc || '',
            date: detail.date || '',
            messageId: detail.messageId || '',
            references: detail.references || '',
            htmlBody: detail.htmlBody || '',
            textBody: detail.textBody || '',
            attachments: detail.attachments || [],
          },
        });
      }
    } catch (err) {
      showFlowToast(String(err || 'Failed to load message.'), 4000);
    }
  }

  function renderReaderLabels(summary) {
    if (!readerLabelsEl) return;
    readerLabelsEl.innerHTML = '';
    (summary?.labels || []).forEach((lbl) => {
      const pill = document.createElement('span');
      pill.className = 'mf-label-pill';
      pill.textContent = lbl;
      readerLabelsEl.appendChild(pill);
    });
  }

  function renderLabelPopoverOptions() {
    if (!labelOptionsEl) return;
    const summary = messages.find((m) => m.uid === selectedUid);
    const activeSet = new Set(summary?.labels || []);
    labelOptionsEl.innerHTML = '';
    if (availableLabels.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'mf-label-empty';
      empty.textContent = 'No custom labels yet';
      labelOptionsEl.appendChild(empty);
      return;
    }
    availableLabels.forEach((lbl) => {
      const row = document.createElement('label');
      row.className = 'mf-label-option';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = activeSet.has(lbl);
      cb.addEventListener('change', () => toggleMessageLabel(lbl, cb.checked));
      const span = document.createElement('span');
      span.textContent = lbl;
      row.append(cb, span);
      labelOptionsEl.appendChild(row);
    });
  }

  async function toggleMessageLabel(label, enabled) {
    if (!selectedUid || !label) return;
    const s = getSettingsSnapshot();
    const summary = messages.find((m) => m.uid === selectedUid);
    try {
      await invoke('set_gmail_message_label', {
        payload: {
          email: s.emailAddress,
          appPassword: s.emailAppPassword,
          folder: currentFolder,
          uid: selectedUid,
          label,
          enabled,
        },
      });
      if (summary) {
        const next = new Set(summary.labels || []);
        if (enabled) next.add(label);
        else next.delete(label);
        summary.labels = Array.from(next);
      }
      if (enabled && !availableLabels.includes(label)) {
        await loadLabels();
      }
      renderReaderLabels(summary);
      renderLabelPopoverOptions();
      renderMessageList();
    } catch (err) {
      showFlowToast(String(err || 'Failed to update label.'), 4000);
      renderLabelPopoverOptions();
    }
  }

  async function runFlagAction(action) {
    if (!selectedUid) return;
    const s = getSettingsSnapshot();
    const summary = messages.find((m) => m.uid === selectedUid);
    try {
      await invoke('set_gmail_message_flag', {
        payload: {
          email: s.emailAddress,
          appPassword: s.emailAppPassword,
          folder: currentFolder,
          uid: selectedUid,
          action,
        },
      });
      if (action === 'delete') {
        messages = messages.filter((m) => m.uid !== selectedUid);
        selectedUid = null;
        selectedDetail = null;
        readerContentEl?.classList.add('is-hidden');
        readerEmptyEl?.classList.remove('is-hidden');
        showFlowToast('Moved to Trash');
      } else if (summary) {
        if (action === 'read') summary.isRead = true;
        if (action === 'unread') summary.isRead = false;
        if (action === 'star') summary.isStarred = true;
        if (action === 'unstar') summary.isStarred = false;
        updateReaderActionLabels();
      }
      renderMessageList();
    } catch (err) {
      showFlowToast(String(err || 'Action failed.'), 4000);
    }
  }

  function composeInWordFlow(mode = 'new') {
    const detail = selectedDetail;
    const data = { mode };
    if (mode === 'reply' && detail) {
      const baseSubj = detail.subject || '';
      data.to = extractEmailAddress(detail.from);
      data.subject = /^re:/i.test(baseSubj) ? baseSubj : `Re: ${baseSubj}`;
      data.inReplyTo = detail.messageId || '';
      data.references = [detail.references, detail.messageId].filter(Boolean).join(' ');
      data.quoteHeaderHtml = `On ${detail.date || ''}, ${detail.from || ''} wrote:`;
      data.quoteHtmlBody = detail.htmlBody || (detail.textBody || '').replace(/\n/g, '<br>');
      data.quoteTextBody = detail.textBody || '';
    } else if (mode === 'forward' && detail) {
      const baseSubj = detail.subject || '';
      data.to = '';
      data.subject = /^fwd:/i.test(baseSubj) ? baseSubj : `Fwd: ${baseSubj}`;
      data.quoteHeaderHtml = `<strong>Forwarded message</strong><br>From: ${detail.from || ''}<br>Subject: ${detail.subject || ''}`;
      data.quoteHtmlBody = detail.htmlBody || (detail.textBody || '').replace(/\n/g, '<br>');
      data.quoteTextBody = detail.textBody || '';
    }
    sendFlowHandoff('wordflow', {
      sourceApp: 'mailflow',
      kind: 'mailflow-compose',
      data,
    });
  }

  switchBtn?.addEventListener('click', () => returnToFlowSuite());
  if (workspaceEl && listPaneEl) {
    const savedWidth = Number(getSettingsSnapshot().mailListWidth);
    let currentWidth = Number.isFinite(savedWidth) ? Math.min(560, Math.max(220, savedWidth)) : 320;
    workspaceEl.style.setProperty('--mf-list-width', `${currentWidth}px`);

    const resizer = document.createElement('div');
    resizer.className = 'mf-list-resizer';
    resizer.setAttribute('role', 'separator');
    resizer.setAttribute('aria-orientation', 'vertical');
    resizer.setAttribute('aria-label', 'Resize email list');
    resizer.title = 'Drag to resize email list';
    listPaneEl.appendChild(resizer);

    let dragStartX = 0;
    let dragStartW = currentWidth;
    let dragging = false;

    resizer.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      dragStartX = e.clientX;
      dragStartW = listPaneEl.getBoundingClientRect().width || currentWidth;
      resizer.classList.add('is-dragging');
      resizer.setPointerCapture?.(e.pointerId);
    });
    resizer.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      currentWidth = Math.min(560, Math.max(220, Math.round(dragStartW + (e.clientX - dragStartX))));
      workspaceEl.style.setProperty('--mf-list-width', `${currentWidth}px`);
    });
    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove('is-dragging');
      resizer.releasePointerCapture?.(e.pointerId);
      saveSettings({ mailListWidth: currentWidth });
    };
    resizer.addEventListener('pointerup', endDrag);
    resizer.addEventListener('pointercancel', endDrag);
  }
  toggleSidebarBtn?.addEventListener('click', () => {
    workspaceEl?.classList.toggle('is-sidebar-collapsed');
  });
  togglePreviewBtn?.addEventListener('click', () => {
    const collapsed = workspaceEl?.classList.toggle('is-reader-collapsed');
    const label = collapsed ? 'Show Preview' : 'Hide Preview';
    togglePreviewBtn.title = label;
    togglePreviewBtn.setAttribute('aria-label', label);
    togglePreviewBtn.setAttribute('aria-pressed', String(Boolean(collapsed)));
  });
  closeAppBtn?.addEventListener('click', () => {
    closeFlowApp('mailflow');
  });
  composeBtn?.addEventListener('click', () => composeInWordFlow('new'));
  refreshBtn?.addEventListener('click', () => loadFolder(currentFolder));
  settingsBtn?.addEventListener('click', () => {
    document.getElementById('btn-settings')?.click();
    requestAnimationFrame(() => {
      const emailNav = Array.from(
        document.querySelectorAll('#settings-drawer .flow-tp-nav-item')
      ).find((btn) => /email/i.test(btn.textContent || ''));
      emailNav?.click();
    });
  });
  searchInput?.addEventListener('input', renderMessageList);

  sidebarEl?.addEventListener('click', (e) => {
    const btn = e.target.closest('.mf-folder-btn');
    if (!btn) return;
    sidebarEl.querySelectorAll('.mf-folder-btn').forEach((b) => b.classList.remove('is-active'));
    btn.classList.add('is-active');
    currentFolder = btn.dataset.folder || 'INBOX';
    currentFolderLabel = btn.querySelector('span')?.textContent || currentFolder;
    if (listTitleEl) listTitleEl.textContent = currentFolderLabel;
    emptyTrashBtn?.classList.toggle('is-hidden', currentFolder !== '[Gmail]/Trash');
    selectedUid = null;
    selectedDetail = null;
    readerContentEl?.classList.add('is-hidden');
    readerEmptyEl?.classList.remove('is-hidden');
    loadFolder(currentFolder);
  });

  replyBtn?.addEventListener('click', () => composeInWordFlow('reply'));
  forwardBtn?.addEventListener('click', () => composeInWordFlow('forward'));
  emptyTrashBtn?.addEventListener('click', async () => {
    const s = getSettingsSnapshot();
    if (!s.emailAddress || !s.emailAppPassword) {
      showFlowToast('Configure email settings first.', 3000);
      return;
    }
    const ok = window.confirm('Permanently delete all messages in Trash? This cannot be undone.');
    if (!ok) return;
    emptyTrashBtn.disabled = true;
    const prevLabel = emptyTrashBtn.textContent;
    emptyTrashBtn.textContent = 'Emptying…';
    try {
      const removed = await invoke('empty_gmail_trash', {
        payload: {
          email: s.emailAddress,
          appPassword: s.emailAppPassword,
        },
      });
      selectedUid = null;
      selectedDetail = null;
      readerContentEl?.classList.add('is-hidden');
      readerEmptyEl?.classList.remove('is-hidden');
      showFlowToast(
        removed > 0 ? `Emptied Trash (${removed} deleted)` : 'Trash is already empty'
      );
      await loadFolder(currentFolder);
    } catch (err) {
      showFlowToast(String(err || 'Failed to empty Trash.'), 4000);
    } finally {
      emptyTrashBtn.disabled = false;
      emptyTrashBtn.textContent = prevLabel;
    }
  });
  toggleReadBtn?.addEventListener('click', () => {
    const summary = messages.find((m) => m.uid === selectedUid);
    runFlagAction(summary?.isRead ? 'unread' : 'read');
  });
  toggleStarBtn?.addEventListener('click', () => {
    const summary = messages.find((m) => m.uid === selectedUid);
    runFlagAction(summary?.isStarred ? 'unstar' : 'star');
  });
  labelsBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = labelPopoverEl?.classList.toggle('is-open');
    labelsBtn.setAttribute('aria-expanded', String(Boolean(isOpen)));
    if (isOpen) {
      renderLabelPopoverOptions();
    }
  });
  addLabelBtn?.addEventListener('click', async () => {
    const name = (newLabelInput?.value || '').trim();
    if (!name) return;
    if (newLabelInput) newLabelInput.value = '';
    await toggleMessageLabel(name, true);
  });
  newLabelInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addLabelBtn?.click();
    }
  });
  const onDocClick = (e) => {
    if (labelPopoverEl?.classList.contains('is-open') && !labelMenuWrapEl?.contains(e.target)) {
      labelPopoverEl.classList.remove('is-open');
      labelsBtn?.setAttribute('aria-expanded', 'false');
    }
  };
  document.addEventListener('click', onDocClick);
  deleteBtn?.addEventListener('click', () => runFlagAction('delete'));

  const unsubSettings = onSharedSettingsChange((patch) => {
    if (patch && ('emailAddress' in patch || 'emailAppPassword' in patch)) {
      loadLabels();
      loadFolder(currentFolder);
    }
  });

  const stopHandoff = startFlowHandoffListener('mailflow', async (payload) => {
    if (payload?.kind === 'open-message' && payload?.uid) {
      if (currentFolder !== 'INBOX') {
        currentFolder = 'INBOX';
        currentFolderLabel = 'Inbox';
        if (listTitleEl) listTitleEl.textContent = 'Inbox';
        await loadFolder('INBOX');
      }
      await openMessage(payload.uid);
    }
  });

  loadLabels();
  await loadFolder('INBOX');

  return {
    onActivate() {
      updateAccountPill();
    },
    cleanup() {
      stopHandoff?.();
      unsubSettings?.();
      document.removeEventListener('click', onDocClick);
    },
  };
}
