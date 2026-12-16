import type { AuditReport } from './auditReport';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

const CURRENCY_SYMBOL: Record<string, string> = {
  USD: '$',
  EUR: 'EUR ',
  GBP: 'GBP ',
  MYR: 'RM ',
  NGN: 'NGN ',
  JPY: 'JPY ',
};

function ascii(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/→/g, '->')
    .replace(/[•·]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[≤≥]/g, (m) => (m === '≤' ? '<=' : '>='))
    .replace(/×/g, 'x')
    .replace(/€/g, 'EUR ')
    .replace(/£/g, 'GBP ')
    .replace(/[^\x20-\x7e\n]/g, '?');
}

function pdfString(text: string): string {
  return ascii(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrap(text: string, size: number, width = CONTENT_WIDTH): string[] {
  const maxChars = Math.max(12, Math.floor(width / (size * 0.5)));
  const out: string[] = [];
  for (const paragraph of ascii(text).split('\n')) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push('');
      continue;
    }
    let line = '';
    for (const word of words) {
      if (!line) {
        line = word;
      } else if ((line + ' ' + word).length <= maxChars) {
        line += ' ' + word;
      } else {
        out.push(line);
        line = word;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

function pad(value: string, width: number): string {
  const v = ascii(value);
  if (v.length > width) return v.slice(0, width - 1) + '~';
  return v + ' '.repeat(width - v.length);
}

function padLeft(value: string, width: number): string {
  const v = ascii(value);
  if (v.length > width) return v.slice(0, width - 1) + '~';
  return ' '.repeat(width - v.length) + v;
}

class PdfLayout {
  private pages: string[][] = [];
  private current: string[] = [];
  private y = PAGE_HEIGHT - MARGIN;

  constructor() {
    this.newPage();
  }

  private newPage(): void {
    this.current = [];
    this.pages.push(this.current);
    this.y = PAGE_HEIGHT - MARGIN;
  }

  private ensure(height: number): void {
    if (this.y - height < MARGIN) this.newPage();
  }

  private raw(command: string): void {
    this.current.push(command);
  }

  private line(x1: number, y1: number, x2: number, y2: number, grey = 0): void {
    this.raw(`0.6 w ${grey} G ${x1} ${y1} m ${x2} ${y2} l S 0 G`);
  }

  text(
    value: string,
    opts: {
      size?: number;
      bold?: boolean;
      mono?: boolean;
      indent?: number;
      width?: number;
      gap?: number;
    } = {}
  ): void {
    const size = opts.size ?? 9.5;
    const indent = opts.indent ?? 0;
    const width = opts.width ?? CONTENT_WIDTH - indent;
    const lineHeight = size * 1.35;
    const font = opts.mono ? 3 : opts.bold ? 2 : 1;
    const lines = wrap(value, size, width);
    for (const line of lines) {
      this.ensure(lineHeight);
      if (line) {
        this.raw(
          `BT /F${font} ${size} Tf ${MARGIN + indent} ${this.y.toFixed(2)} Td (${pdfString(line)}) Tj ET`
        );
      }
      this.y -= lineHeight;
    }
    if (opts.gap) this.y -= opts.gap;
  }

  kv(label: string, value: string, indent = 10): void {
    const labelWidth = 34;
    this.ensure(12);
    this.raw(
      `BT /F1 9 Tf ${MARGIN + indent} ${this.y.toFixed(2)} Td (${pdfString(pad(label, labelWidth))}) Tj ET`
    );
    this.raw(
      `BT /F2 9 Tf ${MARGIN + indent + labelWidth * 4.5} ${this.y.toFixed(2)} Td (${pdfString(value)}) Tj ET`
    );
    this.y -= 12.2;
  }

  heading(value: string): void {
    this.ensure(40);
    this.text(value, { size: 18, bold: true, gap: 2 });
    this.line(MARGIN, this.y + 3, PAGE_WIDTH - MARGIN, this.y + 3, 0.7);
    this.y -= 10;
  }

  section(value: string): void {
    this.ensure(28);
    this.y -= 5;
    this.text(value, { size: 11.5, bold: true, gap: 1 });
    this.line(MARGIN, this.y + 1, PAGE_WIDTH - MARGIN, this.y + 1, 0.82);
    this.y -= 7;
  }

  rule(): void {
    this.ensure(8);
    this.y -= 2;
    this.line(MARGIN, this.y, PAGE_WIDTH - MARGIN, this.y, 0.8);
    this.y -= 7;
  }

  render(): Uint8Array {
    const pageCount = this.pages.length;
    const objects: string[] = [];
    const pageRefs: string[] = [];
    for (let i = 0; i < pageCount; i++) {
      pageRefs.push(`${6 + i * 2} 0 R`);
      this.pages[i].push(
        `BT /F1 7.5 Tf ${MARGIN} ${MARGIN / 2} Td (PaceGuard - read-only audit report - page ${i + 1} of ${pageCount}) Tj ET`
      );
      this.pages[i].push(
        `BT /F1 7.5 Tf ${PAGE_WIDTH - MARGIN - 72} ${MARGIN / 2} Td (SIMULATED DATA) Tj ET`
      );
    }
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[2] = `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pageCount} >>`;
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    objects[5] = '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>';
    this.pages.forEach((commands, i) => {
      const contentId = 7 + i * 2;
      const pageId = 8 + i * 2;
      const stream = commands.join('\n');
      objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
      objects[pageId] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`;
    });

    let pdf = '%PDF-1.4\n';
    const offsets: number[] = [0];
    let count = 0;
    for (let id = 1; id < objects.length; id++) {
      if (!objects[id]) continue;
      offsets[id] = pdf.length;
      pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
      count = id;
    }
    const xrefStart = pdf.length;
    pdf += `xref\n0 ${count + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= count; id++) {
      pdf += `${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${count + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
    const bytes = new Uint8Array(pdf.length);
    for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
    return bytes;
  }
}

function money(currency: string, value: number | null): string {
  if (value == null) return '-';
  const sym = CURRENCY_SYMBOL[currency] ?? `${currency} `;
  return `${sym}${Number(value).toFixed(2)}`;
}

function fmtTs(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toISOString().slice(0, 16).replace('T', ' ');
}

export function buildAuditReportPdf(report: AuditReport): Uint8Array {
  const doc = new PdfLayout();
  const currency = report.account?.currency || report.summary?.currency || 'USD';

  doc.heading('PaceGuard - Broker Audit Report');
  doc.text(`Report version: ${report.reportVersion}   Generated: ${fmtTs(report.generatedAt)}`, {
    size: 9,
    gap: 1,
  });
  doc.text(`Data classification: ${report.dataClassification.label}`, {
    size: 9.5,
    bold: true,
    gap: 1,
  });
  doc.text(report.purpose, { size: 9 });
  doc.rule();

  doc.section('Account');
  if (report.account) {
    doc.kv('Provider', report.account.provider);
    doc.kv('Account ID', report.account.accountId);
    doc.kv('Currency', report.account.currency);
    doc.kv('Virtual / demo', report.account.isVirtual ? 'YES (demo)' : 'NO');
    doc.kv('Last synced', fmtTs(report.account.lastSyncedAt ?? null));
  } else {
    doc.text('No broker account connected; this report covers local simulated activity.');
  }

  doc.section('Engine and scope');
  doc.kv('Engine', report.engine.engineVersion);
  doc.kv('Feature', report.engine.featureVersion);
  doc.kv('Rule', report.engine.ruleVersion);
  doc.kv('Real money accepted', report.validation.realMoneyAccepted ? 'yes' : 'no');
  doc.text(`Data sources: ${report.validation.dataSources}`, { size: 9, indent: 10 });
  doc.text(`Benchmark: ${report.validation.benchmark}`, { size: 9, indent: 10 });
  doc.text(`Demo case study: ${report.validation.demoCaseStudy}`, { size: 9, indent: 10 });

  doc.section('Trading Constitution');
  const active = report.constitution.active;
  if (active) {
    doc.text(`Active version: v${active.version} - ${active.name}`, { bold: true });
    const c = active.commitments;
    doc.kv('Max stake', money(currency, c.maxStake));
    doc.kv('Daily loss limit', money(currency, c.dailyLossLimit));
    doc.kv('Max trades per hour', String(c.maxTradesPerHour));
    doc.kv('Loss-streak pause', `${c.lossStreak} consecutive losses`);
    doc.kv('Post-loss escalation', `${c.stakeRatio}x previous stake`);
    doc.kv('Min re-entry after loss', `${c.minReentrySeconds} seconds`);
    doc.kv('Max session duration', `${c.maxSessionMinutes} minutes`);
  } else {
    doc.text('No active Constitution.');
  }
  if (report.constitution.history.length > 1) {
    doc.text(
      `Versions on record: ${report.constitution.history
        .map((h) => `v${h.version} (${h.status})`)
        .join(', ')}`,
      { size: 8.5, indent: 10 }
    );
  }

  doc.section('Behavioural summary');
  if (report.summary) {
    doc.kv('Behavioural state', report.summary.behaviouralState);
    doc.kv('Risk breaches', String(report.summary.breachCount));
    doc.kv('Triggered insights', String(report.summary.triggeredCount));
    doc.kv('Evaluated rules', String(report.summary.evaluatedCount));
    doc.kv(
      'Adherence rate',
      report.summary.adherenceRate == null
        ? '-'
        : `${Math.round(report.summary.adherenceRate * 100)}%`
    );
    doc.kv('Session', report.summary.sessionId ?? '-');
  } else {
    doc.text('No analysis snapshot yet.');
  }

  doc.section(`Sessions (${report.sessions.length})`);
  for (const s of report.sessions) {
    doc.text(
      `${pad(s.id, 24)} ${pad(s.source, 12)} ${padLeft(String(s.tradeCount), 3)} trades  net ${padLeft(
        money(s.currency, s.netProfit),
        10
      )}  ${padLeft(String(s.eventCount), 3)} events  ${s.simulated ? 'SIMULATED' : 'DEMO'}  rules: ${
        s.flaggedRules.length ? s.flaggedRules.join(', ') : 'none'
      }`,
      { size: 8, mono: true, indent: 4 }
    );
  }

  doc.section(`Flagged events and evidence (${report.events.length})`);
  for (const e of report.events) {
    doc.text(
      `${fmtTs(e.detectedAt)} | ${e.ruleId} | ${e.severity} | rule ${e.ruleVersion} | ${
        e.simulated ? 'SIMULATED' : 'DEMO'
      } | contract v${e.constitutionVersion ?? '-'}`,
      { size: 9, bold: true }
    );
    if (e.title) doc.text(e.title, { size: 9, indent: 8 });
    if (e.message) doc.text(e.message, { size: 9, indent: 8 });
    for (const item of e.evidence) {
      doc.text(
        `- ${item.metric}: ${item.observedValue ?? '-'} ${item.unit} (limit ${item.comparisonValue ?? 'n/a'} ${item.unit})${
          item.explanation ? ' - ' + item.explanation : ''
        }`,
        { size: 8.5, indent: 14 }
      );
    }
    if (e.relatedTradeIds.length) {
      doc.text(`Related trades: ${e.relatedTradeIds.join(', ')}`, { size: 8, indent: 14 });
    }
    doc.text('', { size: 4 });
  }

  doc.section(`Trade ledger (${report.trades.length})`);
  doc.text(
    `${pad('TRADE ID', 26)} ${pad('OPENED (UTC)', 17)} ${padLeft('STAKE', 9)} ${padLeft('PROFIT', 10)} ${pad(
      'OUTCOME',
      8
    )} ${pad('SOURCE', 10)}`,
    { size: 7.5, bold: true, mono: true }
  );
  for (const t of report.trades) {
    doc.text(
      `${pad(t.id, 26)} ${pad(fmtTs(t.openedAt), 17)} ${padLeft(money(t.currency, t.stake), 9)} ${padLeft(
        money(t.currency, t.profit),
        10
      )} ${pad(t.outcome, 8)} ${pad(t.simulated ? 'SIMULATED' : 'DEMO', 10)}`,
      { size: 7.5, mono: true }
    );
  }

  doc.section('Limitations');
  for (const l of report.limitations) {
    doc.text(`- ${l}`, { size: 8.5, indent: 6 });
  }

  doc.rule();
  doc.text(`Integrity: ${report.integrity.algorithm} (${report.integrity.digest})`, {
    size: 8.5,
    bold: true,
  });
  doc.text(`Canonicalisation: ${report.integrity.canonicalisation}`, { size: 8 });
  doc.text(
    'PaceGuard is read-only: it never places, blocks, delays or recommends trades. This PDF is a readable rendering of the sealed JSON audit report.',
    { size: 8 }
  );

  return doc.render();
}
