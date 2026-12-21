const STYLE_ID = 'cs-scatter-css';

const SCATTER_CSS = [
  ':where([data-theme="dark"] .cs-scatter-chart){' +
    '--cs-bg:#0b0f14;--cs-surface:#111827;--cs-grid:#1e293b;' +
    '--cs-axis:#475569;--cs-text:#f1f5f9;--cs-text-muted:#94a3b8}',
  '.cs-scatter-chart,.cs-sc-tip{display:flex;flex-direction:column}',
  '.cs-scatter-chart{gap:8px;font-variant-numeric:tabular-nums}',
  '.cs-sc-keys,.cs-sc-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:12px}',
  '.cs-sc-key,.cs-sc-leg-btn{display:inline-flex;align-items:center;gap:6px;color:var(--cs-text,#0f172a)}',
  '.cs-sc-leg-btn{background:none;border:none;padding:1px 4px;border-radius:4px;' +
    'font:inherit;cursor:pointer;transition:opacity 140ms ease}',
  '.cs-sc-leg-btn.is-active{font-weight:600;background:var(--cs-surface,#f8fafc)}',
  '.cs-sc-leg-btn.is-dim{opacity:.42}',
  '.cs-sc-qbox{width:11px;height:11px;border-radius:2px;border:1px solid var(--cs-good,#10b981)}',
  '.cs-sc-fline{width:14px;height:2px;border-radius:1px}',
  '.cs-sc-pline{width:18px;border-top:2px dotted var(--cs-text,#0f172a)}',
  '.cs-sc-tline{width:18px}',
  '.cs-sc-dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto}',
  '.cs-sc-frame,.cs-sc-plot{position:relative;width:100%}',
  '.cs-sc-frame{box-sizing:border-box}',
  '.cs-sc-plot{height:100%}',
  '.cs-sc-quad,.cs-sc-gh,.cs-sc-gv,.cs-sc-svg,.cs-sc-labels,.cs-sc-ay,.cs-sc-ax,' +
    '.cs-sc-lbl,.cs-sc-ty,.cs-sc-tx,.cs-sc-xlabel,.cs-sc-ylabel{position:absolute}',
  '.cs-sc-quad,.cs-sc-gh,.cs-sc-gv,.cs-sc-labels,.cs-sc-ay,.cs-sc-ax{pointer-events:none}',
  '.cs-sc-gh,.cs-sc-ax{left:0;right:0}',
  '.cs-sc-gv,.cs-sc-ay{top:0;bottom:0}',
  '.cs-sc-quad{box-sizing:border-box}',
  '.cs-sc-quad.is-solid{border:1px solid}',
  '.cs-sc-quad.is-dashed{border:1.5px dashed}',
  '.cs-sc-quad-bg{position:absolute;inset:0}',
  '.cs-sc-quad-lbl{position:absolute;display:flex;flex-direction:column;gap:1px;' +
    'white-space:nowrap;font-size:10.5px;line-height:1.25}',
  '.cs-sc-quad-lbl.pos-inside-top{top:5px;left:8px}',
  '.cs-sc-quad-lbl.pos-inside-top-right{top:5px;right:8px;text-align:right}',
  '.cs-sc-quad-lbl.pos-outside-top{left:0;bottom:calc(100% + 4px)}',
  '.cs-sc-quad-title{font-weight:600}',
  '.cs-sc-quad-sub{color:var(--cs-text-muted,#64748b);font-size:10px}',
  '.cs-sc-gh{border-top:1px solid var(--cs-grid,#e2e8f0);opacity:.8}',
  '.cs-sc-gh.is-dash{border-top-style:dashed}',
  '.cs-sc-gv{border-left:1px dashed var(--cs-grid,#e2e8f0);opacity:.7}',
  '.cs-sc-svg,.cs-sc-labels{inset:0}',
  '.cs-sc-svg{width:100%;height:100%;overflow:visible;outline:none;user-select:none}',
  '.cs-sc-pt{cursor:pointer;transition:fill-opacity 140ms ease,stroke-opacity 140ms ease;outline:none}',
  '.cs-sc-pt:focus-visible{stroke:var(--cs-text,#0f172a);stroke-width:2.2}',
  '.cs-sc-lbl,.cs-sc-ty,.cs-sc-tx,.cs-sc-xlabel,.cs-sc-ylabel{white-space:nowrap}',
  '.cs-sc-ty,.cs-sc-tx,.cs-sc-xlabel,.cs-sc-ylabel,.cs-sc-empty{color:var(--cs-text-muted,#64748b)}',
  '.cs-sc-ty,.cs-sc-tx{font-size:11px}',
  '.cs-sc-xlabel,.cs-sc-ylabel{font-size:11.5px;font-weight:500}',
  '.cs-sc-lbl{font-size:10.5px;color:var(--cs-text,#0f172a);transition:opacity 140ms ease}',
  '.cs-sc-lbl.pos-r{transform:translate(8px,-50%)}',
  '.cs-sc-lbl.pos-l{transform:translate(calc(-100% - 8px),-50%)}',
  '.cs-sc-lbl.pos-t{transform:translate(-50%,calc(-100% - 7px))}',
  '.cs-sc-lbl.pos-b{transform:translate(-50%,8px)}',
  '.cs-sc-lbl.pos-tl{transform:translate(calc(-100% - 6px),calc(-100% - 5px))}',
  '.cs-sc-lbl.pos-tr{transform:translate(7px,calc(-100% - 5px))}',
  '.cs-sc-lbl.pos-bl{transform:translate(calc(-100% - 6px),6px)}',
  '.cs-sc-lbl.pos-br{transform:translate(7px,6px)}',
  '.cs-sc-lbl.is-dim{opacity:.25}',
  '.cs-sc-lbl.is-pinned{font-weight:600}',
  '.cs-sc-lbl.is-active{font-weight:700}',
  '.cs-sc-ay{right:100%}',
  '.cs-sc-ty{right:8px;transform:translateY(-50%)}',
  '.cs-sc-ax{top:100%;border-top:1px solid var(--cs-axis,#94a3b8)}',
  '.cs-sc-tx{top:5px;transform:translateX(-50%)}',
  '.cs-sc-xlabel{left:50%;top:22px;transform:translateX(-50%)}',
  '.cs-sc-ylabel{left:6px;top:50%;transform:translateY(-50%) rotate(-90deg);transform-origin:left center}',
  '.cs-sc-empty{display:flex;align-items:center;justify-content:center}',
  '.cs-sc-tip{position:fixed;z-index:9999;pointer-events:none;background:var(--cs-tooltip-bg,#1b1b1b);' +
    'color:var(--cs-tooltip-fg,#f8fafc);border:1px solid var(--cs-tooltip-border,#333);' +
    'border-radius:var(--cs-radius,8px);padding:8px 10px;font-size:12px;line-height:1.4;min-width:170px;gap:4px}',
  '.cs-sc-tip-head{display:flex;align-items:center;gap:6px;margin-bottom:2px}',
  '.cs-sc-tip-row{display:flex;justify-content:space-between;gap:14px;font-size:12px}'
].join('');

export function ensureScatterStyles(host: Element): void {
  const root = host.getRootNode();
  const doc = host.ownerDocument;
  const container = root instanceof ShadowRoot ? root : doc.head;
  if (!container) return;
  const existing = root instanceof ShadowRoot ? root.querySelector(`#${STYLE_ID}`) : doc.getElementById(STYLE_ID);
  if (existing) return;
  const style = doc.createElement('style');
  style.id = STYLE_ID;
  style.textContent = SCATTER_CSS;
  container.appendChild(style);
}
