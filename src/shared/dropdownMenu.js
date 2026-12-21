import { createIconPlaceholder } from './icons.js';

let activeCloseFn = null;
let listenersBound = false;

function ensureGlobalListeners() {
  if (listenersBound) return;
  listenersBound = true;
  document.addEventListener('click', () => {
    if (activeCloseFn) {
      const fn = activeCloseFn;
      activeCloseFn = null;
      fn();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeCloseFn) {
      const fn = activeCloseFn;
      activeCloseFn = null;
      fn();
    }
  });
}

/**
 * Creates a reusable 3-dot dropdown menu using FlowSuite's shared icon & theme system.
 */
export function createDropdownMenu({
  title = 'Options',
  ariaLabel = 'More options',
  triggerIcon = 'ellipsis-vertical',
  align = 'right',
  items = [],
} = {}) {
  ensureGlobalListeners();

  const wrap = document.createElement('div');
  wrap.className = 'flow-dropdown-wrap';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'flow-dropdown-trigger';
  trigger.title = title;
  trigger.setAttribute('aria-label', ariaLabel);
  trigger.setAttribute('aria-haspopup', 'menu');
  trigger.setAttribute('aria-expanded', 'false');
  trigger.appendChild(createIconPlaceholder(triggerIcon, 'lucide-xs'));

  const popover = document.createElement('div');
  popover.className = `flow-dropdown-popover${align === 'left' ? ' is-left' : ''}`;
  popover.setAttribute('role', 'menu');

  function close() {
    wrap.classList.remove('is-open');
    popover.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
    if (activeCloseFn === close) activeCloseFn = null;
  }

  function open() {
    if (activeCloseFn && activeCloseFn !== close) {
      activeCloseFn();
    }
    wrap.classList.add('is-open');
    popover.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
    activeCloseFn = close;
  }

  items.forEach((item) => {
    if (!item) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `flow-dropdown-item${item.danger ? ' is-danger' : ''}`;
    btn.setAttribute('role', 'menuitem');
    if (item.icon) {
      btn.appendChild(createIconPlaceholder(item.icon, 'lucide-xs'));
    }
    const labelSpan = document.createElement('span');
    labelSpan.textContent = item.label || '';
    btn.appendChild(labelSpan);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
      item.onClick?.(e);
    });
    popover.appendChild(btn);
  });

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (popover.classList.contains('is-open')) {
      close();
    } else {
      open();
    }
  });

  wrap.append(trigger, popover);
  return { wrap, trigger, popover, open, close };
}
