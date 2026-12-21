## [2026-12-13 v36]
<!-- CRITICAL: Keep this file under 200 words. Condense history ruthlessly. -->
- **Suite Principle:** Shell and all 5 apps must share the same `src/shared/` functions, variable names, settings, menus, modals, and UI/UX—only keep code app-specific when strictly unique to that app's domain.
- **Status:**
  - Logged Calendar & Contacts roadmap idea (no code changed).
  - Prior v35–v30: drag-reorderable Dashboard sections (`dashboardSectionOrder`), collapsible with unified headings and persisted state.
  - Prior v29–v25: async `confirmBeforeClose`; BoardFlow minimap gradients; `applyFillIndicator`; WordFlow gradient angles; `src/shared/{editorBase.css,printBase.css}`.
- **Files Changed:**
  - `memory.md`
- **Next Objectives:**
  - **TaskFlow upgrades:** dependencies, recurring tasks, WIP limits/swimlanes, time tracking, templates, saved filters, batch actions, analytics.
  - **Shared Vector / Basic CAD (`src/shared/`):** vector paths, snap grids, dimension lines, locked background layers (CADFlow seed).
  - **Calendar & Contacts hub (e.g. TimeFlow / PlanFlow / DateFlow):** promote TaskFlow's calendar into a shared app with Google sync, contacts, and a toggleable date-based file timeline (doc created/edited activity).
  - Continue suite-wide unification: table toolbar/handles, overlay vs. drawer settings, remaining app-specific UI/CSS.
