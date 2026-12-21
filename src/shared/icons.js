import 'material-symbols/rounded.css';

const MATERIAL_MAP = {
  'align-vertical-justify-center': 'vertical_align_center',
  'align-vertical-justify-end': 'vertical_align_bottom',
  'align-vertical-justify-start': 'vertical_align_top',
  archive: 'archive',
  'arrow-down-a-z': 'sort_by_alpha',
  'arrow-down-to-line': 'vertical_align_bottom',
  'arrow-left': 'arrow_back',
  'arrow-left-right': 'swap_horiz',
  'arrow-right': 'arrow_forward',
  'arrow-up-down': 'swap_vert',
  'arrow-up-right': 'north_east',
  'arrow-up-to-line': 'vertical_align_top',
  bell: 'notifications',
  'between-horizontal-end': 'add_row_below',
  'between-horizontal-start': 'add_row_above',
  'between-vertical-end': 'add_column_right',
  'between-vertical-start': 'add_column_left',
  bold: 'format_bold',
  book: 'menu_book',
  'bookmark-plus': 'bookmark_add',
  box: 'deployed_code',
  'box-select': 'select',
  'bring-to-front': 'flip_to_front',
  calendar: 'calendar_today',
  captions: 'subtitles',
  check: 'check',
  'check-square': 'check_box',
  'chevron-down': 'keyboard_arrow_down',
  'chevron-left': 'chevron_left',
  'chevron-right': 'chevron_right',
  'chevron-up': 'keyboard_arrow_up',
  circle: 'circle',
  'clipboard-copy': 'content_copy',
  'clipboard-list': 'assignment',
  'clipboard-paste': 'content_paste',
  clock: 'schedule',
  cloud: 'cloud',
  code: 'code',
  'columns-2': 'view_column_2',
  'columns-3': 'view_column',
  copy: 'content_copy',
  'copy-plus': 'library_add',
  database: 'database',
  diamond: 'diamond',
  'ellipsis-vertical': 'more_vert',
  eraser: 'ink_eraser',
  expand: 'open_in_full',
  'external-link': 'open_in_new',
  eye: 'visibility',
  'eye-off': 'visibility_off',
  'file-down': 'file_save',
  'file-plus': 'note_add',
  'file-text': 'description',
  'file-x': 'close',
  flag: 'flag',
  'fold-vertical': 'unfold_less',
  'folder-kanban': 'view_kanban',
  'folder-open': 'folder_open',
  'folder-search': 'folder_eye',
  forward: 'forward',
  frame: 'crop_free',
  'grid-2x2': 'grid_view',
  'grip-vertical': 'drag_indicator',
  group: 'workspaces',
  hand: 'pan_tool',
  hash: 'tag',
  'heading-1': 'format_h1',
  'heading-2': 'format_h2',
  hexagon: 'hexagon',
  highlighter: 'ink_highlighter',
  image: 'image',
  inbox: 'inbox',
  'indent-decrease': 'format_indent_decrease',
  'indent-increase': 'format_indent_increase',
  italic: 'format_italic',
  kanban: 'view_kanban',
  'layers-arrow-down': 'move_down',
  'layers-arrow-up': 'move_up',
  'layout-dashboard': 'dashboard',
  'layout-template': 'web',
  link: 'link',
  'link-2': 'link',
  list: 'format_list_bulleted',
  'list-ordered': 'format_list_numbered',
  'list-todo': 'checklist',
  lock: 'lock',
  mail: 'mail',
  'mail-open': 'drafts',
  'maximize-2': 'open_in_full',
  'message-square': 'chat_bubble',
  'minimize-2': 'close_fullscreen',
  minus: 'remove',
  monitor: 'desktop_windows',
  moon: 'dark_mode',
  'paint-bucket': 'format_color_fill',
  paintbrush: 'brush',
  'panel-left': 'left_panel_open',
  'panel-right': 'right_panel_open',
  paperclip: 'attach_file',
  'pen-tool': 'draw',
  pencil: 'edit',
  'picture-in-picture-2': 'picture_in_picture_alt',
  pin: 'keep',
  'pin-off': 'keep_off',
  plus: 'add',
  power: 'power_settings_new',
  printer: 'print',
  quote: 'format_quote',
  'redo-2': 'redo',
  'refresh-cw': 'refresh',
  'remove-formatting': 'format_clear',
  repeat: 'repeat',
  reply: 'reply',
  'rotate-ccw': 'undo',
  'rotate-cw': 'redo',
  'rows-3': 'table_rows',
  save: 'save',
  'scan-eye': 'visibility',
  scissors: 'content_cut',
  search: 'search',
  send: 'send',
  'send-to-back': 'flip_to_back',
  settings: 'settings',
  'shape-exclude': 'difference',
  'shape-intersect': 'join_inner',
  'shape-subtract': 'join_left',
  'shape-union': 'join',
  'shape-unmerge': 'call_split',
  shapes: 'shapes',
  shrink: 'close_fullscreen',
  'sliders-horizontal': 'tune',
  sparkles: 'stars',
  'spell-check': 'spellcheck',
  square: 'crop_square',
  'square-arrow-down-left-enter': 'transit_enterexit',
  'square-code': 'code_blocks',
  star: 'star',
  'sticky-note': 'sticky_note_2',
  strikethrough: 'format_strikethrough',
  subscript: 'subscript',
  sun: 'light_mode',
  superscript: 'superscript',
  table: 'table',
  'table-cells-merge': 'cell_merge',
  'table-cells-split': 'splitscreen',
  tag: 'label',
  'text-align-center': 'format_align_center',
  'text-align-end': 'format_align_right',
  'text-align-justify': 'format_align_justify',
  'text-align-start': 'format_align_left',
  'trash-2': 'delete',
  triangle: 'change_history',
  type: 'title',
  underline: 'format_underlined',
  'undo-2': 'undo',
  ungroup: 'ungroup',
  unlock: 'lock_open',
  upload: 'upload',
  x: 'close',
};

function toMaterialName(lucideName) {
  const key = String(lucideName || '').trim().toLowerCase();
  if (MATERIAL_MAP[key]) return MATERIAL_MAP[key];
  return key.replace(/-/g, '_');
}

export function initIcons(root = document) {
  if (!root || typeof root.querySelectorAll !== 'function') return;
  const targets = root.querySelectorAll('[data-lucide]');
  targets.forEach((el) => {
    const rawName = el.getAttribute('data-lucide');
    const span = document.createElement('span');
    const extraClasses = (el.getAttribute('class') || '').trim();
    span.className = extraClasses
      ? `material-symbols-rounded ${extraClasses}`
      : 'material-symbols-rounded';
    span.setAttribute('aria-hidden', 'true');
    if (rawName) span.setAttribute('data-icon', rawName);
    if (el.id) span.id = el.id;
    span.textContent = toMaterialName(rawName);
    el.replaceWith(span);
  });
}

export function refreshIcons(root = document) {
  initIcons(root);
}

export function createIconPlaceholder(name, className = 'lucide-sm') {
  const el = document.createElement('span');
  el.setAttribute('data-lucide', name);
  el.className = className ? `material-symbols-rounded ${className}` : 'material-symbols-rounded';
  el.setAttribute('data-icon', name);
  el.setAttribute('aria-hidden', 'true');
  el.textContent = toMaterialName(name);
  return el;
}
