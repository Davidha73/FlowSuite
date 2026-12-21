import mailflowIcon from '../../assets/icons/mf icon 512x512.png';

export const VIEW_HTML = `<div class="app-mail-shell">
  <header class="mf-topbar" role="banner">
    <div class="mf-brand">
      <img class="mf-brand-mark" src="${mailflowIcon}" alt="" aria-hidden="true" />
      <span class="mf-brand-name">MailFlow</span>
      <button type="button" class="mf-icon-btn" id="mf-btn-switch-flowsuite" title="Switch to FlowSuite" aria-label="Switch to FlowSuite">
        <i data-lucide="square-arrow-down-left-enter" class="lucide-sm"></i>
      </button>
      <button type="button" class="mf-icon-btn" id="mf-btn-settings" title="Email Settings" aria-label="Open Email Settings">
        <i data-lucide="ellipsis-vertical" class="lucide-sm"></i>
      </button>
      <button type="button" class="mf-icon-btn" id="mf-btn-toggle-sidebar" title="Toggle Folders Sidebar" aria-label="Toggle Folders Sidebar">
        <i data-lucide="panel-left" class="lucide-sm"></i>
      </button>
      <button type="button" class="mf-icon-btn danger-hover" id="mf-btn-close-app" title="Close MailFlow" aria-label="Close MailFlow">
        <i data-lucide="power" class="lucide-sm"></i>
      </button>
    </div>

    <div class="mf-search-wrap">
      <i data-lucide="search" class="lucide-xs mf-search-icon"></i>
      <input type="search" id="mf-search-input" class="mf-search-input" placeholder="Search loaded emails…" aria-label="Search emails" />
    </div>

    <div class="mf-topbar-actions">
      <button type="button" class="mf-primary-btn" id="mf-btn-compose" title="Compose New Email in WordFlow">
        <i data-lucide="pencil" class="lucide-xs"></i>
        <span>New Email</span>
      </button>
      <button type="button" class="mf-icon-btn" id="mf-btn-refresh" title="Refresh Folder" aria-label="Refresh Folder">
        <i data-lucide="refresh-cw" class="lucide-sm"></i>
      </button>
      <button type="button" class="mf-icon-btn" id="mf-btn-toggle-preview" title="Hide Preview" aria-label="Hide Preview" aria-pressed="false">
        <i data-lucide="panel-right" class="lucide-sm"></i>
      </button>
    </div>
  </header>

  <div class="mf-workspace">
    <aside class="mf-sidebar" aria-label="Mail folders">
      <div class="mf-sidebar-scroll">
        <nav class="mf-folder-list" id="mf-folder-list">
          <button type="button" class="mf-folder-btn is-active" data-folder="INBOX">
            <i data-lucide="inbox" class="lucide-xs"></i>
            <span>Inbox</span>
          </button>
          <button type="button" class="mf-folder-btn" data-folder="[Gmail]/Starred">
            <i data-lucide="star" class="lucide-xs"></i>
            <span>Starred</span>
          </button>
          <button type="button" class="mf-folder-btn" data-folder="[Gmail]/Sent Mail">
            <i data-lucide="send" class="lucide-xs"></i>
            <span>Sent</span>
          </button>
          <button type="button" class="mf-folder-btn" data-folder="[Gmail]/All Mail">
            <i data-lucide="archive" class="lucide-xs"></i>
            <span>All Mail</span>
          </button>
          <button type="button" class="mf-folder-btn" data-folder="[Gmail]/Trash">
            <i data-lucide="trash-2" class="lucide-xs"></i>
            <span>Trash</span>
          </button>
        </nav>

        <div class="mf-labels-section is-hidden" id="mf-labels-section">
          <div class="mf-sidebar-section-title">Labels</div>
          <nav class="mf-folder-list" id="mf-labels-list" aria-label="Gmail labels"></nav>
        </div>
      </div>
      <div class="mf-account-pill" id="mf-account-pill">Not configured</div>
    </aside>

    <section class="mf-list-pane" aria-label="Messages">
      <div class="mf-list-header">
        <span class="mf-list-title" id="mf-list-title">Inbox</span>
        <div class="mf-list-meta">
          <button type="button" class="mf-empty-trash-btn is-hidden" id="mf-btn-empty-trash" title="Permanently delete all messages in Trash">Empty Trash</button>
          <span class="mf-sync-status" id="mf-sync-status"></span>
          <span class="mf-list-count" id="mf-list-count"></span>
        </div>
      </div>
      <div class="mf-progress-track" id="mf-progress-track" aria-hidden="true">
        <div class="mf-progress-bar"></div>
      </div>
      <div class="mf-message-list" id="mf-message-list"></div>
    </section>

    <main class="mf-reader-pane" aria-label="Message content">
      <div class="mf-reader-empty" id="mf-reader-empty">
        <i data-lucide="mail" class="mf-empty-icon"></i>
        <p class="mf-empty-text" id="mf-empty-text">Select a message to read</p>
      </div>

      <div class="mf-reader-content is-hidden" id="mf-reader-content">
        <div class="mf-reader-toolbar">
          <div class="mf-reader-actions">
            <button type="button" class="mf-action-btn" id="mf-btn-reply" title="Reply in WordFlow">
              <i data-lucide="reply" class="lucide-xs"></i>
              <span>Reply</span>
            </button>
            <button type="button" class="mf-action-btn" id="mf-btn-forward" title="Forward in WordFlow">
              <i data-lucide="forward" class="lucide-xs"></i>
              <span>Forward</span>
            </button>
            <button type="button" class="mf-action-btn" id="mf-btn-toggle-read" title="Mark Read / Unread">
              <i data-lucide="mail-open" class="lucide-xs"></i>
              <span id="mf-read-label">Mark Unread</span>
            </button>
            <button type="button" class="mf-action-btn" id="mf-btn-toggle-star" title="Star / Unstar">
              <i data-lucide="star" class="lucide-xs"></i>
              <span id="mf-star-label">Star</span>
            </button>
            <div class="mf-label-menu-wrap" id="mf-label-menu-wrap">
              <button type="button" class="mf-action-btn" id="mf-btn-labels" title="Add or Remove Labels" aria-haspopup="dialog" aria-expanded="false">
                <i data-lucide="tag" class="lucide-xs"></i>
                <span>Labels</span>
                <i data-lucide="chevron-down" class="lucide-xs"></i>
              </button>
              <div class="mf-label-popover" id="mf-label-popover" role="dialog" aria-label="Manage labels">
                <div class="mf-label-options" id="mf-label-options"></div>
                <div class="mf-label-create-row">
                  <input type="text" class="mf-label-create-input" id="mf-new-label-input" placeholder="New label…" aria-label="New label name" />
                  <button type="button" class="mf-label-create-btn" id="mf-btn-add-label">Add</button>
                </div>
              </div>
            </div>
            <button type="button" class="mf-action-btn is-danger" id="mf-btn-delete" title="Move to Trash">
              <i data-lucide="trash-2" class="lucide-xs"></i>
              <span>Delete</span>
            </button>
          </div>
        </div>

        <div class="mf-reader-meta">
          <h1 class="mf-reader-subject" id="mf-reader-subject"></h1>
          <div class="mf-reader-meta-row">
            <span class="mf-reader-from" id="mf-reader-from"></span>
            <span class="mf-reader-date" id="mf-reader-date"></span>
          </div>
          <div class="mf-reader-to" id="mf-reader-to"></div>
          <div class="mf-label-pills" id="mf-reader-labels"></div>
          <div class="mf-reader-attachments" id="mf-reader-attachments"></div>
        </div>

        <div class="mf-reader-body-wrap">
          <iframe
            id="mf-reader-frame"
            class="mf-reader-frame"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            title="Email content"
          ></iframe>
          <pre id="mf-reader-text" class="mf-reader-text is-hidden"></pre>
        </div>
      </div>
    </main>
  </div>
</div>`;
