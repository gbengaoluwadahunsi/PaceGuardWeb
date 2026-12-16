import type { AuditReport } from './auditReport';

const PAGE_WIDTH = 595;
const PAGE_HEIGHT = 842;
const MARGIN = 44;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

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
    this.raw(
      `0.6 w ${grey} G ${x1} ${y1} m ${x2} ${y2} l S 0 G`
    );
  }

  text(
    value: string,
    opts: { size?: number; bold?: boolean; indent?: number; width?: number; gap?: number } = {}
  ): void {
    const size = opts.size ?? 9.5;
    const bold = opts.bold ?? false;
    const indent = opts.indent ?? 0;
    const width = opts.width ?? CONTENT_WIDTH - indent;
    const lineHeight = size * 1.35;
    const lines = wrap(value, size, width);
    for (const line of lines) {
      this.ensure(lineHeight);
      if (line) {
        this.raw(
          `BT /F${bold ? 2 : 1} ${size} Tf ${MARGIN + indent} ${this.y.toFixed(2)} Td (${pdfString(line)}) Tj ET`
        );
      }
      this.y -= lineHeight;
    }
    if (opts.gap) this.y -= opts.gap;
  }

  heading(value: string): void {
    this.ensure(34);
    this.text(value, { size: 18, bold: true, gap: 2 });
    this.line(MARGIN, this.y + 3, PAGE_WIDTH - MARGIN, this.y + 3, 0.7);
    this.y -= 8;
  }

  section(value: string): void {
    this.ensure(26);
    this.y -= 4;
    this.text(value, { size: 11.5, bold: true, gap: 1 });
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
    }
    objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
    objects[2] = `<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pageCount} >>`;
    objects[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
    objects[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    this.pages.forEach((commands, i) => {
      const contentId = 5 + i * 2;
      const pageId = 6 + i * 2;
      const stream = commands.join('\n');
      objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
      objects[pageId] =
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
        `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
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
  if (value == null) return '—';
  return `${currency} ${Number(value).toFixed(2)}`;
}

export function buildAuditReportPdf(report: AuditReport): Uint8Array {
  const doc = new PdfLayout();

  doc.heading('PaceGuard - Broker Audit Report');
  doc.text(`Report version: ${report.reportVersion}   Generated: ${report.generatedAt}`, {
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
    doc.text(`Provider: ${report.account.provider}`);
    doc.text(`Account ID: ${report.account.accountId}`);
    doc.text(`Currency: ${report.account.currency}`);
    doc.text(`Virtual/Demo: ${report.account.isVirtual ? 'YES (Demo)' : 'NO'}`);
    doc.text(`Last synced: ${report.account.lastSyncedAt ?? '—'}`);
  } else {
    doc.text('No broker account connected; this report covers local simulated activity.');
  }

  doc.section('Engine and scope');
  doc.text(
    `Engine: ${report.engine.engineVersion}   Feature: ${report.engine.featureVersion}   Rule: ${report.engine.ruleVersion}`
  );
  doc.text(`Data sources: ${report.validation.dataSources}`);
  doc.text(`Real money accepted: ${report.validation.realMoneyAccepted ? 'yes' : 'no'}`);
  doc.text(`Benchmark: ${report.validation.benchmark}`);
  doc.text(`Demo case study: ${report.validation.demoCaseStudy}`);

  doc.section('Trading Constitution');
  const active = report.constitution.active;
  if (active) {
    doc.text(`Active version: v${active.version} - ${active.name}`, { bold: true });
    const c = active.commitments;
    const currency = report.account?.currency || report.summary?.currency || 'USD';
    doc.text(`Max stake: ${money(currency, c.maxStake)}`, { indent: 10 });
    doc.text(`Daily loss limit: ${money(currency, c.dailyLossLimit)}`, { indent: 10 });
    doc.text(`Max trades per hour: ${c.maxTradesPerHour}`, { indent: 10 });
    doc.text(`Loss-streak pause: ${c.lossStreak} consecutive losses`, { indent: 10 });
    doc.text(`Post-loss stake escalation: ${c.stakeRatio}x previous stake`, { indent: 10 });
    doc.text(`Minimum re-entry after loss: ${c.minReentrySeconds} seconds`, { indent: 10 });
    doc.text(`Maximum session duration: ${c.maxSessionMinutes} minutes`, { indent: 10 });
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
    doc.text(`Behavioural state: ${report.summary.behaviouralState}`);
    doc.text(
      `Risk breaches: ${report.summary.breachCount}   Triggered insights: ${report.summary.triggeredCount}   Evaluated: ${report.summary.evaluatedCount}`
    );
    doc.text(
      `Adherence rate: ${
        report.summary.adherenceRate == null
          ? '—'
          : Math.round(report.summary.adherenceRate * 100) + '%'
      }   Session: ${report.summary.sessionId ?? '—'}`
    );
  } else {
    doc.text('No analysis snapshot yet.');
  }

  doc.section(`Sessions (${report.sessions.length})`);
  for (const s of report.sessions) {
    doc.text(
      `${s.id} | ${s.source} | ${s.tradeCount} trades | net ${money(s.currency, s.netProfit)} | ${s.eventCount} events | ${s.simulated ? 'SIMULATED' : 'DEMO'} | rules: ${
        s.flaggedRules.length ? s.flaggedRules.join(', ') : 'none'
      }`,
      { size: 8.5, indent: 6 }
    );
  }

  doc.section(`Flagged events and evidence (${report.events.length})`);
  for (const e of report.events) {
    doc.text(
      `${e.detectedAt ?? '—'} | ${e.ruleId} | ${e.severity} | rule ${e.ruleVersion} | ${e.simulated ? 'SIMULATED' : 'DEMO'} | contract v${e.constitutionVersion ?? '—'}`,
      { size: 9, bold: true }
    );
    if (e.title) doc.text(e.title, { size: 9, indent: 8 });
    if (e.message) doc.text(e.message, { size: 9, indent: 8 });
    for (const item of e.evidence) {
      doc.text(
        `- ${item.metric}: ${item.observedValue ?? '—'} ${item.unit} vs ${item.comparisonValue ?? 'n/a'} ${item.unit}${item.explanation ? ' - ' + item.explanation : ''}`,
        { size: 8.5, indent: 14 }
      );
    }
    if (e.relatedTradeIds.length) {
      doc.text(`Related trades: ${e.relatedTradeIds.join(', ')}`, { size: 8, indent: 14 });
    }
    doc.text('', { size: 4 });
  }

  doc.section(`Trade ledger (${report.trades.length})`);
  for (const t of report.trades) {
    doc.text(
      `${t.id} | ${t.openedAt} | stake ${t.stake} | profit ${t.profit} ${t.currency} | ${t.outcome} | ${t.simulated ? 'SIMULATED' : 'DEMO'} | ${t.provider} ${t.providerContractId}`,
      { size: 8, indent: 6 }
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
