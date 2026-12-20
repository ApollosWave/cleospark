export const TIP_THEME_VARS: readonly string[] = /*#__PURE__*/ (() =>
  'tooltip-bg tooltip-fg tooltip-border text text-muted good poor warn surface grid radius font'
    .split(' ')
    .map((k) => `--cs-${k}`))();

export function syncPortalTheme(portalEl: HTMLElement, hostEl: Element | null | undefined): void {
  const root = hostEl && (hostEl.querySelector('.cs-root') || hostEl.closest('.cs-root') || hostEl);
  let dark = false;
  for (const attr of ['data-theme', 'data-chart-theme']) {
    const hit = root && root.closest(`[${attr}]`);
    const val = hit && hit.getAttribute(attr);
    if (val) {
      portalEl.setAttribute(attr, val);
      if (val === 'dark') dark = true;
    } else {
      portalEl.removeAttribute(attr);
    }
  }
  const cs = root && typeof getComputedStyle === 'function' ? getComputedStyle(root) : null;
  const fb = dark ? ['#111827', '#f1f5f9', '#334155'] : ['#1b1b1b', '#f8fafc', '#333'];
  const st = portalEl.style;
  TIP_THEME_VARS.forEach((name, i) => {
    const val = (cs ? cs.getPropertyValue(name).trim() : '') || (i < 3 ? fb[i] : '');
    if (val) st.setProperty(name, val);
    else st.removeProperty(name);
  });
  if (cs && cs.fontFamily) st.fontFamily = cs.fontFamily;
}
