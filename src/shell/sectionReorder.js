export function initSectionReorder({
  containerSelector = '.recent-docs-card',
  sectionSelector = '[data-dash-section]',
  handleSelector = '.dash-section-drag-handle',
  initialOrder = null,
  onOrderChange = null,
} = {}) {
  const container = document.querySelector(containerSelector);
  if (!container) return;

  const getSections = () => Array.from(container.querySelectorAll(`:scope > ${sectionSelector}`));

  const savedOrder = Array.isArray(initialOrder)
    ? initialOrder.filter((id) => typeof id === 'string' && id)
    : null;
  if (savedOrder?.length) {
    const byId = new Map(getSections().map((el) => [el.dataset.dashSection, el]));
    const ordered = [];
    for (const id of savedOrder) {
      const el = byId.get(id);
      if (el) {
        ordered.push(el);
        byId.delete(id);
      }
    }
    for (const el of byId.values()) {
      ordered.push(el);
    }
    ordered.forEach((el) => container.appendChild(el));
  }

  let activeSection = null;
  let activeHandle = null;
  let activePointerId = null;

  const persistOrder = () => {
    const order = getSections()
      .map((el) => el.dataset.dashSection)
      .filter(Boolean);
    onOrderChange?.(order);
  };

  const endDrag = () => {
    if (!activeSection) return;
    if (activeHandle && activePointerId !== null) {
      try {
        activeHandle.releasePointerCapture(activePointerId);
      } catch {
        // Ignore if capture was already released
      }
    }
    activeSection.classList.remove('is-section-dragging');
    container.classList.remove('is-reordering-sections');
    activeSection = null;
    activeHandle = null;
    activePointerId = null;
    persistOrder();
  };

  const handlePointerMove = (event) => {
    if (!activeSection || event.pointerId !== activePointerId) return;
    const pointerY = event.clientY;
    const visibleSections = getSections().filter((el) => !el.hidden);
    const draggedIndex = visibleSections.indexOf(activeSection);
    if (draggedIndex === -1) return;

    for (let i = 0; i < visibleSections.length; i += 1) {
      const candidate = visibleSections[i];
      if (candidate === activeSection) continue;
      const rect = candidate.getBoundingClientRect();
      const midY = rect.top + rect.height / 2;

      if (i < draggedIndex && pointerY < midY) {
        container.insertBefore(activeSection, candidate);
        break;
      }
      if (i > draggedIndex && pointerY > midY) {
        container.insertBefore(activeSection, candidate.nextElementSibling);
        break;
      }
    }
  };

  container.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest(handleSelector);
    if (!handle || !container.contains(handle)) return;
    if (event.button !== 0) return;

    const section = handle.closest(sectionSelector);
    if (!section || section.parentElement !== container) return;

    event.preventDefault();
    event.stopPropagation();

    activeSection = section;
    activeHandle = handle;
    activePointerId = event.pointerId;

    section.classList.add('is-section-dragging');
    container.classList.add('is-reordering-sections');

    try {
      handle.setPointerCapture(event.pointerId);
    } catch {
      // Ignore capture errors
    }
  });

  window.addEventListener('pointermove', handlePointerMove);
  window.addEventListener('pointerup', (event) => {
    if (event.pointerId === activePointerId) endDrag();
  });
  window.addEventListener('pointercancel', (event) => {
    if (event.pointerId === activePointerId) endDrag();
  });
}
