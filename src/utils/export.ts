import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { Contact, MessageSlotNumber, SavedTemplate } from '../types';
import { formatDateBR, formatDateTimeBR, getLastApproachDate, getTodayISO } from './format';

function buildContactRows(contacts: Contact[]) {
  return contacts.map((contact) => {
    const lastDate = getLastApproachDate(contact);
    return {
      'Nome do Cliente': contact.name,
      'Telefone / WhatsApp': contact.phone,
      'Data 1ª Mensagem': formatDateBR(contact.messages[1]?.date),
      'Texto 1ª Mensagem': contact.messages[1]?.text || '',
      'Obs. 1ª Mensagem': contact.messages[1]?.note || '',
      'Status 1ª Mensagem': contact.messages[1]
        ? contact.messages[1].resolved
          ? 'Resolvido'
          : 'Em aberto'
        : '',
      'Data 2ª Mensagem': formatDateBR(contact.messages[2]?.date),
      'Texto 2ª Mensagem': contact.messages[2]?.text || '',
      'Obs. 2ª Mensagem': contact.messages[2]?.note || '',
      'Status 2ª Mensagem': contact.messages[2]
        ? contact.messages[2].resolved
          ? 'Resolvido'
          : 'Em aberto'
        : '',
      'Data 3ª Mensagem': formatDateBR(contact.messages[3]?.date),
      'Texto 3ª Mensagem': contact.messages[3]?.text || '',
      'Obs. 3ª Mensagem': contact.messages[3]?.note || '',
      'Status 3ª Mensagem': contact.messages[3]
        ? contact.messages[3].resolved
          ? 'Resolvido'
          : 'Em aberto'
        : '',
      'Última Abordagem': formatDateBR(lastDate),
      'Total de Registros no Histórico': contact.history.length,
      'Cadastrado em': formatDateTimeBR(contact.createdAt),
    };
  });
}

function buildHistoryRows(contacts: Contact[]) {
  const rows: Record<string, string | number>[] = [];
  for (const contact of contacts) {
    const sorted = [...contact.history].sort((a, b) =>
      b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)
    );
    for (const ev of sorted) {
      rows.push({
        'Nome do Cliente': contact.name,
        'Telefone / WhatsApp': contact.phone,
        'Etapa': `${ev.slot}ª mensagem`,
        'Data do Envio': formatDateBR(ev.date),
        'Status': ev.resolved ? 'Resolvido' : 'Em aberto',
        'Mensagem Enviada': ev.text,
        'Observação Complementar': ev.note || '',
        'Registrado em': formatDateTimeBR(ev.recordedAt),
      });
    }
  }
  return rows;
}

export function exportContactsToExcel(contacts: Contact[], filenamePrefix = 'mensagem-personalizada') {
  const wb = XLSX.utils.book_new();
  const summaryRows = buildContactRows(contacts);
  const historyRows = buildHistoryRows(contacts);

  const wsSummary = XLSX.utils.json_to_sheet(
    summaryRows.length > 0
      ? summaryRows
      : [{ 'Nome do Cliente': 'Sem registros para exportar' }]
  );
  wsSummary['!cols'] = [
    { wch: 28 },
    { wch: 20 },
    { wch: 16 },
    { wch: 40 },
    { wch: 16 },
    { wch: 40 },
    { wch: 16 },
    { wch: 40 },
    { wch: 18 },
    { wch: 18 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Contatos');

  const wsHistory = XLSX.utils.json_to_sheet(
    historyRows.length > 0
      ? historyRows
      : [{ 'Nome do Cliente': 'Sem histórico de mensagens para exportar' }]
  );
  wsHistory['!cols'] = [
    { wch: 28 },
    { wch: 20 },
    { wch: 14 },
    { wch: 16 },
    { wch: 52 },
    { wch: 22 },
  ];
  XLSX.utils.book_append_sheet(wb, wsHistory, 'Histórico Completo');

  const dateTag = formatDateBR(getTodayISO()).replace(/\//g, '-');
  XLSX.writeFile(wb, `${filenamePrefix}-${dateTag}.xlsx`);
}

function escapeCSVValue(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(';') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportContactsToCSV(contacts: Contact[], filenamePrefix = 'mensagem-personalizada') {
  const rows = buildContactRows(contacts);
  const headers = rows.length > 0 ? Object.keys(rows[0]) : ['Nome do Cliente', 'Telefone / WhatsApp'];
  const lines = [
    headers.map(escapeCSVValue).join(';'),
    ...rows.map((row) =>
      headers.map((h) => escapeCSVValue(row[h as keyof typeof row] ?? '')).join(';')
    ),
  ];

  // UTF-8 BOM + semicolon separator for seamless Excel PT-BR import
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateTag = formatDateBR(getTodayISO()).replace(/\//g, '-');
  a.href = url;
  a.download = `${filenamePrefix}-${dateTag}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportBackupJSON(contacts: Contact[], templates: SavedTemplate[]) {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    contacts,
    templates,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateTag = formatDateBR(getTodayISO()).replace(/\//g, '-');
  a.href = url;
  a.download = `backup-mensagem-personalizada-${dateTag}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseBackupJSON(rawText: string): {
  contacts: Contact[];
  templates: SavedTemplate[];
} | null {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') return null;
    if (!Array.isArray(parsed.contacts) || !Array.isArray(parsed.templates)) return null;
    return {
      contacts: parsed.contacts as Contact[],
      templates: parsed.templates as SavedTemplate[],
    };
  } catch {
    return null;
  }
}

export interface PrintableMessage {
  id: string;
  slot: MessageSlotNumber;
  text: string;
  date: string; // ISO YYYY-MM-DD
  recordedAt: string;
  note?: string;
  resolved?: boolean;
  isDraft?: boolean;
}

type DraftShape = {
  1: { text: string; date: string; note?: string };
  2: { text: string; date: string; note?: string };
  3: { text: string; date: string; note?: string };
};

/**
 * Collects EVERY message for a contact (saved history + current slots + unsaved drafts)
 * so no message (e.g. 1ª mensagem) is ever missing from the preview or printed PDF.
 */
export function collectContactMessages(
  contact: Contact,
  draft: DraftShape | undefined,
  includeAllHistory: boolean
): PrintableMessage[] {
  const result: PrintableMessage[] = [];
  const seenKey = new Set<string>();

  const makeKey = (slot: MessageSlotNumber, date: string, text: string) =>
    `${slot}::${date}::${text.trim().replace(/\s+/g, ' ')}`;

  if (includeAllHistory) {
    for (const ev of contact.history) {
      if (!ev.text || !ev.text.trim()) continue;
      const evDate = ev.date || getTodayISO();
      result.push({
        id: ev.id,
        slot: ev.slot,
        text: ev.text.trim(),
        date: evDate,
        recordedAt: ev.recordedAt || '',
        note: ev.note?.trim() || '',
        resolved: Boolean(ev.resolved),
        isDraft: false,
      });
      seenKey.add(makeKey(ev.slot, evDate, ev.text));
    }
  }

  // Also include messages stored in each independent MessageBlock
  if (Array.isArray(contact.blocks)) {
    for (const block of contact.blocks) {
      ([1, 2, 3] as MessageSlotNumber[]).forEach((slot) => {
        const slotData = block.messages[slot];
        if (slotData && slotData.text && slotData.text.trim()) {
          const slotDate = slotData.date || block.date || getTodayISO();
          const key = makeKey(slot, slotDate, slotData.text);
          if (!seenKey.has(key)) {
            result.push({
              id: `${block.id}-slot-${slot}`,
              slot,
              text: slotData.text.trim(),
              date: slotDate,
              recordedAt: slotData.savedAt || block.createdAt || '',
              note: slotData.note?.trim() || '',
              resolved: Boolean(slotData.resolved),
              isDraft: false,
            });
            seenKey.add(key);
          }
        }
      });
    }
  }

  ([1, 2, 3] as MessageSlotNumber[]).forEach((slot) => {
    const slotData = contact.messages[slot];
    if (slotData && slotData.text && slotData.text.trim()) {
      const slotDate = slotData.date || getTodayISO();
      const key = makeKey(slot, slotDate, slotData.text);
      if (!seenKey.has(key)) {
        result.push({
          id: `${contact.id}-slot-${slot}`,
          slot,
          text: slotData.text.trim(),
          date: slotDate,
          recordedAt: slotData.savedAt || '',
          note: slotData.note?.trim() || '',
          resolved: Boolean(slotData.resolved),
          isDraft: false,
        });
        seenKey.add(key);
      }
    }
  });

  if (draft) {
    ([1, 2, 3] as MessageSlotNumber[]).forEach((slot) => {
      const draftData = draft[slot];
      if (draftData && draftData.text && draftData.text.trim()) {
        const draftDate = draftData.date || getTodayISO();
        const key = makeKey(slot, draftDate, draftData.text);
        if (!seenKey.has(key)) {
          result.push({
            id: `${contact.id}-draft-${slot}`,
            slot,
            text: draftData.text.trim(),
            date: draftDate,
            recordedAt: '',
            note: draftData.note?.trim() || '',
            resolved: false,
            isDraft: true,
          });
          seenKey.add(key);
        }
      }
    });
  }

  result.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.slot !== b.slot) return a.slot - b.slot;
    return a.recordedAt.localeCompare(b.recordedAt);
  });

  return result;
}

export interface ExportPDFOptions {
  contacts: Contact[];
  drafts?: Record<string, DraftShape>;
  sendDate: string; // ISO YYYY-MM-DD
  scheduledMessage?: string;
  scheduledSlot?: MessageSlotNumber;
  includeAllHistory: boolean;
}

/**
 * Splits a multi-paragraph message into wrapped lines using the exact active font/size on doc.
 */
function wrapTextForPdf(doc: jsPDF, text: string, maxWidthMm: number): string[] {
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const paragraphs = normalized.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (para.trim() === '') {
      lines.push('');
    } else {
      const wrapped = doc.splitTextToSize(para, maxWidthMm) as string[];
      lines.push(...wrapped);
    }
  }
  return lines;
}

export function exportMessagesToPDF({
  contacts,
  drafts,
  sendDate,
  scheduledMessage,
  scheduledSlot = 1,
  includeAllHistory,
}: ExportPDFOptions): number {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const boxMarginX = marginX + 1.5;
  const boxWidth = contentWidth - 3;
  const innerPadX = 4.5;
  const textMaxWidth = boxWidth - innerPadX * 2;
  const bottomLimit = pageHeight - 16;

  // Typography metrics (mm)
  const bodyFontSize = 9.5;
  const lineHeightMm = 4.4;

  let y = 14;
  let totalMessagesPrinted = 0;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 14;
    }
  };

  // Document Header Banner
  doc.setFillColor(5, 150, 105); // Emerald 600
  doc.rect(marginX, y, contentWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('MENSAGEM PERSONALIZADA', marginX + 5, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Relatório de Clientes e Todas as Mensagens para Envio', marginX + 5, y + 15);
  doc.text(
    `Data programada para envio: ${formatDateBR(sendDate)}  |  Gerado em: ${formatDateTimeBR(
      new Date().toISOString()
    )}`,
    marginX + 5,
    y + 20.5
  );

  y += 29;

  // Compute grand total first for summary strip
  const preparedContacts = contacts.map((contact) => {
    const items = collectContactMessages(
      contact,
      drafts?.[contact.id],
      includeAllHistory
    );
    return { contact, items };
  });

  const grandTotalMessages =
    preparedContacts.reduce((acc, item) => acc + item.items.length, 0) +
    (scheduledMessage && scheduledMessage.trim() ? preparedContacts.length : 0);

  // Summary strip
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Clientes selecionados: ${contacts.length}   |   Total de mensagens: ${grandTotalMessages}   |   Data de envio: ${formatDateBR(
      sendDate
    )}`,
    marginX,
    y
  );
  y += 3;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 6;

  const slotColor = (slot: MessageSlotNumber): [number, number, number] => {
    if (slot === 1) return [37, 99, 235]; // Blue
    if (slot === 2) return [234, 88, 12]; // Orange
    return [124, 58, 237]; // Violet
  };

  const renderMessageBox = (
    headerLabel: string,
    headerColor: [number, number, number],
    bodyText: string,
    fillColor: [number, number, number],
    borderColor: [number, number, number]
  ) => {
    // CRITICAL: set font family & size BEFORE calling splitTextToSize so wrapping is exact!
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bodyFontSize);
    const wrappedLines = wrapTextForPdf(doc, bodyText, textMaxWidth);

    const headerHeight = 8.5;
    const bodyHeight = wrappedLines.length * lineHeightMm;
    const bottomPad = 3.5;
    const totalBoxHeight = headerHeight + bodyHeight + bottomPad;

    // If the whole box fits on the current page OR fits cleanly on a new page, render as a single framed card
    const maxSinglePageHeight = bottomLimit - 14;
    if (totalBoxHeight <= maxSinglePageHeight) {
      ensureSpace(totalBoxHeight + 2);

      doc.setFillColor(fillColor[0], fillColor[1], fillColor[2]);
      doc.setDrawColor(borderColor[0], borderColor[1], borderColor[2]);
      doc.setLineWidth(0.3);
      doc.roundedRect(boxMarginX, y, boxWidth, totalBoxHeight, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(headerColor[0], headerColor[1], headerColor[2]);
      doc.text(headerLabel, boxMarginX + innerPadX, y + 5.3);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
      doc.setTextColor(30, 41, 59);

      let lineY = y + headerHeight + 2.4;
      for (const line of wrappedLines) {
        if (line !== '') {
          doc.text(line, boxMarginX + innerPadX, lineY);
        }
        lineY += lineHeightMm;
      }

      y += totalBoxHeight + 3.5;
    } else {
      // Very long message spanning multiple pages: print line-by-line with page breaks and safe margins
      ensureSpace(16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(headerColor[0], headerColor[1], headerColor[2]);
      doc.text(headerLabel, boxMarginX + innerPadX, y + 4.5);
      y += 7.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
      doc.setTextColor(30, 41, 59);

      for (const line of wrappedLines) {
        ensureSpace(lineHeightMm + 1);
        if (line !== '') {
          doc.text(line, boxMarginX + innerPadX, y + 2.5);
        }
        y += lineHeightMm;
      }
      y += 4;
    }
  };

  preparedContacts.forEach(({ contact, items }, idx) => {
    const hasExtra = Boolean(scheduledMessage && scheduledMessage.trim());
    const clientMsgCount = items.length + (hasExtra ? 1 : 0);

    ensureSpace(24);

    // Client Header Box
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    const clientTitleLines = doc.splitTextToSize(
      `${idx + 1}. ${contact.name}`,
      contentWidth - 8
    ) as string[];
    const headerBoxHeight = 6 + clientTitleLines.length * 4.8 + 5.5;

    doc.setFillColor(241, 245, 249);
    doc.roundedRect(marginX, y, contentWidth, headerBoxHeight, 2, 2, 'F');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    let titleY = y + 5.5;
    for (const tl of clientTitleLines) {
      doc.text(tl, marginX + 4, titleY);
      titleY += 4.8;
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `WhatsApp: ${contact.phone}   |   Envio: ${formatDateBR(sendDate)}   |   ${clientMsgCount} ${
        clientMsgCount === 1 ? 'mensagem' : 'mensagens'
      }`,
      marginX + 4,
      titleY + 1.2
    );

    y += headerBoxHeight + 3.5;

    // 1. All client messages (1ª, 2ª, 3ª + full history + drafts)
    if (items.length === 0 && !hasExtra) {
      ensureSpace(10);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9);
      doc.text('Nenhuma mensagem registrada para este cliente.', marginX + 4, y + 4.5);
      y += 9;
    } else {
      for (const msg of items) {
        const draftSuffix = msg.isDraft ? '  (rascunho)' : '';
        const statusSuffix = msg.resolved ? '  ·  Resolvido' : '';
        const label = `${msg.slot}ª mensagem  |  Data do envio: ${formatDateBR(
          msg.date
        )}${statusSuffix}${draftSuffix}`;
        const bodyWithNote = msg.note
          ? `${msg.text}\n\nObservação complementar: ${msg.note}`
          : msg.text;
        renderMessageBox(
          label,
          msg.resolved ? [4, 120, 87] : slotColor(msg.slot),
          bodyWithNote,
          msg.resolved ? [240, 253, 244] : [255, 255, 255],
          msg.resolved ? [167, 243, 208] : [214, 222, 235]
        );
        totalMessagesPrinted += 1;
      }
    }

    // 2. Optional additional scheduled message for this send date
    if (hasExtra) {
      renderMessageBox(
        `Mensagem programada para envio em ${formatDateBR(sendDate)} (${scheduledSlot}ª mensagem)`,
        [4, 120, 87],
        scheduledMessage!.trim(),
        [236, 253, 245],
        [167, 243, 208]
      );
      totalMessagesPrinted += 1;
    }

    y += 4;
  });

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Mensagem Personalizada  ·  Página ${p} de ${totalPages}  ·  ${totalMessagesPrinted} ${
        totalMessagesPrinted === 1 ? 'mensagem impressa' : 'mensagens impressas'
      }`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const dateTag = formatDateBR(sendDate).replace(/\//g, '-');
  doc.save(`envio-mensagens-${dateTag}.pdf`);
  return totalMessagesPrinted;
}

export interface ExportTemplatesPDFOptions {
  items: {
    template: SavedTemplate;
    customNote?: string;
  }[];
  generalNote?: string;
}

export function exportTemplatesToPDF({
  items,
  generalNote = '',
}: ExportTemplatesPDFOptions): number {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const boxMarginX = marginX + 1.5;
  const boxWidth = contentWidth - 3;
  const innerPadX = 4.5;
  const textMaxWidth = boxWidth - innerPadX * 2;
  const bottomLimit = pageHeight - 16;

  const bodyFontSize = 9.5;
  const lineHeightMm = 4.4;

  let y = 14;

  const ensureSpace = (needed: number) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = 14;
    }
  };

  // Header Banner
  doc.setFillColor(5, 150, 105);
  doc.rect(marginX, y, contentWidth, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('MENSAGEM PERSONALIZADA', marginX + 5, y + 9);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('Bloco de Mensagens Selecionadas', marginX + 5, y + 15);
  doc.text(
    `Gerado em: ${formatDateTimeBR(new Date().toISOString())}  |  ${items.length} ${
      items.length === 1 ? 'mensagem selecionada' : 'mensagens selecionadas'
    }`,
    marginX + 5,
    y + 20.5
  );

  y += 29;

  // Optional General Observation Box
  const trimmedGeneral = generalNote.trim();
  if (trimmedGeneral) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bodyFontSize);
    const noteLines = wrapTextForPdf(doc, trimmedGeneral, textMaxWidth);
    const boxHeight = 8.5 + noteLines.length * lineHeightMm + 3.5;

    ensureSpace(boxHeight + 4);
    doc.setFillColor(254, 249, 195); // soft amber tint
    doc.setDrawColor(253, 224, 71);
    doc.setLineWidth(0.3);
    doc.roundedRect(boxMarginX, y, boxWidth, boxHeight, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(133, 77, 14);
    doc.text('OBSERVAÇÃO', boxMarginX + innerPadX, y + 5.3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bodyFontSize);
    doc.setTextColor(51, 65, 85);
    let lineY = y + 8.5 + 2.4;
    for (const line of noteLines) {
      if (line !== '') {
        doc.text(line, boxMarginX + innerPadX, lineY);
      }
      lineY += lineHeightMm;
    }

    y += boxHeight + 5;
  }

  // Message Cards
  items.forEach(({ template, customNote }, idx) => {
    const trimmedCustomNote = (customNote ?? '').trim();
    const savedNote = (template.note ?? '').trim();

    // Title header measurement
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    const titleLines = wrapTextForPdf(
      doc,
      `${idx + 1}. ${template.title}`,
      textMaxWidth
    );

    // Body text measurement (set font BEFORE wrapTextForPdf!)
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bodyFontSize);
    const bodyLines = wrapTextForPdf(doc, template.content.trim(), textMaxWidth);

    const combinedNoteParts: string[] = [];
    if (savedNote) combinedNoteParts.push(savedNote);
    if (trimmedCustomNote && trimmedCustomNote !== savedNote) {
      combinedNoteParts.push(trimmedCustomNote);
    }
    const finalNoteText = combinedNoteParts.join('\n');
    const noteLines = finalNoteText
      ? wrapTextForPdf(doc, `Observação: ${finalNoteText}`, textMaxWidth)
      : [];

    const categoryHeight = 5.5;
    const titleHeight = titleLines.length * 4.7;
    const dividerGap = 3.5;
    const bodyHeight = bodyLines.length * lineHeightMm;
    const noteGap = noteLines.length > 0 ? 3 : 0;
    const noteHeight = noteLines.length * lineHeightMm;
    const bottomPad = 4;

    const totalBoxHeight =
      4.5 +
      categoryHeight +
      titleHeight +
      dividerGap +
      bodyHeight +
      noteGap +
      noteHeight +
      bottomPad;

    const maxSinglePageHeight = bottomLimit - 14;
    if (totalBoxHeight <= maxSinglePageHeight) {
      ensureSpace(totalBoxHeight + 3);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(214, 222, 235);
      doc.setLineWidth(0.3);
      doc.roundedRect(boxMarginX, y, boxWidth, totalBoxHeight, 1.8, 1.8, 'FD');

      let cursorY = y + 6;

      // Category
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(4, 120, 87);
      doc.text(template.category.toUpperCase(), boxMarginX + innerPadX, cursorY);
      cursorY += categoryHeight;

      // Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      for (const tl of titleLines) {
        if (tl !== '') {
          doc.text(tl, boxMarginX + innerPadX, cursorY);
        }
        cursorY += 4.7;
      }

      // Hairline divider
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.2);
      doc.line(
        boxMarginX + innerPadX,
        cursorY - 1.5,
        boxMarginX + boxWidth - innerPadX,
        cursorY - 1.5
      );
      cursorY += dividerGap;

      // Message Body
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
      doc.setTextColor(30, 41, 59);
      for (const bl of bodyLines) {
        if (bl !== '') {
          doc.text(bl, boxMarginX + innerPadX, cursorY);
        }
        cursorY += lineHeightMm;
      }

      // Observation block inside card
      if (noteLines.length > 0) {
        cursorY += noteGap;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        for (const nl of noteLines) {
          if (nl !== '') {
            doc.text(nl, boxMarginX + innerPadX, cursorY);
          }
          cursorY += lineHeightMm;
        }
      }

      y += totalBoxHeight + 4.5;
    } else {
      // Very long template spanning multiple pages
      ensureSpace(20);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(4, 120, 87);
      doc.text(template.category.toUpperCase(), boxMarginX + innerPadX, y + 4);
      y += 6;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      for (const tl of titleLines) {
        ensureSpace(5.5);
        if (tl !== '') {
          doc.text(tl, boxMarginX + innerPadX, y + 3);
        }
        y += 4.7;
      }
      y += 2.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(bodyFontSize);
      doc.setTextColor(30, 41, 59);
      for (const bl of bodyLines) {
        ensureSpace(lineHeightMm + 1);
        if (bl !== '') {
          doc.text(bl, boxMarginX + innerPadX, y + 2.5);
        }
        y += lineHeightMm;
      }

      if (noteLines.length > 0) {
        y += 2.5;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(9);
        doc.setTextColor(71, 85, 105);
        for (const nl of noteLines) {
          ensureSpace(lineHeightMm + 1);
          if (nl !== '') {
            doc.text(nl, boxMarginX + innerPadX, y + 2.5);
          }
          y += lineHeightMm;
        }
      }
      y += 5;
    }
  });

  // Page numbers footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Mensagem Personalizada  ·  Página ${p} de ${totalPages}  ·  ${items.length} ${
        items.length === 1 ? 'mensagem exportada' : 'mensagens exportadas'
      }`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' }
    );
  }

  const dateTag = formatDateBR(getTodayISO()).replace(/\//g, '-');
  doc.save(`bloco-mensagens-${dateTag}.pdf`);
  return items.length;
}
