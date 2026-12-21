const STYLE_ID = 'cs-rs-css';

const RS_CSS = [
  ':where([data-theme="dark"] .cs-rs,[data-chart-theme="dark"] .cs-rs,.cs-rs[data-theme="dark"]){' +
    '--cs-bg:#0b0f14;--cs-surface:#111827;--cs-surface-2:#1e293b;' +
    '--cs-grid:#1e293b;--cs-axis:#475569;--cs-text:#f1f5f9;--cs-text-muted:#94a3b8;' +
    '--cs-series-1:#38bdf8;--cs-selection:#38bdf833}',
  '.cs-rs{display:flex;flex-direction:column;gap:4px;margin-top:8px;user-select:none;touch-action:none}',
  '.cs-rs-track{position:relative;border:1px solid var(--cs-grid,#e2e8f0);border-radius:5px;' +
    'background:var(--cs-surface,#f8fafc);cursor:crosshair;overflow:visible}',
  '.cs-rs-svg{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;border-radius:4px}',
  '.cs-rs-curtain{position:absolute;top:0;bottom:0;background:var(--cs-surface-2,#e5e9ee);' +
    'opacity:.68;pointer-events:none}',
  '.cs-rs-left{left:0;border-radius:4px 0 0 4px}',
  '.cs-rs-right{right:0;border-radius:0 4px 4px 0}',
  '.cs-rs-win{position:absolute;top:-1px;bottom:-1px;border-top:1.5px solid var(--cs-series-1,#13acf0);' +
    'border-bottom:1.5px solid var(--cs-series-1,#13acf0);' +
    'background:var(--cs-selection,rgba(19,172,240,.14));box-sizing:border-box}',
  '.cs-rs-win.is-pan{cursor:grab}',
  '.cs-rs.is-dragging .cs-rs-win.is-pan{cursor:grabbing}',
  '.cs-rs-handle{position:absolute;top:50%;transform:translate(-50%,-50%);width:12px;height:26px;padding:0;' +
    'border:1.5px solid var(--cs-series-1,#13acf0);border-radius:3px;background:var(--cs-bg,#fff);' +
    'cursor:ew-resize;display:flex;align-items:center;justify-content:center;' +
    'box-shadow:0 1px 2px rgba(15,23,42,.16);z-index:2}',
  '.cs-rs-handle:focus-visible{outline:2px solid var(--cs-series-1,#13acf0);outline-offset:1px}',
  '.cs-rs-grip{width:2px;height:10px;border-left:1px solid var(--cs-axis,#94a3b8);' +
    'border-right:1px solid var(--cs-axis,#94a3b8)}',
  '.cs-rs-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11px;' +
    'font-variant-numeric:tabular-nums;color:var(--cs-text-muted,#64748b)}',
  '.cs-rs-bounds{font-weight:500;color:var(--cs-text,#0f172a)}',
  '.cs-rs-reset{border:1px solid var(--cs-grid,#e2e8f0);background:var(--cs-bg,#fff);' +
    'color:var(--cs-text,#0f172a);border-radius:4px;padding:1px 7px;font:inherit;cursor:pointer}',
  '.cs-rs-reset:hover{border-color:var(--cs-series-1,#13acf0)}'
].join('');

export function ensureRangeSliderStyles(host: Element): void {
  const root = host.getRootNode();
  const doc = host.ownerDocument;
  const target = root instanceof ShadowRoot ? root : doc.head;
  if (!target) return;
  const hit = root instanceof ShadowRoot ? root.querySelector(`#${STYLE_ID}`) : doc.getElementById(STYLE_ID);
  if (hit) return;
  const s = doc.createElement('style');
  s.id = STYLE_ID;
  s.textContent = RS_CSS;
  target.appendChild(s);
}
