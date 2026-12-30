/**
 * Generates a self-contained dark-mode HTML execution & self-healing trace report
 * from Autonomous_Testing runner reports.
 */
const fs = require('fs');
const path = require('path');

function esc(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function generateHtmlTraceReport(report, outputPath = null) {
    const steps = report.steps || [];
    const passed = steps.filter((s) => s.status === 'success').length;
    const failed = steps.length - passed;
    const totalMs = steps.reduce((sum, s) => sum + (Number(s.durationMs) || 0), 0);
    const healed = steps.filter((s) => s.healed).length;
    const maxMs = Math.max(1, ...steps.map((s) => Number(s.durationMs) || 0));

    const rowsHtml = steps
        .map((s) => {
            const ok = s.status === 'success';
            const badge = ok
                ? '<span class="badge pass">PASS</span>'
                : '<span class="badge fail">FAIL</span>';
            const healTag = s.healed ? '<span class="badge heal">SELF-HEALED</span>' : '';
            const pct = Math.max(4, Math.round(((Number(s.durationMs) || 0) / maxMs) * 100));
            return `<tr>
        <td class="mono">#${s.index}</td>
        <td><strong>${esc(s.objective)}</strong>${s.error ? `<div class="err">${esc(s.error)}</div>` : ''}</td>
        <td>${badge} ${healTag}</td>
        <td class="mono">${Number(s.durationMs) || 0} ms<div class="bar-bg"><div class="bar-fill" style="width:${pct}%"></div></div></td>
      </tr>`;
        })
        .join('\n');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>Prime Council Trace Report — ${esc(report.scenario)}</title>
<style>
  :root{--bg:#09090b;--card:#111318;--border:#27272a;--text:#f4f4f5;--muted:#a1a1aa;--pass:#10b981;--fail:#ef4444;--heal:#8b5cf6;--accent:#38bdf8}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Inter,system-ui,sans-serif;background:var(--bg);color:var(--text);padding:32px;line-height:1.5}
  .wrap{max-width:1040px;margin:0 auto}
  .hero{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:24px;border:1px solid var(--border);border-radius:16px;background:linear-gradient(135deg,#111318,#0f172a)}
  .hero h1{font-size:22px;letter-spacing:-.02em}
  .hero p{color:var(--muted);font-size:13px;margin-top:4px}
  .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin:20px 0}
  .stat{background:var(--card);border:1px solid var(--border);border-radius:14px;padding:16px}
  .stat .k{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
  .stat .v{font-size:26px;font-weight:800;margin-top:6px}
  table{width:100%;border-collapse:collapse;background:var(--card);border:1px solid var(--border);border-radius:14px;overflow:hidden}
  th,td{padding:14px 16px;border-bottom:1px solid var(--border);text-align:left;font-size:13.5px}
  th{font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);background:#18181b}
  .mono{font-family:ui-monospace,Consolas,monospace;font-size:12.5px}
  .badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700}
  .pass{background:rgba(16,185,129,.16);color:#34d399;border:1px solid rgba(16,185,129,.35)}
  .fail{background:rgba(239,68,68,.16);color:#f87171;border:1px solid rgba(239,68,68,.35)}
  .heal{background:rgba(139,92,246,.18);color:#c4b5fd;border:1px solid rgba(139,92,246,.4)}
  .err{margin-top:6px;color:#fca5a5;font-family:ui-monospace,monospace;font-size:12px}
  .bar-bg{height:5px;background:#27272a;border-radius:99px;margin-top:6px;width:120px}
  .bar-fill{height:100%;background:linear-gradient(90deg,var(--accent),var(--heal));border-radius:99px}
</style>
</head>
<body>
<div class="wrap">
  <div class="hero">
    <div>
      <h1>Autonomous Testing · Prime Council Trace</h1>
      <p>Scenario: <strong>${esc(report.scenario)}</strong> · Started: ${esc(report.startedAt || 'N/A')}</p>
    </div>
    <span class="badge ${report.status === 'passed' ? 'pass' : 'fail'}">${esc(String(report.status || 'unknown').toUpperCase())}</span>
  </div>
  <div class="grid">
    <div class="stat"><div class="k">Total Steps</div><div class="v">${steps.length}</div></div>
    <div class="stat"><div class="k">Passed</div><div class="v" style="color:var(--pass)">${passed}</div></div>
    <div class="stat"><div class="k">Failed</div><div class="v" style="color:var(--fail)">${failed}</div></div>
    <div class="stat"><div class="k">Self-Healed</div><div class="v" style="color:var(--heal)">${healed}</div></div>
    <div class="stat"><div class="k">Total Duration</div><div class="v">${(totalMs / 1000).toFixed(2)}s</div></div>
  </div>
  <table>
    <thead><tr><th>Step</th><th>Intent / Objective</th><th>Status</th><th>Latency</th></tr></thead>
    <tbody>${rowsHtml || '<tr><td colspan="4">No steps recorded.</td></tr>'}</tbody>
  </table>
</div>
</body>
</html>`;

    if (outputPath) {
        fs.mkdirSync(path.dirname(outputPath), { recursive: true });
        fs.writeFileSync(outputPath, html, 'utf8');
    }
    return html;
}

module.exports = { generateHtmlTraceReport };
