# FlowSuite

FlowSuite is a unified desktop productivity suite built with **Tauri v2**, **Vite**, and **Rust**, bringing documents, whiteboards, notes, tasks, and email together in a single workspace.

![FlowSuite Dashboard](docs/screenshots/FlowSuite_1.png)

## Apps Included

- **WordFlow** — Rich-text documents, Markdown, HTML, `.docx` import/export, starter templates, spellcheck & grammar checking (`harper-core`), and direct email sending/reading.

  ![WordFlow](docs/screenshots/WordFlow_1.png)

- **BoardFlow** — Infinite whiteboard canvas with shapes, sticky notes, frames, connectors, grid/minimap, PDF/print export, SVG/PNG export, and native `.bof` files (JSON-based, also compatible with `.board` and `.json`).

  ![BoardFlow](docs/screenshots/BoardFlow_1.png)

- **NoteFlow** — Quick cards, checklists, reminders, internal links, password-locked notebooks (PBKDF2-SHA256 + AES-GCM), and optional mobile companion sync (`mobile/`).

  ![NoteFlow](docs/screenshots/NoteFlow_1.png)

- **TaskFlow** — Project management with Kanban boards, checklists, due-date reminders, calendar view, and linked FlowSuite documents.

  ![TaskFlow](docs/screenshots/TaskFlow_1.png)

- **MailFlow** — Gmail IMAP/SMTP inbox & reader with labels, attachments, rich-text email signatures, internal contacts, unread badge polling (configurable interval), and WordFlow read-only viewing.

## Workspace Features

- **Unified Dashboard & Quick Switcher (`Ctrl+K`)** — Switch between apps, open recent files/notes/tasks, or launch from templates.
- **Light & Dark Themes** — Minimalist warm-stone light mode and neutral dark mode with instant theme switching.
- **Weather Widget** — Optional Open-Meteo current weather and 7-day forecast in the dashboard header.
- **Portable or AppData Settings** — Reads and writes `settings.json` next to the executable if writable, falling back to the OS app config directory (`%APPDATA%\com.flowsuite.app` on Windows).
- **Single-Instance & File Associations** — Opening a `.bof` or WordFlow document focuses the running FlowSuite window and opens the file directly.

## Tech Stack

- **Frontend:** Vanilla ES Modules, Vite 6, Lucide & Material Symbols Rounded icons, Inter variable font, `docx`, `mammoth`, `marked`, `turndown`, `dompurify`
- **Backend (Rust / Tauri v2):** `tauri`, `tauri-plugin-dialog`, `tauri-plugin-fs`, `tauri-plugin-single-instance`, `harper-core`, `lettre` (SMTP), `imap` + `mail-parser`, `font-kit`

## Development & Build

### Prerequisites

- **Node.js** (npm)
- **Rust** toolchain (`cargo`)
- On Windows: **Visual Studio Build Tools** (Desktop development with C++) and **WebView2**

### Install & Run

```bash
npm install
npm run tauri dev
```

### Build Release Executable

```bash
npm run tauri build
```

For a standalone executable without generating installers:

```bash
npm run tauri -- build --no-bundle
```

The release binary is output to `.cargo-target/release/flowsuite.exe` (or `src-tauri/target/release/flowsuite.exe` depending on your Cargo configuration).

## Mobile Companion (NoteFlow)

See [mobile/README.md](mobile/README.md) for running the optional NoteFlow mobile web companion server.

## Configuration & Privacy

- `settings.json` is git-ignored so personal preferences, save paths, and email credentials stay local.
- Copy `src/.env.example` to `src/.env` (git-ignored) if you use optional NoteFlow remote sync endpoints.
- Copy `mobile/docker-compose.yml.example` and `mobile/deploy/noteflow-mobile.service.example` to their non-`.example` counterparts (git-ignored) before deploying the mobile companion server.
- Notebook locks store only a random salt and an AES-GCM verifier derived via PBKDF2-SHA256—plaintext passwords are never saved.
