export function wrapEmailSandboxHtml(html) {
  return [
    '<!doctype html><html><head><meta charset="utf-8" />',
    '<base target="_blank" />',
    '<style>',
    'body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:14px;line-height:1.55;color:#1e293b;margin:16px;word-break:break-word;}',
    'img{max-width:100%;height:auto;}',
    'a{color:#2563eb;}',
    '</style></head>',
    `<body>${html || ''}</body></html>`,
  ].join('');
}
