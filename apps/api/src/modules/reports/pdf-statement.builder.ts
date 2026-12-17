import * as fs from 'fs';
import * as path from 'path';
import PDFDocument from 'pdfkit';
import Decimal from 'decimal.js';
import { formatCurrency } from '@fintrack/shared';

export interface PdfAccountItem {
  name: string;
  type: string;
  institutionName?: string | null;
  currency: string;
  currentBalance: string;
}

export interface PdfCategoryItem {
  name: string;
  type: string;
  total: string;
  count: number;
}

export interface PdfGoalItem {
  name: string;
  currentAmount: string;
  targetAmount: string;
  currency: string;
  progressPercentage: number;
  deadline: Date | null;
}

export interface PdfTransactionItem {
  date: Date;
  type: string;
  amount: string;
  currency: string;
  merchant: string | null;
  note: string | null;
  accountName: string;
  categoryName: string;
}

export interface FinanceFleurPdfPayload {
  userName: string;
  userEmail: string;
  currency: string;
  periodLabel: string;
  generatedAt: Date;
  totalBalance: string;
  summary: {
    income: string;
    expense: string;
    net: string;
    savingsRate: number;
    transactionCount: number;
    incomeCount: number;
    expenseCount: number;
  };
  accounts: PdfAccountItem[];
  breakdown: PdfCategoryItem[];
  goals: PdfGoalItem[];
  transactions: PdfTransactionItem[];
}

// =========================================================
// Minimalist Fintech Palette (Apple Card × Stripe × Jago)
// =========================================================
const C = {
  ink: '#0F172A',
  inkSecondary: '#475569',
  inkMuted: '#64748B',
  inkSubtle: '#94A3B8',
  surfaceSoft: '#F8FAFC',
  surfaceTint: '#F1F5F9',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  brand: '#2528D0',
  brandSoft: '#EEF2FF',
  positive: '#059669',
  positiveSoft: '#ECFDF5',
  negative: '#DC2626',
  negativeSoft: '#FEF2F2',
  white: '#FFFFFF',
} as const;

const ACCOUNT_TYPE_LABEL: Record<string, string> = {
  BANK: 'Bank',
  EWALLET: 'E-Wallet',
  CASH: 'Tunai',
  CREDIT_CARD: 'Kartu Kredit',
  SAVINGS: 'Tabungan',
  INVESTMENT: 'Investasi',
};

function resolveLogoPath(): string | null {
  const candidates = [
    path.resolve(__dirname, '../../../public/logo-mark.png'),
    path.resolve(process.cwd(), 'public/logo-mark.png'),
    path.resolve(process.cwd(), 'apps/api/public/logo-mark.png'),
    path.resolve(process.cwd(), 'apps/web/public/logo-mark.png'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function formatDateId(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function truncateText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1)}…`;
}

function fitMoneyFontSize(formatted: string, maxPt: number, minPt: number): number {
  if (formatted.length <= 13) return maxPt;
  if (formatted.length <= 16) return Math.max(minPt, maxPt - 1.5);
  if (formatted.length <= 19) return Math.max(minPt, maxPt - 3);
  return minPt;
}

export async function buildFinanceFleurPdf(payload: FinanceFleurPdfPayload): Promise<Buffer> {
  return new Promise<Buffer>((resolve, reject) => {
    const M = 44; // generous 44pt page margins (Apple Card restraint)
    const doc = new PDFDocument({
      size: 'A4',
      margin: M,
      bufferPages: true,
      info: {
        Title: `Finance Fleur — Laporan Keuangan (${payload.periodLabel})`,
        Author: 'Finance Fleur',
        Subject: 'Laporan Keuangan Pribadi',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageW = doc.page.width; // 595.28
    const pageH = doc.page.height; // 841.89
    const contentW = pageW - M * 2; // 507.28
    const bottomLimit = pageH - 64;
    let y = M;

    const ensureSpace = (needed: number) => {
      if (y + needed > bottomLimit) {
        doc.addPage();
        y = M;
        return true;
      }
      return false;
    };

    // =========================================================
    // 1. EDITORIAL MINIMALIST HEADER
    // =========================================================
    const logoPath = resolveLogoPath();
    let titleX = M;
    if (logoPath) {
      try {
        doc.image(logoPath, M, y - 2, { width: 32, height: 32 });
        titleX = M + 40;
      } catch {
        titleX = M;
      }
    } else {
      // Minimalist vector fallback badge
      doc.save();
      doc.roundedRect(M, y, 28, 28, 8).fill(C.brandSoft);
      doc.font('Helvetica-Bold').fontSize(12).fillColor(C.brand).text('FF', M, y + 8, {
        width: 28,
        align: 'center',
      });
      doc.restore();
      titleX = M + 36;
    }

    doc
      .font('Helvetica-Bold')
      .fontSize(17)
      .fillColor(C.ink)
      .text('Finance Fleur', titleX, y - 1, { lineBreak: false });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(C.inkMuted)
      .text('LAPORAN KEUANGAN PRIBADI', titleX, y + 18, { characterSpacing: 0.9, lineBreak: false });

    // Right metadata block
    const metaW = 210;
    const metaX = pageW - M - metaW;
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor(C.ink)
      .text(truncateText(payload.userName, 32), metaX, y - 1, { width: metaW, align: 'right' });
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(C.inkMuted)
      .text(truncateText(payload.userEmail, 36), metaX, y + 11, { width: metaW, align: 'right' })
      .text(`Periode: ${payload.periodLabel}`, metaX, y + 22, { width: metaW, align: 'right' })
      .text(`Dicetak: ${formatDateId(payload.generatedAt)}`, metaX, y + 33, {
        width: metaW,
        align: 'right',
      });

    y += 50;
    doc.moveTo(M, y).lineTo(pageW - M, y).lineWidth(0.75).strokeColor(C.border).stroke();
    y += 18;

    // =========================================================
    // 2. 4-CARD EXECUTIVE KPI BENTO GRID (Stripe × Mercury)
    // =========================================================
    const kpiGap = 10;
    const kpiW = (contentW - kpiGap * 3) / 4;
    const kpiH = 68;
    const netDec = new Decimal(payload.summary.net);
    const isNetPositive = netDec.greaterThanOrEqualTo(0);

    const kpiCards = [
      {
        label: 'TOTAL SALDO AKTIF',
        value: formatCurrency(payload.totalBalance, payload.currency),
        sub: `${payload.accounts.length} dompet & rekening`,
        color: C.brand,
        accentDot: C.brand,
      },
      {
        label: 'TOTAL PEMASUKAN',
        value: formatCurrency(payload.summary.income, payload.currency),
        sub: `${payload.summary.incomeCount} transaksi masuk`,
        color: C.positive,
        accentDot: C.positive,
      },
      {
        label: 'TOTAL PENGELUARAN',
        value: formatCurrency(payload.summary.expense, payload.currency),
        sub: `${payload.summary.expenseCount} transaksi keluar`,
        color: C.negative,
        accentDot: C.negative,
      },
      {
        label: 'ARUS KAS BERSIH',
        value: `${isNetPositive ? '+' : ''}${formatCurrency(payload.summary.net, payload.currency)}`,
        sub: `Rasio tabungan: ${payload.summary.savingsRate}%`,
        color: isNetPositive ? C.ink : C.negative,
        accentDot: isNetPositive ? C.positive : C.negative,
      },
    ];

    kpiCards.forEach((card, idx) => {
      const cx = M + idx * (kpiW + kpiGap);
      doc.save();
      doc
        .roundedRect(cx, y, kpiW, kpiH, 8)
        .fillAndStroke(C.surfaceSoft, C.border);

      // Small indicator dot + uppercase label
      doc.circle(cx + 12, y + 14.5, 2.5).fill(card.accentDot);
      doc
        .font('Helvetica-Bold')
        .fontSize(6.8)
        .fillColor(C.inkMuted)
        .text(card.label, cx + 19, y + 11.5, { width: kpiW - 26, lineBreak: false });

      // Primary metric
      const valFont = fitMoneyFontSize(card.value, 11.5, 8.5);
      doc
        .font('Helvetica-Bold')
        .fontSize(valFont)
        .fillColor(card.color)
        .text(card.value, cx + 11, y + 29, { width: kpiW - 22, lineBreak: false });

      // Subtle context footer
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(C.inkSubtle)
        .text(card.sub, cx + 11, y + 49, { width: kpiW - 22, lineBreak: false });
      doc.restore();
    });

    y += kpiH + 20;

    // =========================================================
    // 3. TWO-COLUMN PANEL: DOMPET/REKENING & ALOKASI KATEGORI
    // =========================================================
    const colGap = 12;
    const colW = (contentW - colGap) / 2;
    const shownAccounts = payload.accounts.slice(0, 6);
    const shownCategories = payload.breakdown.slice(0, 6);

    const accHeight = Math.max(115, 42 + Math.max(1, shownAccounts.length) * 23 + 16);
    const catHeight = Math.max(115, 42 + Math.max(1, shownCategories.length) * 28 + 10);
    const panelH = Math.max(accHeight, catHeight);

    ensureSpace(panelH + 16);

    const leftX = M;
    const rightX = M + colW + colGap;

    // Left Card: Dompet & Rekening (Bank Jago Kantong style)
    doc.save();
    doc.roundedRect(leftX, y, colW, panelH, 9).fillAndStroke(C.white, C.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(C.ink)
      .text('Dompet & Rekening', leftX + 14, y + 13);
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(C.inkMuted)
      .text('Posisi saldo aktif saat ini', leftX + 14, y + 26);

    let ay = y + 43;
    if (shownAccounts.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(C.inkSubtle)
        .text('Belum ada dompet atau rekening terdaftar.', leftX + 14, ay + 6);
    } else {
      shownAccounts.forEach((acc, i) => {
        if (i > 0) {
          doc
            .moveTo(leftX + 14, ay - 3)
            .lineTo(leftX + colW - 14, ay - 3)
            .lineWidth(0.5)
            .strokeColor(C.surfaceTint)
            .stroke();
        }
        const typeLbl = ACCOUNT_TYPE_LABEL[acc.type] ?? acc.type;
        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(C.ink)
          .text(truncateText(acc.name, 22), leftX + 14, ay + 2, {
            width: colW - 120,
            lineBreak: false,
          });
        doc
          .font('Helvetica')
          .fontSize(7)
          .fillColor(C.inkSubtle)
          .text(typeLbl, leftX + 14, ay + 12, { width: colW - 120, lineBreak: false });

        const balText = formatCurrency(acc.currentBalance, acc.currency);
        doc
          .font('Helvetica-Bold')
          .fontSize(fitMoneyFontSize(balText, 8.8, 7.5))
          .fillColor(C.ink)
          .text(balText, leftX + colW - 114, ay + 5, {
            width: 100,
            align: 'right',
            lineBreak: false,
          });
        ay += 23;
      });
    }
    doc.restore();

    // Right Card: Ringkasan Kategori dengan Visual Progress Bar
    doc.save();
    doc.roundedRect(rightX, y, colW, panelH, 9).fillAndStroke(C.white, C.border);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(C.ink)
      .text('Ringkasan Kategori', rightX + 14, y + 13);
    doc
      .font('Helvetica')
      .fontSize(7.5)
      .fillColor(C.inkMuted)
      .text('Proporsi pemasukan & pengeluaran', rightX + 14, y + 26);

    const totalIncDec = new Decimal(payload.summary.income);
    const totalExpDec = new Decimal(payload.summary.expense);
    let cy = y + 43;

    if (shownCategories.length === 0) {
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor(C.inkSubtle)
        .text('Belum ada data kategori pada periode ini.', rightX + 14, cy + 6);
    } else {
      const barTrackW = colW - 28;
      shownCategories.forEach((cat) => {
        const isInc = cat.type === 'INCOME';
        const denom = isInc ? totalIncDec : totalExpDec;
        const pct = denom.isZero()
          ? 0
          : Math.min(
              100,
              new Decimal(cat.total).dividedBy(denom).times(100).toDecimalPlaces(1).toNumber(),
            );

        doc
          .font('Helvetica-Bold')
          .fontSize(8.2)
          .fillColor(C.ink)
          .text(`${truncateText(cat.name, 20)}`, rightX + 14, cy, {
            width: colW - 125,
            lineBreak: false,
          });

        const amtStr = formatCurrency(cat.total, payload.currency);
        doc
          .font('Helvetica-Bold')
          .fontSize(fitMoneyFontSize(amtStr, 8.2, 7.2))
          .fillColor(isInc ? C.positive : C.ink)
          .text(amtStr, rightX + colW - 118, cy, {
            width: 104,
            align: 'right',
            lineBreak: false,
          });

        // Sub-caption: Masuk/Keluar + count + %
        doc
          .font('Helvetica')
          .fontSize(6.8)
          .fillColor(C.inkSubtle)
          .text(
            `${isInc ? 'Pemasukan' : 'Pengeluaran'} • ${cat.count}x • ${pct}%`,
            rightX + 14,
            cy + 10.5,
            { width: barTrackW, lineBreak: false },
          );

        // Minimalist rounded progress bar
        const barY = cy + 20;
        doc.roundedRect(rightX + 14, barY, barTrackW, 3.8, 2).fill(C.surfaceTint);
        const fillW = Math.max(4, (barTrackW * pct) / 100);
        doc
          .roundedRect(rightX + 14, barY, fillW, 3.8, 2)
          .fill(isInc ? C.positive : C.brand);

        cy += 28;
      });
    }
    doc.restore();

    y += panelH + 18;

    // =========================================================
    // 4. PROGRES TARGET TABUNGAN (Shown when active goals exist)
    // =========================================================
    const shownGoals = payload.goals.slice(0, 4);
    if (shownGoals.length > 0) {
      const goalRows = Math.ceil(shownGoals.length / 2);
      const goalCardH = 54;
      const goalSectionH = 24 + goalRows * (goalCardH + 8);
      ensureSpace(goalSectionH + 10);

      doc
        .font('Helvetica-Bold')
        .fontSize(10.5)
        .fillColor(C.ink)
        .text('Progres Target Tabungan', M, y);
      y += 18;

      shownGoals.forEach((goal, idx) => {
        const isSingle = shownGoals.length === 1;
        const cardW = isSingle ? contentW : colW;
        const colIdx = isSingle ? 0 : idx % 2;
        const rowIdx = isSingle ? 0 : Math.floor(idx / 2);
        const gx = M + colIdx * (colW + colGap);
        const gy = y + rowIdx * (goalCardH + 8);

        doc.save();
        doc.roundedRect(gx, gy, cardW, goalCardH, 8).fillAndStroke(C.surfaceSoft, C.border);

        doc
          .font('Helvetica-Bold')
          .fontSize(8.5)
          .fillColor(C.ink)
          .text(truncateText(goal.name, isSingle ? 52 : 26), gx + 12, gy + 10, {
            width: cardW - 60,
            lineBreak: false,
          });

        // Percentage pill
        const pctText = `${Math.round(goal.progressPercentage)}%`;
        doc.roundedRect(gx + cardW - 44, gy + 8.5, 32, 13, 6.5).fill(C.positiveSoft);
        doc
          .font('Helvetica-Bold')
          .fontSize(7.2)
          .fillColor(C.positive)
          .text(pctText, gx + cardW - 44, gy + 11.5, {
            width: 32,
            align: 'center',
            lineBreak: false,
          });

        // Current / Target amount
        const curStr = formatCurrency(goal.currentAmount, goal.currency);
        const tgtStr = formatCurrency(goal.targetAmount, goal.currency);
        const deadlineLabel = goal.deadline ? `   •   Tenggat: ${formatDateId(goal.deadline)}` : '';
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor(C.inkSecondary)
          .text(`${curStr}  /  ${tgtStr}${isSingle ? deadlineLabel : ''}`, gx + 12, gy + 24, {
            width: cardW - 24,
            lineBreak: false,
          });

        // Progress bar track
        const gBarW = cardW - 24;
        const gBarY = gy + 38;
        doc.roundedRect(gx + 12, gBarY, gBarW, 4.5, 2.25).fill(C.border);
        const gFill = Math.max(4, (gBarW * Math.min(100, goal.progressPercentage)) / 100);
        doc.roundedRect(gx + 12, gBarY, gFill, 4.5, 2.25).fill(C.brand);
        doc.restore();
      });

      y += goalRows * (goalCardH + 8) + 14;
    }

    // =========================================================
    // 5. BORDERLESS HAIRLINE TRANSACTION TABLE (Stripe × Wise)
    // =========================================================
    ensureSpace(78);

    const maxTx = Math.min(payload.transactions.length, 100);
    doc
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .fillColor(C.ink)
      .text('Rincian Transaksi', M, y);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor(C.inkMuted)
      .text(
        payload.transactions.length > 0
          ? `Menampilkan ${maxTx} dari ${payload.transactions.length} transaksi`
          : 'Tidak ada transaksi',
        pageW - M - 180,
        y + 2,
        { width: 180, align: 'right' },
      );
    y += 18;

    // Column definitions (total = 507.28pt, zero vertical lines)
    const cols = {
      date: { x: M + 8, w: 62 },
      desc: { x: M + 74, w: 174 },
      cat: { x: M + 252, w: 86 },
      wallet: { x: M + 342, w: 72 },
      amount: { x: M + 416, w: 84 },
    };

    const drawTableHeader = () => {
      doc.save();
      doc.rect(M, y, contentW, 20).fill(C.surfaceSoft);
      doc.font('Helvetica-Bold').fontSize(7.2).fillColor(C.inkMuted);
      doc.text('TANGGAL', cols.date.x, y + 6.5, { width: cols.date.w, lineBreak: false });
      doc.text('KETERANGAN', cols.desc.x, y + 6.5, { width: cols.desc.w, lineBreak: false });
      doc.text('KATEGORI', cols.cat.x, y + 6.5, { width: cols.cat.w, lineBreak: false });
      doc.text('DOMPET', cols.wallet.x, y + 6.5, { width: cols.wallet.w, lineBreak: false });
      doc.text('NOMINAL', cols.amount.x, y + 6.5, {
        width: cols.amount.w,
        align: 'right',
        lineBreak: false,
      });
      doc
        .moveTo(M, y + 20)
        .lineTo(pageW - M, y + 20)
        .lineWidth(0.75)
        .strokeColor(C.borderStrong)
        .stroke();
      doc.restore();
      y += 22;
    };

    if (payload.transactions.length === 0) {
      doc.save();
      doc.roundedRect(M, y, contentW, 48, 8).fillAndStroke(C.surfaceSoft, C.border);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor(C.inkMuted)
        .text('Belum ada transaksi tercatat pada periode ini.', M, y + 19, {
          width: contentW,
          align: 'center',
        });
      doc.restore();
      y += 56;
    } else {
      drawTableHeader();

      const txList = payload.transactions.slice(0, 100);
      txList.forEach((tx, idx) => {
        const primaryLabel = tx.merchant?.trim() || tx.note?.trim() || tx.categoryName || '-';
        const secondaryNote =
          tx.merchant?.trim() && tx.note?.trim() && tx.note.trim() !== tx.merchant.trim()
            ? tx.note.trim()
            : '';
        const rowH = secondaryNote ? 30 : 23;

        if (y + rowH > bottomLimit) {
          doc.addPage();
          y = M;
          drawTableHeader();
        }

        doc.save();
        // Alternating whisper-soft row tint (no heavy gridlines)
        if (idx % 2 === 1) {
          doc.rect(M, y, contentW, rowH).fill(C.surfaceSoft);
        }

        const textTop = secondaryNote ? y + 5.5 : y + 7.5;
        const isInc = tx.type === 'INCOME';

        // Date
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(C.inkMuted)
          .text(formatDateId(tx.date), cols.date.x, textTop, {
            width: cols.date.w,
            lineBreak: false,
          });

        // Merchant / primary description + optional muted note
        doc
          .font('Helvetica-Bold')
          .fontSize(8.3)
          .fillColor(C.ink)
          .text(truncateText(primaryLabel, 32), cols.desc.x, textTop, {
            width: cols.desc.w,
            lineBreak: false,
          });
        if (secondaryNote) {
          doc
            .font('Helvetica')
            .fontSize(7.2)
            .fillColor(C.inkSubtle)
            .text(truncateText(secondaryNote, 38), cols.desc.x, textTop + 11, {
              width: cols.desc.w,
              lineBreak: false,
            });
        }

        // Category
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(C.inkSecondary)
          .text(truncateText(tx.categoryName, 16), cols.cat.x, textTop, {
            width: cols.cat.w,
            lineBreak: false,
          });

        // Wallet
        doc
          .font('Helvetica')
          .fontSize(8)
          .fillColor(C.inkMuted)
          .text(truncateText(tx.accountName, 14), cols.wallet.x, textTop, {
            width: cols.wallet.w,
            lineBreak: false,
          });

        // Amount (right-aligned, tabular semantic color)
        const signedAmt = `${isInc ? '+' : '-'}${formatCurrency(tx.amount, tx.currency)}`;
        doc
          .font('Helvetica-Bold')
          .fontSize(fitMoneyFontSize(signedAmt, 8.4, 7.2))
          .fillColor(isInc ? C.positive : C.ink)
          .text(signedAmt, cols.amount.x, textTop, {
            width: cols.amount.w,
            align: 'right',
            lineBreak: false,
          });

        // Ultra-thin bottom hairline divider
        doc
          .moveTo(M, y + rowH)
          .lineTo(pageW - M, y + rowH)
          .lineWidth(0.5)
          .strokeColor(C.border)
          .stroke();

        doc.restore();
        y += rowH;
      });

      // Clean summary row at the bottom of the transaction table
      if (y + 26 <= bottomLimit) {
        doc.save();
        doc.rect(M, y, contentW, 24).fill(C.surfaceTint);
        doc
          .font('Helvetica-Bold')
          .fontSize(8.2)
          .fillColor(C.inkSecondary)
          .text(`Total Arus Kas Bersih (${payload.summary.transactionCount} transaksi)`, cols.date.x, y + 8, {
            width: 340,
            lineBreak: false,
          });
        const netSigned = `${isNetPositive ? '+' : ''}${formatCurrency(payload.summary.net, payload.currency)}`;
        doc
          .font('Helvetica-Bold')
          .fontSize(fitMoneyFontSize(netSigned, 8.8, 7.5))
          .fillColor(isNetPositive ? C.positive : C.negative)
          .text(netSigned, cols.amount.x, y + 8, {
            width: cols.amount.w,
            align: 'right',
            lineBreak: false,
          });
        doc.restore();
      }
    }

    // =========================================================
    // 6. CONSISTENT MINIMALIST FOOTER ON EVERY PAGE
    // =========================================================
    const range = doc.bufferedPageRange();
    const totalPages = range.count;
    for (let i = range.start; i < range.start + totalPages; i++) {
      doc.switchToPage(i);
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = pageH - 42;
      doc
        .moveTo(M, footerY)
        .lineTo(pageW - M, footerY)
        .lineWidth(0.5)
        .strokeColor(C.border)
        .stroke();

      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(C.inkSubtle)
        .text('Finance Fleur  •  Dokumen Keuangan Pribadi (Rahasia)', M, footerY + 10, {
          width: contentW / 2 + 40,
          lineBreak: false,
        });
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(C.inkSubtle)
        .text(`Halaman ${i - range.start + 1} dari ${totalPages}`, M, footerY + 10, {
          width: contentW,
          align: 'right',
          lineBreak: false,
        });
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();
  });
}
