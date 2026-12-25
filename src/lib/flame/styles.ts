const STYLE_ID = 'cs-flame-css';
const MONO = 'ui-monospace,SFMono-Regular,Menlo,monospace';
const ELLIP = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap';
const LIGHT_TOKENS =
  '--cs-flame-root:#b4a7e8;--cs-flame-root-text:#1e1b4b;--cs-flame-bar:#dde3ec;' +
  '--cs-flame-bar-hover:#cbd5e1;--cs-flame-text:#0f172a;--cs-flame-border:#fff;--cs-flame-dim:.38;' +
  '--cs-flame-match-bg:#fde68a;--cs-flame-match-text:#451a03';
const DARK_TOKENS =
  '--cs-bg:#0b0f14;--cs-surface:#111827;--cs-grid:#1e293b;--cs-text:#f1f5f9;--cs-text-muted:#94a3b8;' +
  '--cs-series-1:#38bdf8;--cs-good:#34d399;--cs-poor:#e66060;--cs-flame-root:#5b4e96;' +
  '--cs-flame-root-text:#f1f5f9;--cs-flame-bar:#283344;--cs-flame-bar-hover:#36455c;' +
  '--cs-flame-text:#e2e8f0;--cs-flame-border:#0b0f14;--cs-flame-dim:.34;' +
  '--cs-flame-match-bg:#78350f;--cs-flame-match-text:#fef3c7';
const LIGHT_BASE =
  '--cs-bg:#fff;--cs-surface:#f8fafc;--cs-grid:#e2e8f0;--cs-text:#0f172a;--cs-text-muted:#64748b;' +
  '--cs-series-1:#13acf0;--cs-good:#078d4e;--cs-poor:#c93b3b;';
const BDR = '1px solid var(--cs-grid,#e2e8f0)';
const BG = 'var(--cs-bg,#fff)';
const SURF = 'var(--cs-surface,#f8fafc)';
const TXT = 'var(--cs-text,#0f172a)';
const MUT = 'var(--cs-text-muted,#64748b)';

export const FLAME_BASE_CSS =
  `:where(.cs-flame){${LIGHT_TOKENS}}` +
  ':where(:is([data-theme="dark"],[data-chart-theme="dark"]) .cs-flame,' +
  `.cs-flame:is([data-theme="dark"],[data-chart-theme="dark"])){${DARK_TOKENS}}` +
  `.cs-flame:is([data-theme="light"],[data-chart-theme="light"]){${LIGHT_BASE}${LIGHT_TOKENS}}` +
  `.cs-flame{display:flex;flex-direction:column;gap:8px;font-variant-numeric:tabular-nums;` +
  `color:${TXT};font-size:12px}` +
  '.cs-flame [hidden],.cs-fl-tip[hidden]{display:none!important}' +
  `.cs-fl-stage{position:relative;width:100%;overflow:hidden;background:${BG};border:${BDR};border-radius:4px}` +
  '.cs-fl-frame{position:absolute;box-sizing:border-box;margin:0;padding:0 5px;border:solid var(--cs-flame-border);' +
  `border-width:0 1px 1px 0;color:var(--cs-flame-text);font:11px/1 ${MONO};text-align:left;cursor:pointer;${ELLIP}}` +
  '.cs-fl-frame.is-root{color:var(--cs-flame-root-text);font-weight:600}' +
  '.cs-fl-frame:not(.is-root):hover{background:var(--cs-flame-bar-hover)!important}' +
  '.cs-fl-frame.is-root:hover{filter:brightness(.94)}' +
  '.cs-fl-frame.is-anc{opacity:.58}.cs-fl-frame.is-dim{opacity:var(--cs-flame-dim)}' +
  '.cs-fl-frame.is-match{background:var(--cs-flame-match-bg)!important;' +
  'color:var(--cs-flame-match-text)!important;font-weight:600;opacity:1}' +
  `.cs-fl-readout,.cs-fl-empty{display:flex;align-items:center;color:${MUT}}` +
  '.cs-fl-readout{justify-content:space-between;gap:12px;min-height:22px;font-size:11px;' +
  'overflow:hidden;white-space:nowrap}' +
  `.cs-fl-readout-main{${ELLIP}}.cs-fl-empty{justify-content:center;min-height:88px}`;

export const FLAME_UI_CSS =
  `.cs-fl-twrap,.cs-fl-tabs,.cs-fl-search,.cs-fl-reset{border:${BDR};border-radius:4px}` +
  '.cs-fl-twrap{overflow-x:auto}.cs-fl-table{width:100%;border-collapse:collapse}' +
  `.cs-fl-table th,.cs-fl-table td{padding:5px 8px;border-bottom:${BDR};text-align:left}` +
  `.cs-fl-table th,.cs-fl-sub,.cs-fl-sw-lbl,.cs-fl-tab{color:${MUT}}` +
  `.cs-fl-table th,.cs-fl-tabs,.cs-fl-table tbody tr:hover{background:${SURF}}` +
  '.cs-fl-table th,.cs-fl-sort,.cs-fl-sw-lbl,.cs-fl-tab.is-active{font-weight:600}' +
  '.cs-fl-table th,.cs-fl-num{white-space:nowrap}' +
  '.cs-fl-table tbody tr,.cs-fl-sort,.cs-fl-tab,.cs-fl-reset{cursor:pointer}' +
  '.cs-fl-table tbody tr:last-child td{border-bottom:0}' +
  '.cs-fl-sort,.cs-fl-tab{border:0;background:none;font:inherit}' +
  '.cs-fl-sort{padding:0;color:inherit}.cs-fl-num{text-align:right}' +
  `.cs-fl-fn{font:11px/1.3 ${MONO};max-width:420px;${ELLIP}}` +
  '.cs-fl-sub,.cs-fl-sw-lbl,.cs-fl-reset,.cs-fl-tip-loc,.cs-fl-tip-row{font-size:11px}' +
  '.cs-fl-sub{display:block;font-family:inherit}.cs-fl-sw-lbl{margin:2px 0}' +
  '.cs-fl-sw-mid,.cs-fl-bar-top,.cs-fl-tip-row{display:flex;justify-content:space-between}' +
  '.cs-fl-sw-mid,.cs-fl-tab,.cs-fl-search,.cs-fl-reset{padding:4px 8px}' +
  '.cs-fl-sw-mid{background:var(--cs-flame-root);color:var(--cs-flame-root-text);' +
  `font:600 11px/1.4 ${MONO};border-radius:4px;gap:12px}` +
  '.cs-fl-bar-top,.cs-fl-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}' +
  '.cs-fl-tabs{display:inline-flex;overflow:hidden}' +
  `.cs-fl-tab{border-right:${BDR}}.cs-fl-tab:last-child{border-right:0}` +
  `.cs-fl-tab.is-active,.cs-fl-search,.cs-fl-reset{background:${BG};color:${TXT}}` +
  '.cs-fl-search,.cs-fl-reset{font:inherit}.cs-fl-search{width:180px}' +
  ':is(.cs-fl-search,.cs-fl-tab,.cs-fl-reset,.cs-fl-frame,.cs-fl-table tbody tr):focus-visible{' +
  'outline:2px solid var(--cs-series-1,#13acf0);outline-offset:-1px;z-index:2}' +
  '.cs-fl-tip{position:fixed;z-index:9999;pointer-events:none;background:var(--cs-tooltip-bg,#1b1b1b);' +
  'color:var(--cs-tooltip-fg,#f8fafc);border:1px solid var(--cs-tooltip-border,#333);' +
  'border-radius:var(--cs-radius,8px);padding:8px 10px;font-size:12px;line-height:1.4;' +
  'min-width:190px;max-width:340px}' +
  '.cs-fl-tip:is([data-theme="dark"],[data-chart-theme="dark"]){' +
  '--cs-tooltip-bg:#111827;--cs-tooltip-fg:#f1f5f9;--cs-tooltip-border:#334155}' +
  `.cs-fl-tip-fn,.cs-fl-tip-loc{word-break:break-word}.cs-fl-tip-fn{font:600 11px/1.3 ${MONO}}` +
  '.cs-fl-tip-loc{opacity:.72;margin-bottom:4px}.cs-fl-tip-row{gap:12px}';

export function ensureFlameStyles(host: Element): void {
  const root = host.getRootNode();
  const doc = host.ownerDocument;
  const box = root instanceof ShadowRoot ? root : doc.head;
  if (!box || box.querySelector(`#${STYLE_ID}`)) return;
  const s = doc.createElement('style');
  s.id = STYLE_ID;
  s.textContent = FLAME_BASE_CSS + FLAME_UI_CSS;
  box.append(s);
}
