import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  Check,
  CheckCircle2,
  CheckSquare,
  Circle,
  Copy,
  ExternalLink,
  FileDown,
  History,
  MessageSquarePlus,
  MessageSquareText,
  Plus,
  Save,
  Search,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Contact,
  ContactDraft,
  MessageBlock,
  MessageSlotNumber,
  SavedTemplate,
} from '../types';
import {
  buildWhatsAppUrl,
  copyToClipboard,
  formatDateBR,
  getSlotMeta,
  getTodayISO,
  normalizePhone,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';
import { DateInputBR } from './DateInputBR';
import { TemplatePickerModal } from './TemplatePickerModal';

interface BlockTarget {
  contactId: string;
  blockId: string;
}

interface SelecionarMensagensViewProps {
  contacts: Contact[];
  templates: SavedTemplate[];
  drafts: Record<string, ContactDraft>;
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  initialOpenContactId?: string | null;
  onClearInitialOpenContactId?: () => void;
  onUpdateDraft: (
    contactId: string,
    slot: MessageSlotNumber,
    text: string,
    date: string,
    note?: string
  ) => void;
  onClearDraft: (contactId: string) => void;
  onSaveMessageSlot: (
    contactId: string,
    slot: MessageSlotNumber,
    text: string,
    date: string,
    note?: string,
    resolved?: boolean,
    blockId?: string | null
  ) => string;
  onSaveAllSlotsForContact: (
    contactId: string,
    draft: ContactDraft,
    blockId?: string | null
  ) => { savedCount: number; blockId: string | null };
  onToggleSlotResolved: (
    contactId: string,
    slot: MessageSlotNumber,
    resolved: boolean,
    blockId?: string | null
  ) => void;
  onDeleteMessageBlocks: (targets: BlockTarget[]) => void;
  onGoToPdf: (ids: string[]) => void;
  onGoToMessagesBlock: () => void;
  onOpenHistory: (contact: Contact) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type SlotDraftMap = {
  1: { templateId: string; text: string; date: string; note: string };
  2: { templateId: string; text: string; date: string; note: string };
  3: { templateId: string; text: string; date: string; note: string };
};

function createBlankSlotState(): SlotDraftMap {
  const today = getTodayISO();
  return {
    1: { templateId: '', text: '', date: today, note: '' },
    2: { templateId: '', text: '', date: today, note: '' },
    3: { templateId: '', text: '', date: today, note: '' },
  };
}

function matchTemplateId(text: string, templates: SavedTemplate[]): string {
  const t = text.trim();
  if (!t) return '';
  return templates.find((tpl) => tpl.content.trim() === t)?.id || '';
}

function buildSlotStateFromBlock(
  block: MessageBlock,
  templates: SavedTemplate[]
): SlotDraftMap {
  const today = getTodayISO();
  return {
    1: {
      templateId: matchTemplateId(block.messages[1]?.text || '', templates),
      text: block.messages[1]?.text || '',
      date: block.messages[1]?.date || block.date || today,
      note: block.messages[1]?.note || '',
    },
    2: {
      templateId: matchTemplateId(block.messages[2]?.text || '', templates),
      text: block.messages[2]?.text || '',
      date: block.messages[2]?.date || block.date || today,
      note: block.messages[2]?.note || '',
    },
    3: {
      templateId: matchTemplateId(block.messages[3]?.text || '', templates),
      text: block.messages[3]?.text || '',
      date: block.messages[3]?.date || block.date || today,
      note: block.messages[3]?.note || '',
    },
  };
}

function buildSlotStateFromDraft(
  draft: ContactDraft | undefined,
  templates: SavedTemplate[]
): SlotDraftMap {
  if (!draft) return createBlankSlotState();
  const today = getTodayISO();
  return {
    1: {
      templateId: matchTemplateId(draft[1]?.text || '', templates),
      text: draft[1]?.text || '',
      date: draft[1]?.date || today,
      note: draft[1]?.note || '',
    },
    2: {
      templateId: matchTemplateId(draft[2]?.text || '', templates),
      text: draft[2]?.text || '',
      date: draft[2]?.date || today,
      note: draft[2]?.note || '',
    },
    3: {
      templateId: matchTemplateId(draft[3]?.text || '', templates),
      text: draft[3]?.text || '',
      date: draft[3]?.date || today,
      note: draft[3]?.note || '',
    },
  };
}

function blockSelectionKey(contactId: string, blockId: string): string {
  return `${contactId}::${blockId}`;
}

export const SelecionarMensagensView: React.FC<SelecionarMensagensViewProps> = ({
  contacts,
  templates,
  drafts,
  selectedIds,
  onChangeSelectedIds,
  initialOpenContactId,
  onClearInitialOpenContactId,
  onUpdateDraft,
  onClearDraft,
  onSaveMessageSlot,
  onSaveAllSlotsForContact,
  onToggleSlotResolved,
  onDeleteMessageBlocks,
  onGoToPdf,
  onGoToMessagesBlock,
  onOpenHistory,
  onNotify,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  // Independent screen strictly for ONE client & ONE message block at a time
  const [openContactId, setOpenContactId] = useState<string | null>(null);
  // null = creating a BRAND-NEW independent block (never replaces existing blocks)
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [slotsState, setSlotsState] = useState<SlotDraftMap | null>(null);

  // Selected saved blocks for individual or bulk deletion
  const [selectedBlockKeys, setSelectedBlockKeys] = useState<string[]>([]);

  // Delete confirmation dialog state
  const [deleteDialog, setDeleteDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    targets: BlockTarget[];
    closeAfter?: boolean;
  } | null>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSlot, setPickerSlot] = useState<MessageSlotNumber>(1);
  const [copiedSlot, setCopiedSlot] = useState<number | null>(null);

  const openContact = useMemo(
    () => (openContactId ? contacts.find((c) => c.id === openContactId) || null : null),
    [contacts, openContactId]
  );

  const openBlock = useMemo(() => {
    if (!openContact || !editingBlockId) return null;
    return (openContact.blocks ?? []).find((b) => b.id === editingBlockId) || null;
  }, [openContact, editingBlockId]);

  const openContactBlocksCount = openContact?.blocks?.length ?? 0;
  const nextBlockNumber = useMemo(() => {
    const blocks = openContact?.blocks ?? [];
    return blocks.reduce((max, b) => Math.max(max, b.number || 0), 0) + 1;
  }, [openContact]);

  // All saved message blocks across all clients (flattened & sorted newest first)
  const allSavedBlocks = useMemo(() => {
    const rows: {
      key: string;
      contact: Contact;
      block: MessageBlock;
      filledCount: number;
      resolvedCount: number;
    }[] = [];

    for (const contact of contacts) {
      const blocks = contact.blocks ?? [];
      for (const block of blocks) {
        const filledCount = ([1, 2, 3] as MessageSlotNumber[]).filter(
          (s) => Boolean(block.messages[s]?.text?.trim())
        ).length;
        const resolvedCount = ([1, 2, 3] as MessageSlotNumber[]).filter(
          (s) => Boolean(block.messages[s]?.resolved)
        ).length;
        rows.push({
          key: blockSelectionKey(contact.id, block.id),
          contact,
          block,
          filledCount,
          resolvedCount,
        });
      }
    }

    rows.sort(
      (a, b) =>
        b.block.date.localeCompare(a.block.date) ||
        b.block.createdAt.localeCompare(a.block.createdAt)
    );
    return rows;
  }, [contacts]);

  // Clean up deleted PDF selection IDs
  useEffect(() => {
    const valid = selectedIds.filter((id) => contacts.some((c) => c.id === id));
    if (valid.length !== selectedIds.length) {
      onChangeSelectedIds(valid);
    }
  }, [contacts, selectedIds, onChangeSelectedIds]);

  // Clean up deleted block selection keys
  useEffect(() => {
    const validKeys = new Set(allSavedBlocks.map((item) => item.key));
    setSelectedBlockKeys((prev) => {
      const filtered = prev.filter((k) => validKeys.has(k));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [allSavedBlocks]);

  // If navigated directly for a specific client (e.g., from Bloco de mensagens, Cadastro, Dashboard),
  // open a NEW independent block screen (carrying draft only if present)
  useEffect(() => {
    if (initialOpenContactId) {
      const target = contacts.find((c) => c.id === initialOpenContactId);
      if (target) {
        setOpenContactId(target.id);
        setEditingBlockId(null);
        setSlotsState(buildSlotStateFromDraft(drafts[target.id], templates));
      }
      onClearInitialOpenContactId?.();
    }
  }, [initialOpenContactId, contacts, drafts, templates, onClearInitialOpenContactId]);

  // If the currently open contact was deleted externally, close its screen safely
  useEffect(() => {
    if (openContactId && !contacts.some((c) => c.id === openContactId)) {
      setOpenContactId(null);
      setEditingBlockId(null);
      setSlotsState(null);
    }
  }, [contacts, openContactId]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhone(searchQuery);
    return contacts.filter((c) => {
      if (!q) return true;
      const matchesClient =
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && c.normalizedPhone.includes(qDigits));
      const matchesBlockDate = (c.blocks ?? []).some((b) =>
        formatDateBR(b.date).includes(q)
      );
      return matchesClient || matchesBlockDate;
    });
  }, [contacts, searchQuery]);

  const filteredSavedBlocks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhone(searchQuery);
    if (!q) return allSavedBlocks;
    return allSavedBlocks.filter(({ contact, block }) => {
      return (
        contact.name.toLowerCase().includes(q) ||
        contact.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && contact.normalizedPhone.includes(qDigits)) ||
        formatDateBR(block.date).includes(q) ||
        `bloco #${block.number}`.includes(q) ||
        `bloco ${block.number}`.includes(q)
      );
    });
  }, [allSavedBlocks, searchQuery]);

  // Open a COMPLETELY NEW independent message block screen for a client (never replaces saved blocks!)
  const openNewBlockScreen = (contact: Contact, useExistingDraft = false) => {
    setOpenContactId(contact.id);
    setEditingBlockId(null);
    setSlotsState(
      useExistingDraft
        ? buildSlotStateFromDraft(drafts[contact.id], templates)
        : createBlankSlotState()
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Open an existing saved message block in its own dedicated independent screen
  const openExistingBlockScreen = (contact: Contact, block: MessageBlock) => {
    setOpenContactId(contact.id);
    setEditingBlockId(block.id);
    setSlotsState(buildSlotStateFromBlock(block, templates));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const closeClientScreen = () => {
    setOpenContactId(null);
    setEditingBlockId(null);
    setSlotsState(null);
  };

  // Next contact in current filtered order
  const currentIndex = openContact
    ? filteredContacts.findIndex((c) => c.id === openContact.id)
    : -1;
  const nextContact =
    currentIndex >= 0 && currentIndex + 1 < filteredContacts.length
      ? filteredContacts[currentIndex + 1]
      : null;

  const updateSlot = (
    slot: MessageSlotNumber,
    updates: Partial<{ templateId: string; text: string; date: string; note: string }>
  ) => {
    if (!openContact || !slotsState) return;
    const nextSlot = { ...slotsState[slot], ...updates };
    setSlotsState({ ...slotsState, [slot]: nextSlot });
    // Only auto-save drafts when composing a new block (so editing an old block won't pollute new-block drafts)
    if (!editingBlockId) {
      onUpdateDraft(openContact.id, slot, nextSlot.text, nextSlot.date, nextSlot.note);
    }
  };

  const handleSelectDropdownTemplate = (slot: MessageSlotNumber, tplId: string) => {
    if (!tplId) {
      updateSlot(slot, { templateId: '' });
      return;
    }
    const tpl = templates.find((t) => t.id === tplId);
    if (!tpl) return;
    updateSlot(slot, {
      templateId: tpl.id,
      text: tpl.content,
      note: tpl.note || slotsState?.[slot].note || '',
    });
    onNotify(`Mensagem "${tpl.title}" selecionada como ${slot}ª mensagem.`, 'info');
  };

  const handleSaveSingleSlot = (slot: MessageSlotNumber) => {
    if (!openContact || !slotsState) return;
    const data = slotsState[slot];
    if (!data.text.trim()) {
      onNotify(
        `Selecione uma mensagem pré-cadastrada ou digite o texto da ${slot}ª mensagem.`,
        'error'
      );
      return;
    }
    const sendDate = data.date || getTodayISO();
    const savedBlockId = onSaveMessageSlot(
      openContact.id,
      slot,
      data.text.trim(),
      sendDate,
      data.note.trim(),
      Boolean(openBlock?.messages[slot]?.resolved),
      editingBlockId
    );
    const wasNew = !editingBlockId;
    setEditingBlockId(savedBlockId);
    onClearDraft(openContact.id);
    onNotify(
      wasNew
        ? `${slot}ª mensagem salva em um novo bloco independente para ${openContact.name}.`
        : `${slot}ª mensagem atualizada neste bloco de ${openContact.name}.`,
      'success'
    );
  };

  const saveCurrentClientBlock = (mode: 'close' | 'next') => {
    if (!openContact || !slotsState) return;
    const draftObj: ContactDraft = {
      1: {
        text: slotsState[1].text,
        date: slotsState[1].date || getTodayISO(),
        note: slotsState[1].note,
      },
      2: {
        text: slotsState[2].text,
        date: slotsState[2].date || getTodayISO(),
        note: slotsState[2].note,
      },
      3: {
        text: slotsState[3].text,
        date: slotsState[3].date || getTodayISO(),
        note: slotsState[3].note,
      },
    };
    const wasNew = !editingBlockId;
    const { savedCount, blockId } = onSaveAllSlotsForContact(
      openContact.id,
      draftObj,
      editingBlockId
    );

    if (savedCount > 0) {
      onClearDraft(openContact.id);
      if (blockId && wasNew) {
        onNotify(
          `Novo bloco salvo para ${openContact.name} (${savedCount} ${
            savedCount === 1 ? 'mensagem' : 'mensagens'
          }) sem substituir registros anteriores.`,
          'success'
        );
      } else {
        onNotify(
          `Bloco de ${openContact.name} atualizado (${savedCount} ${
            savedCount === 1 ? 'alteração' : 'alterações'
          }).`,
          'success'
        );
      }
    }

    if (mode === 'close') {
      closeClientScreen();
    } else if (mode === 'next') {
      if (nextContact) {
        openNewBlockScreen(nextContact, false);
      } else {
        closeClientScreen();
        onNotify('Todos os clientes desta lista foram revisados!', 'info');
      }
    }
  };

  const handleCopy = async (slot: MessageSlotNumber) => {
    const text = slotsState?.[slot].text || '';
    if (!text.trim()) {
      onNotify('Selecione ou digite uma mensagem antes de copiar.', 'info');
      return;
    }
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedSlot(slot);
      onNotify('Mensagem copiada!', 'success');
      setTimeout(() => setCopiedSlot((c) => (c === slot ? null : c)), 1800);
    }
  };

  // PDF client checkboxes
  const allVisibleSelectedForPdf =
    filteredContacts.length > 0 &&
    filteredContacts.every((c) => selectedIds.includes(c.id));

  const togglePdfSelect = (id: string) => {
    onChangeSelectedIds(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id]
    );
  };

  const toggleSelectAllForPdf = () => {
    const visibleIds = filteredContacts.map((c) => c.id);
    if (allVisibleSelectedForPdf) {
      onChangeSelectedIds(selectedIds.filter((id) => !visibleIds.includes(id)));
    } else {
      onChangeSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  // Sent blocks checkboxes (for individual or bulk delete)
  const allVisibleBlocksSelected =
    filteredSavedBlocks.length > 0 &&
    filteredSavedBlocks.every((item) => selectedBlockKeys.includes(item.key));

  const toggleBlockSelect = (key: string) => {
    setSelectedBlockKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const toggleSelectAllBlocks = () => {
    const visibleKeys = filteredSavedBlocks.map((item) => item.key);
    if (allVisibleBlocksSelected) {
      setSelectedBlockKeys((prev) => prev.filter((k) => !visibleKeys.includes(k)));
    } else {
      setSelectedBlockKeys((prev) => Array.from(new Set([...prev, ...visibleKeys])));
    }
  };

  const requestDeleteSingleBlock = (
    contact: Contact,
    block: MessageBlock,
    closeAfter = false
  ) => {
    setDeleteDialog({
      title: `Apagar Bloco #${block.number} de ${contact.name}?`,
      message: `As mensagens salvas neste bloco (${formatDateBR(
        block.date
      )}) serão removidas dos blocos enviados e do histórico. O cadastro original de ${
        contact.name
      } e os outros blocos serão mantidos.`,
      confirmLabel: 'Apagar bloco',
      targets: [{ contactId: contact.id, blockId: block.id }],
      closeAfter,
    });
  };

  const requestDeleteSelectedBlocks = () => {
    const targets: BlockTarget[] = allSavedBlocks
      .filter((item) => selectedBlockKeys.includes(item.key))
      .map((item) => ({ contactId: item.contact.id, blockId: item.block.id }));
    if (targets.length === 0) return;

    setDeleteDialog({
      title: `Apagar ${targets.length} ${
        targets.length === 1 ? 'bloco selecionado' : 'blocos selecionados'
      }?`,
      message:
        'Apenas os blocos de mensagens selecionados serão removidos (junto com os registros ligados a eles no histórico). Todos os clientes continuarão cadastrados normalmente.',
      confirmLabel:
        targets.length === 1
          ? 'Apagar 1 bloco'
          : `Apagar ${targets.length} blocos`,
      targets,
    });
  };

  const confirmDeleteBlocks = () => {
    if (!deleteDialog) return;
    const count = deleteDialog.targets.length;
    onDeleteMessageBlocks(deleteDialog.targets);
    setSelectedBlockKeys((prev) => {
      const removed = new Set(
        deleteDialog.targets.map((t) => blockSelectionKey(t.contactId, t.blockId))
      );
      return prev.filter((k) => !removed.has(k));
    });
    if (deleteDialog.closeAfter) {
      closeClientScreen();
    }
    setDeleteDialog(null);
    onNotify(
      count === 1
        ? 'Bloco de mensagens apagado (cliente mantido no cadastro).'
        : `${count} blocos de mensagens apagados (clientes mantidos no cadastro).`,
      'info'
    );
  };

  // =========================================================================
  // VIEW A: INDEPENDENT DEDICATED SCREEN FOR ONE SINGLE CLIENT & ONE BLOCK
  // =========================================================================
  if (openContact && slotsState) {
    return (
      <div className="space-y-6 animate-fade-in">
        {/* Top bar returning to client list */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeClientScreen}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar para a lista e blocos enviados
          </button>

          <div className="text-xs font-mono tabular-nums text-slate-500">
            {openBlock
              ? `Editando Bloco #${openBlock.number} · ${formatDateBR(openBlock.date)}`
              : `Novo registro · Bloco #${nextBlockNumber}`}
          </div>
        </div>

        {/* Dedicated Single-Client Header */}
        <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-emerald-700">
              {openBlock
                ? `Bloco #${openBlock.number} salvo em ${formatDateBR(
                    openBlock.date
                  )} · exclusivo deste cliente`
                : `Novo bloco de mensagens (#${nextBlockNumber}) · exclusivo deste cliente`}
            </p>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 break-words">
              {openContact.name}
            </h1>
            <p className="mt-0.5 text-sm font-mono tabular-nums text-slate-600">
              WhatsApp: {openContact.phone}
            </p>
            {!openBlock && openContactBlocksCount > 0 && (
              <p className="mt-2 text-xs text-slate-600">
                Este cliente já possui{' '}
                <strong className="text-slate-800">
                  {openContactBlocksCount}{' '}
                  {openContactBlocksCount === 1 ? 'bloco salvo' : 'blocos salvos'}
                </strong>
                . Ao salvar, será criado um novo registro separado sem substituir os
                anteriores.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {openBlock && (
              <button
                type="button"
                onClick={() => openNewBlockScreen(openContact, false)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-medium text-emerald-800 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Abrir novo bloco (#{nextBlockNumber})
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenHistory(openContact)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
            >
              <History className="w-3.5 h-3.5" />
              Histórico ({openContact.history.length})
            </button>
            <button
              type="button"
              onClick={() => onGoToPdf([openContact.id])}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
            >
              <FileDown className="w-3.5 h-3.5 text-emerald-600" />
              PDF deste cliente
            </button>
          </div>
        </div>

        {templates.length === 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <span>
              Você ainda não possui mensagens no <strong>Bloco de mensagens</strong>.
            </span>
            <button
              type="button"
              onClick={onGoToMessagesBlock}
              className="font-semibold underline hover:text-amber-950 whitespace-nowrap"
            >
              Abrir Bloco de mensagens
            </button>
          </div>
        )}

        {/* 3 Independent Message Cards (1ª, 2ª, 3ª) strictly for this single block */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          {([1, 2, 3] as MessageSlotNumber[]).map((slot) => {
            const meta = getSlotMeta(slot);
            const data = slotsState[slot];
            const savedSlot = openBlock?.messages[slot] ?? null;
            const isResolved = Boolean(savedSlot?.resolved);
            const isCopied = copiedSlot === slot;

            return (
              <div
                key={slot}
                className={`rounded-2xl border p-5 flex flex-col gap-3.5 transition-colors ${
                  isResolved
                    ? 'bg-emerald-50/40 border-emerald-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                {/* Header */}
                <div className="pb-3 border-b border-slate-100 flex items-start justify-between gap-2">
                  <div>
                    <h2
                      className={`text-base font-bold ${
                        isResolved ? 'text-emerald-800' : meta.textClass
                      }`}
                    >
                      {meta.label}
                      {isResolved && (
                        <span className="ml-2 text-xs font-semibold text-emerald-700">
                          · Resolvido
                        </span>
                      )}
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {savedSlot
                        ? `Salva neste bloco em ${formatDateBR(savedSlot.date)}`
                        : 'Nova mensagem neste bloco'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setPickerSlot(slot);
                      setPickerOpen(true);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 whitespace-nowrap shrink-0"
                  >
                    <BookMarked className="w-3.5 h-3.5 text-emerald-600" />
                    Buscar
                  </button>
                </div>

                {/* Preset Message Selector */}
                <div>
                  <label
                    htmlFor={`single-preset-${slot}`}
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Mensagem pré-cadastrada
                  </label>
                  <select
                    id={`single-preset-${slot}`}
                    value={data.templateId}
                    onChange={(e) => handleSelectDropdownTemplate(slot, e.target.value)}
                    className={`w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 focus:outline-none focus:ring-2 transition-colors ${meta.ringClass}`}
                  >
                    <option value="">
                      {templates.length > 0
                        ? `Escolher texto para ${meta.label}...`
                        : 'Nenhuma mensagem cadastrada'}
                    </option>
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        [{tpl.category}] {tpl.title}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Textarea */}
                <div className="flex-1">
                  <label
                    htmlFor={`single-text-${slot}`}
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Texto da {meta.label}
                  </label>
                  <textarea
                    id={`single-text-${slot}`}
                    rows={6}
                    value={data.text}
                    onChange={(e) =>
                      updateSlot(slot, { text: e.target.value, templateId: '' })
                    }
                    placeholder={`Escolha uma mensagem acima ou cole aqui o texto da ${meta.label}...`}
                    className={`w-full p-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 transition-colors ${meta.ringClass}`}
                  />
                </div>

                {/* Send Date */}
                <div>
                  <label
                    htmlFor={`single-date-${slot}`}
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Data do envio (DD/MM/AAAA)
                  </label>
                  <DateInputBR
                    id={`single-date-${slot}`}
                    value={data.date}
                    onChange={(iso) => updateSlot(slot, { date: iso })}
                  />
                </div>

                {/* Observação complementar */}
                <div>
                  <label
                    htmlFor={`single-note-${slot}`}
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Observação complementar
                  </label>
                  <textarea
                    id={`single-note-${slot}`}
                    rows={2}
                    value={data.note}
                    onChange={(e) => updateSlot(slot, { note: e.target.value })}
                    placeholder="Anotação complementar sobre esta mensagem (opcional)..."
                    className="w-full p-2.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 placeholder:text-slate-400 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors"
                  />
                </div>

                {/* Actions */}
                <div className="pt-1 space-y-2">
                  <button
                    type="button"
                    onClick={() => handleSaveSingleSlot(slot)}
                    className={`w-full h-10 inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium transition-colors ${meta.btnClass}`}
                  >
                    <Save className="w-4 h-4" />
                    Salvar {meta.shortLabel}
                  </button>

                  {/* Resolved toggle — keeps original client untouched */}
                  <button
                    type="button"
                    disabled={!savedSlot || !openBlock}
                    onClick={() => {
                      if (!savedSlot || !openBlock) return;
                      const nextVal = !isResolved;
                      onToggleSlotResolved(openContact.id, slot, nextVal, openBlock.id);
                      onNotify(
                        nextVal
                          ? `${meta.label} marcada como resolvida neste bloco (cliente mantido).`
                          : `${meta.label} reaberta neste bloco.`,
                        'info'
                      );
                    }}
                    className={`w-full h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-medium transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      isResolved
                        ? 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-800'
                    }`}
                  >
                    {isResolved ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Resolvido (cliente mantido)
                      </>
                    ) : (
                      <>
                        <Circle className="w-3.5 h-3.5" />
                        Marcar como resolvido
                      </>
                    )}
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(slot)}
                      className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                    >
                      {isCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          Copiar
                        </>
                      )}
                    </button>

                    <a
                      href={buildWhatsAppUrl(openContact.phone, data.text)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-xs font-medium text-emerald-800 transition-colors whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Bottom Footer Action Bar */}
        <div className="sticky bottom-3 z-20 rounded-2xl bg-white/95 backdrop-blur border border-slate-200 shadow-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={closeClientScreen}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition-colors whitespace-nowrap"
            >
              Voltar à lista
            </button>

            {openBlock && (
              <button
                type="button"
                onClick={() => requestDeleteSingleBlock(openContact, openBlock, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-sm font-medium text-red-700 transition-colors whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                Apagar este bloco
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => saveCurrentClientBlock('close')}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              {openBlock ? 'Salvar alterações e fechar' : 'Salvar novo bloco e fechar'}
            </button>

            {nextContact && (
              <button
                type="button"
                onClick={() => saveCurrentClientBlock('next')}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
              >
                Salvar e abrir próximo
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <TemplatePickerModal
          open={pickerOpen}
          targetSlot={pickerSlot}
          templates={templates}
          onSelect={(tpl) => {
            updateSlot(pickerSlot, {
              templateId: tpl.id,
              text: tpl.content,
              note: tpl.note || slotsState[pickerSlot].note,
            });
            onNotify(
              `Mensagem "${tpl.title}" inserida como ${pickerSlot}ª mensagem.`,
              'info'
            );
          }}
          onClose={() => setPickerOpen(false)}
        />

        <ConfirmDialog
          open={Boolean(deleteDialog)}
          title={deleteDialog?.title || ''}
          description={deleteDialog?.message || ''}
          confirmLabel={deleteDialog?.confirmLabel || 'Apagar'}
          onConfirm={confirmDeleteBlocks}
          onCancel={() => setDeleteDialog(null)}
        />
      </div>
    );
  }

  // =========================================================================
  // VIEW B: CLIENTS LIST + SENT MESSAGE BLOCKS (WITH INDIVIDUAL & BULK DELETE)
  // =========================================================================
  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Selecionar e enviar
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cada bloco de mensagens é salvo de forma independente por cliente. Você pode
            abrir um novo bloco sem substituir os anteriores ou apagar blocos enviados.
          </p>
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => onGoToPdf(selectedIds)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <FileDown className="w-4 h-4 text-emerald-400" />
            Gerar PDF dos marcados ({selectedIds.length})
          </button>
        )}
      </div>

      {/* Search Bar & PDF selection helper */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-lg">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar cliente por nome, telefone ou data (DD/MM/AAAA)..."
            className="w-full h-10 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
              aria-label="Limpar busca"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {filteredContacts.length > 0 && (
          <div className="flex items-center gap-3 text-xs">
            <span className="text-slate-500 font-mono tabular-nums">
              {filteredContacts.length}{' '}
              {filteredContacts.length === 1 ? 'cliente' : 'clientes'} ·{' '}
              {filteredSavedBlocks.length}{' '}
              {filteredSavedBlocks.length === 1 ? 'bloco salvo' : 'blocos salvos'}
            </span>
            <button
              type="button"
              onClick={toggleSelectAllForPdf}
              className="font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
            >
              {allVisibleSelectedForPdf
                ? 'Desmarcar seleção p/ PDF'
                : 'Marcar todos p/ PDF'}
            </button>
          </div>
        )}
      </div>

      {/* Section 1: Clients (Always opens a fresh NEW independent block) */}
      {filteredContacts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {contacts.length === 0
              ? 'Nenhum cliente cadastrado ainda'
              : 'Nenhum cliente encontrado na busca'}
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            {contacts.length === 0
              ? 'Cadastre seus clientes primeiro na aba Cadastro de clientes para criar blocos independentes de mensagens.'
              : 'Tente buscar por outro nome, telefone ou data.'}
          </p>
        </div>
      ) : (
        <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden divide-y divide-slate-100">
          {filteredContacts.map((contact, idx) => {
            const isCheckedForPdf = selectedIds.includes(contact.id);
            const blocks = contact.blocks ?? [];
            const latestBlock = [...blocks].sort(
              (a, b) =>
                b.date.localeCompare(a.date) ||
                b.createdAt.localeCompare(a.createdAt)
            )[0];
            const hasDraft = ([1, 2, 3] as MessageSlotNumber[]).some((s) =>
              Boolean(drafts[contact.id]?.[s]?.text?.trim())
            );

            return (
              <div
                key={contact.id}
                className={`p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                  isCheckedForPdf ? 'bg-emerald-50/40' : 'hover:bg-slate-50/80'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => togglePdfSelect(contact.id)}
                    className="mt-1 text-slate-400 hover:text-emerald-600 shrink-0"
                    title="Marcar para exportar PDF"
                    aria-label={`Marcar ${contact.name} para PDF`}
                  >
                    {isCheckedForPdf ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-mono tabular-nums text-slate-400">
                        {idx + 1}.
                      </span>
                      <button
                        type="button"
                        onClick={() => openNewBlockScreen(contact, hasDraft)}
                        className="text-sm sm:text-base font-bold text-slate-900 hover:text-emerald-700 transition-colors text-left"
                      >
                        {contact.name}
                      </button>
                      {hasDraft && (
                        <span className="text-[11px] font-medium text-amber-700">
                          · rascunho de novo bloco
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                      {contact.phone}
                    </p>

                    <p className="mt-1.5 text-xs text-slate-600">
                      {blocks.length === 0 ? (
                        <span className="text-slate-400">Nenhum bloco salvo ainda</span>
                      ) : (
                        <>
                          <span className="font-semibold text-slate-800">
                            {blocks.length}{' '}
                            {blocks.length === 1
                              ? 'bloco salvo'
                              : 'blocos salvos'}
                          </span>
                          {latestBlock && (
                            <span className="text-slate-500">
                              {' '}
                              · Último em {formatDateBR(latestBlock.date)}
                            </span>
                          )}
                        </>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 md:pl-0">
                  <button
                    type="button"
                    onClick={() => onOpenHistory(contact)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                  >
                    <History className="w-3.5 h-3.5" />
                    Histórico ({contact.history.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => openNewBlockScreen(contact, hasDraft)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <MessageSquarePlus className="w-3.5 h-3.5" />
                    {hasDraft ? 'Continuar novo bloco' : 'Novo bloco de mensagens'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Section 2: Blocos de mensagens enviadas (independent records with single & bulk delete) */}
      {allSavedBlocks.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                <MessageSquareText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">
                  Blocos de mensagens enviadas
                </h2>
                <p className="text-xs text-slate-500">
                  Apagar um bloco remove apenas aquele registro — o cadastro do cliente é
                  sempre mantido.
                </p>
              </div>
            </div>

            {filteredSavedBlocks.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={toggleSelectAllBlocks}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                >
                  {allVisibleBlocksSelected ? (
                    <CheckSquare className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Square className="w-3.5 h-3.5 text-slate-400" />
                  )}
                  {allVisibleBlocksSelected
                    ? 'Desmarcar todos'
                    : 'Selecionar todos'}
                </button>

                {selectedBlockKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={requestDeleteSelectedBlocks}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Apagar selecionados ({selectedBlockKeys.length})
                  </button>
                )}
              </div>
            )}
          </div>

          {filteredSavedBlocks.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Nenhum bloco salvo corresponde à busca atual.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredSavedBlocks.map(({ key, contact, block, filledCount }) => {
                const isSelected = selectedBlockKeys.includes(key);
                return (
                  <div
                    key={key}
                    className={`px-4 sm:px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-red-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleBlockSelect(key)}
                        className="mt-1 text-slate-400 hover:text-red-600 shrink-0"
                        title="Selecionar este bloco para apagar"
                        aria-label={`Selecionar Bloco #${block.number} de ${contact.name}`}
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-red-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="text-sm font-bold text-slate-900">
                            {contact.name}
                          </span>
                          <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700">
                            Bloco #{block.number} · {formatDateBR(block.date)}
                          </span>
                        </div>

                        <p className="text-xs font-mono tabular-nums text-slate-500 mt-0.5">
                          {contact.phone} · {filledCount}{' '}
                          {filledCount === 1 ? 'mensagem' : 'mensagens'} neste bloco
                        </p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          {([1, 2, 3] as MessageSlotNumber[]).map((s) => {
                            const slot = block.messages[s];
                            if (!slot) {
                              return (
                                <span key={s} className="text-slate-400">
                                  {s}ª: —
                                </span>
                              );
                            }
                            return (
                              <span
                                key={s}
                                className={
                                  slot.resolved
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-slate-700'
                                }
                              >
                                {s}ª:{' '}
                                {slot.resolved
                                  ? `Resolvido (${formatDateBR(slot.date)})`
                                  : formatDateBR(slot.date)}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 pl-7 md:pl-0">
                      <button
                        type="button"
                        onClick={() => openExistingBlockScreen(contact, block)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 text-emerald-600" />
                        Abrir bloco
                      </button>

                      <button
                        type="button"
                        onClick={() => requestDeleteSingleBlock(contact, block)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-xs font-medium text-red-700 transition-colors whitespace-nowrap"
                        aria-label={`Apagar Bloco #${block.number} de ${contact.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Apagar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <ConfirmDialog
        open={Boolean(deleteDialog)}
        title={deleteDialog?.title || ''}
        description={deleteDialog?.message || ''}
        confirmLabel={deleteDialog?.confirmLabel || 'Apagar'}
        onConfirm={confirmDeleteBlocks}
        onCancel={() => setDeleteDialog(null)}
      />
    </div>
  );
};
