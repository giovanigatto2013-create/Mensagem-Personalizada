import React, { useCallback, useEffect, useState } from 'react';
import {
  BookMarked,
  CheckCircle2,
  FileDown,
  History,
  Info,
  LayoutDashboard,
  ListChecks,
  Menu,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import {
  AppTab,
  Contact,
  ContactDraft,
  HistoryEvent,
  MessageBlock,
  MessageSlotNumber,
  SavedTemplate,
  ToastMessage,
} from './types';
import {
  loadContacts,
  loadDrafts,
  loadTemplates,
  migrateContactBlocks,
  saveContacts,
  saveDrafts,
  saveTemplates,
} from './data/storage';
import {
  formatPhoneBR,
  generateId,
  getTodayISO,
  normalizePhone,
} from './utils/format';
import { exportBackupJSON, parseBackupJSON } from './utils/export';
import { DashboardView } from './components/DashboardView';
import { CadastroClientesView } from './components/CadastroClientesView';
import { SelecionarMensagensView } from './components/SelecionarMensagensView';
import { HistoricoView } from './components/HistoricoView';
import { EnvioPdfView } from './components/EnvioPdfView';
import { MinhasMensagensView } from './components/MinhasMensagensView';
import { ContactHistoryModal } from './components/ContactHistoryModal';
import { PWAInstallButton } from './components/PWAInstallButton';

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'cadastro', label: 'Cadastro de clientes', icon: UserPlus },
  { id: 'mensagens', label: 'Bloco de mensagens', icon: BookMarked },
  { id: 'selecionar', label: 'Selecionar e enviar', icon: ListChecks },
  { id: 'historico', label: 'Histórico', icon: History },
  { id: 'envio', label: 'Envio e PDF', icon: FileDown },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('cadastro');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [contacts, setContacts] = useState<Contact[]>(() => loadContacts());
  const [templates, setTemplates] = useState<SavedTemplate[]>(() => loadTemplates());
  const [drafts, setDrafts] = useState<Record<string, ContactDraft>>(() => loadDrafts());

  const [activeContactId, setActiveContactId] = useState<string | null>(() => {
    const initial = loadContacts();
    return initial[0]?.id ?? null;
  });

  const [historyContactId, setHistoryContactId] = useState<string | null>(null);
  const [selectTabIds, setSelectTabIds] = useState<string[]>([]);
  const [openSelectContactId, setOpenSelectContactId] = useState<string | null>(null);
  const [pdfSelectedIds, setPdfSelectedIds] = useState<string[]>([]);
  const [pdfSendDate, setPdfSendDate] = useState<string>(() => getTodayISO());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist to localStorage whenever state changes
  useEffect(() => {
    saveContacts(contacts);
  }, [contacts]);

  useEffect(() => {
    saveTemplates(templates);
  }, [templates]);

  useEffect(() => {
    saveDrafts(drafts);
  }, [drafts]);

  const notify = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'success') => {
      const id = generateId();
      setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3200);
    },
    []
  );

  // Sync helper: ensure contact.messages reflects the latest record per slot from history
  const rebuildCurrentMessages = (history: HistoryEvent[]) => {
    const pickLatest = (slot: MessageSlotNumber) => {
      const list = history
        .filter((h) => h.slot === slot)
        .sort(
          (a, b) =>
            b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)
        );
      if (list.length === 0) return null;
      return {
        text: list[0].text,
        date: list[0].date,
        savedAt: list[0].recordedAt,
        note: list[0].note || '',
        resolved: Boolean(list[0].resolved),
        resolvedAt: list[0].resolvedAt,
      };
    };
    return {
      1: pickLatest(1),
      2: pickLatest(2),
      3: pickLatest(3),
    };
  };

  // Contact CRUD
  const handleAddContact = useCallback(
    (name: string, phone: string) => {
      const trimmedName = name.trim();
      const norm = normalizePhone(phone);

      if (!trimmedName) {
        return { ok: false, error: 'Informe o nome do cliente.' };
      }
      if (norm.length < 8) {
        return { ok: false, error: 'Informe um número de telefone/WhatsApp válido.' };
      }

      const duplicate = contacts.find((c) => c.normalizedPhone === norm);
      if (duplicate) {
        return {
          ok: false,
          error: `Este telefone já está cadastrado para ${duplicate.name}.`,
        };
      }

      const now = new Date().toISOString();
      const newContact: Contact = {
        id: generateId(),
        name: trimmedName,
        phone: formatPhoneBR(norm),
        normalizedPhone: norm,
        createdAt: now,
        updatedAt: now,
        messages: { 1: null, 2: null, 3: null },
        blocks: [],
        history: [],
      };

      setContacts((prev) => [newContact, ...prev]);
      return { ok: true, contactId: newContact.id };
    },
    [contacts]
  );

  const handleAddContactsBatch = useCallback(
    (entries: { name: string; phone: string }[]) => {
      const existingNorms = new Set(contacts.map((c) => c.normalizedPhone));
      const now = new Date().toISOString();
      const addedList: Contact[] = [];
      let skipped = 0;

      for (const entry of entries) {
        const trimmedName = entry.name.trim();
        const norm = normalizePhone(entry.phone);
        if (!trimmedName || norm.length < 8 || existingNorms.has(norm)) {
          skipped += 1;
          continue;
        }
        existingNorms.add(norm);
        addedList.push({
          id: generateId(),
          name: trimmedName,
          phone: formatPhoneBR(norm),
          normalizedPhone: norm,
          createdAt: now,
          updatedAt: now,
          messages: { 1: null, 2: null, 3: null },
          blocks: [],
          history: [],
        });
      }

      if (addedList.length > 0) {
        setContacts((prev) => [...addedList, ...prev]);
      }
      return {
        added: addedList.length,
        skipped,
        firstId: addedList[0]?.id,
      };
    },
    [contacts]
  );

  const handleUpdateContactInfo = useCallback(
    (id: string, name: string, phone: string) => {
      const trimmedName = name.trim();
      const norm = normalizePhone(phone);
      if (!trimmedName) {
        return { ok: false, error: 'O nome do cliente não pode ficar vazio.' };
      }
      if (norm.length < 8) {
        return { ok: false, error: 'Informe um telefone/WhatsApp válido.' };
      }
      const duplicate = contacts.find(
        (c) => c.id !== id && c.normalizedPhone === norm
      );
      if (duplicate) {
        return {
          ok: false,
          error: `Este número já pertence ao contato ${duplicate.name}.`,
        };
      }

      setContacts((prev) =>
        prev.map((c) =>
          c.id === id
            ? {
                ...c,
                name: trimmedName,
                phone: formatPhoneBR(norm),
                normalizedPhone: norm,
                updatedAt: new Date().toISOString(),
              }
            : c
        )
      );
      return { ok: true };
    },
    [contacts]
  );

  const handleDeleteContact = useCallback((id: string) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    setDrafts((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
    setHistoryContactId((curr) => (curr === id ? null : curr));
  }, []);

  // Draft editing (auto-saved cleanly in localStorage)
  const handleUpdateDraft = useCallback(
    (
      contactId: string,
      slot: MessageSlotNumber,
      text: string,
      date: string,
      note = ''
    ) => {
      setDrafts((prev) => {
        const contact = contacts.find((c) => c.id === contactId);
        const today = getTodayISO();
        const base: ContactDraft = prev[contactId] ?? {
          1: {
            text: contact?.messages[1]?.text ?? '',
            date: contact?.messages[1]?.date ?? today,
            note: contact?.messages[1]?.note ?? '',
          },
          2: {
            text: contact?.messages[2]?.text ?? '',
            date: contact?.messages[2]?.date ?? today,
            note: contact?.messages[2]?.note ?? '',
          },
          3: {
            text: contact?.messages[3]?.text ?? '',
            date: contact?.messages[3]?.date ?? today,
            note: contact?.messages[3]?.note ?? '',
          },
        };
        return {
          ...prev,
          [contactId]: {
            ...base,
            [slot]: { text, date, note },
          },
        };
      });
    },
    [contacts]
  );

  const handleClearDraft = useCallback((contactId: string) => {
    setDrafts((prev) => {
      if (!prev[contactId]) return prev;
      const next = { ...prev };
      delete next[contactId];
      return next;
    });
  }, []);

  const getNextBlockNumber = (blocks: MessageBlock[]) =>
    blocks.reduce((max, b) => Math.max(max, b.number || 0), 0) + 1;

  // Save a single slot inside a specific MessageBlock (or create a brand-new independent block!)
  const handleSaveMessageSlot = useCallback(
    (
      contactId: string,
      slot: MessageSlotNumber,
      text: string,
      date: string,
      note = '',
      resolved = false,
      blockId?: string | null
    ): string => {
      const now = new Date().toISOString();
      const target = contacts.find((c) => c.id === contactId);
      const existingBlocks = target?.blocks ?? [];
      const existingBlock = blockId
        ? existingBlocks.find((b) => b.id === blockId)
        : undefined;
      const targetBlockId = existingBlock ? existingBlock.id : generateId();
      const cleanNote = note.trim();
      const cleanDate = date || getTodayISO();

      const event: HistoryEvent = {
        id: generateId(),
        blockId: targetBlockId,
        slot,
        text,
        date: cleanDate,
        note: cleanNote,
        resolved,
        resolvedAt: resolved ? now : undefined,
        recordedAt: now,
      };

      const slotEntry = {
        text,
        date: cleanDate,
        savedAt: now,
        note: cleanNote,
        resolved,
        resolvedAt: resolved ? now : undefined,
      };

      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contactId) return c;
          const blocks = c.blocks ?? [];
          const foundIdx = blocks.findIndex((b) => b.id === targetBlockId);
          let nextBlocks: MessageBlock[];
          if (foundIdx >= 0) {
            nextBlocks = blocks.map((b, i) =>
              i === foundIdx
                ? {
                    ...b,
                    updatedAt: now,
                    messages: {
                      ...b.messages,
                      [slot]: slotEntry,
                    },
                  }
                : b
            );
          } else {
            const newBlock: MessageBlock = {
              id: targetBlockId,
              number: getNextBlockNumber(blocks),
              date: cleanDate,
              createdAt: now,
              updatedAt: now,
              messages: {
                1: slot === 1 ? slotEntry : null,
                2: slot === 2 ? slotEntry : null,
                3: slot === 3 ? slotEntry : null,
              },
            };
            nextBlocks = [newBlock, ...blocks];
          }
          const nextHistory = [event, ...c.history];
          return {
            ...c,
            updatedAt: now,
            blocks: nextBlocks,
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );

      return targetBlockId;
    },
    [contacts]
  );

  // Save all non-empty slots as either an update to an existing block OR a brand-new independent block
  const handleSaveAllSlotsForContact = useCallback(
    (
      contactId: string,
      draft: ContactDraft,
      blockId?: string | null
    ): { savedCount: number; blockId: string | null } => {
      const target = contacts.find((c) => c.id === contactId);
      if (!target) return { savedCount: 0, blockId: null };

      const existingBlocks = target.blocks ?? [];
      const existingBlock = blockId
        ? existingBlocks.find((b) => b.id === blockId)
        : undefined;
      const now = new Date().toISOString();
      const targetBlockId = existingBlock ? existingBlock.id : generateId();

      const newEvents: HistoryEvent[] = [];
      const nextBlockMessages: MessageBlock['messages'] = existingBlock
        ? { ...existingBlock.messages }
        : { 1: null, 2: null, 3: null };
      const filledDates: string[] = [];

      ([1, 2, 3] as MessageSlotNumber[]).forEach((slot) => {
        const text = draft[slot].text.trim();
        const date = draft[slot].date || getTodayISO();
        const note = (draft[slot].note || '').trim();
        if (!text) return;

        filledDates.push(date);
        const prevSlot = existingBlock?.messages[slot] ?? null;
        if (
          prevSlot &&
          prevSlot.text === text &&
          prevSlot.date === date &&
          (prevSlot.note || '') === note
        ) {
          return;
        }

        const resolved = Boolean(prevSlot?.resolved);
        nextBlockMessages[slot] = {
          text,
          date,
          savedAt: now,
          note,
          resolved,
          resolvedAt: resolved ? prevSlot?.resolvedAt || now : undefined,
        };

        newEvents.push({
          id: generateId(),
          blockId: targetBlockId,
          slot,
          text,
          date,
          note,
          resolved,
          resolvedAt: resolved ? prevSlot?.resolvedAt || now : undefined,
          recordedAt: now,
        });
      });

      if (newEvents.length === 0) {
        return { savedCount: 0, blockId: existingBlock ? existingBlock.id : null };
      }

      const primaryDate = filledDates.sort()[0] || existingBlock?.date || getTodayISO();

      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contactId) return c;
          const blocks = c.blocks ?? [];
          const foundIdx = blocks.findIndex((b) => b.id === targetBlockId);
          let nextBlocks: MessageBlock[];
          if (foundIdx >= 0) {
            nextBlocks = blocks.map((b, i) =>
              i === foundIdx
                ? {
                    ...b,
                    date: b.date || primaryDate,
                    updatedAt: now,
                    messages: nextBlockMessages,
                  }
                : b
            );
          } else {
            const newBlock: MessageBlock = {
              id: targetBlockId,
              number: getNextBlockNumber(blocks),
              date: primaryDate,
              createdAt: now,
              updatedAt: now,
              messages: nextBlockMessages,
            };
            nextBlocks = [newBlock, ...blocks];
          }
          const nextHistory = [...newEvents, ...c.history];
          return {
            ...c,
            updatedAt: now,
            blocks: nextBlocks,
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );

      return { savedCount: newEvents.length, blockId: targetBlockId };
    },
    [contacts]
  );

  const handleBatchSaveMessage = useCallback(
    (
      contactIds: string[],
      slot: MessageSlotNumber,
      text: string,
      date: string,
      note = '',
      resolved = false
    ) => {
      const now = new Date().toISOString();
      const idSet = new Set(contactIds);
      const cleanNote = note.trim();
      const cleanDate = date || getTodayISO();

      setContacts((prev) =>
        prev.map((c) => {
          if (!idSet.has(c.id)) return c;
          const blocks = c.blocks ?? [];
          const newBlockId = generateId();
          const slotEntry = {
            text,
            date: cleanDate,
            savedAt: now,
            note: cleanNote,
            resolved,
            resolvedAt: resolved ? now : undefined,
          };
          const newBlock: MessageBlock = {
            id: newBlockId,
            number: getNextBlockNumber(blocks),
            date: cleanDate,
            createdAt: now,
            updatedAt: now,
            messages: {
              1: slot === 1 ? slotEntry : null,
              2: slot === 2 ? slotEntry : null,
              3: slot === 3 ? slotEntry : null,
            },
          };
          const event: HistoryEvent = {
            id: generateId(),
            blockId: newBlockId,
            slot,
            text,
            date: cleanDate,
            note: cleanNote,
            resolved,
            resolvedAt: resolved ? now : undefined,
            recordedAt: now,
          };
          const nextHistory = [event, ...c.history];
          return {
            ...c,
            updatedAt: now,
            blocks: [newBlock, ...blocks],
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );
    },
    []
  );

  // Toggle "Resolvido" status for a specific message slot inside a specific block (never deletes the client!)
  const handleToggleSlotResolved = useCallback(
    (
      contactId: string,
      slot: MessageSlotNumber,
      resolved: boolean,
      blockId?: string | null
    ) => {
      const now = new Date().toISOString();
      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contactId) return c;
          const blocks = c.blocks ?? [];
          const nextBlocks = blockId
            ? blocks.map((b) => {
                if (b.id !== blockId || !b.messages[slot]) return b;
                return {
                  ...b,
                  updatedAt: now,
                  messages: {
                    ...b.messages,
                    [slot]: {
                      ...b.messages[slot]!,
                      resolved,
                      resolvedAt: resolved ? now : undefined,
                    },
                  },
                };
              })
            : blocks;

          const matchingHistory = c.history
            .filter((h) => h.slot === slot && (!blockId || h.blockId === blockId))
            .sort(
              (a, b) =>
                b.date.localeCompare(a.date) ||
                b.recordedAt.localeCompare(a.recordedAt)
            );
          const latestId = matchingHistory[0]?.id;
          const nextHistory = latestId
            ? c.history.map((ev) =>
                ev.id === latestId
                  ? {
                      ...ev,
                      resolved,
                      resolvedAt: resolved ? now : undefined,
                    }
                  : ev
              )
            : c.history;
          return {
            ...c,
            updatedAt: now,
            blocks: nextBlocks,
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );
    },
    []
  );

  // Delete one or multiple independent message blocks (NEVER deletes the original client!)
  const handleDeleteMessageBlocks = useCallback(
    (targets: { contactId: string; blockId: string }[]) => {
      if (targets.length === 0) return;
      const byContact = new Map<string, Set<string>>();
      for (const t of targets) {
        if (!byContact.has(t.contactId)) {
          byContact.set(t.contactId, new Set());
        }
        byContact.get(t.contactId)!.add(t.blockId);
      }

      const now = new Date().toISOString();
      setContacts((prev) =>
        prev.map((c) => {
          const blockIdsToDelete = byContact.get(c.id);
          if (!blockIdsToDelete || blockIdsToDelete.size === 0) return c;
          const nextBlocks = (c.blocks ?? []).filter(
            (b) => !blockIdsToDelete.has(b.id)
          );
          const nextHistory = c.history.filter(
            (ev) => !ev.blockId || !blockIdsToDelete.has(ev.blockId)
          );
          return {
            ...c,
            updatedAt: now,
            blocks: nextBlocks,
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );
    },
    []
  );

  // History event edit/resolve/delete (also keeps linked MessageBlock synced)
  const handleUpdateHistoryEvent = useCallback(
    (
      contactId: string,
      eventId: string,
      updates: { text: string; date: string; note?: string; resolved?: boolean }
    ) => {
      const now = new Date().toISOString();
      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contactId) return c;
          const targetEvent = c.history.find((ev) => ev.id === eventId);
          const nextHistory = c.history.map((ev) =>
            ev.id === eventId
              ? {
                  ...ev,
                  ...updates,
                  resolvedAt:
                    updates.resolved !== undefined
                      ? updates.resolved
                        ? ev.resolvedAt || now
                        : undefined
                      : ev.resolvedAt,
                }
              : ev
          );
          const nextBlocks = (c.blocks ?? []).map((b) => {
            if (!targetEvent?.blockId || b.id !== targetEvent.blockId) return b;
            const slotHistory = nextHistory
              .filter(
                (h) => h.blockId === b.id && h.slot === targetEvent.slot
              )
              .sort(
                (a, b) =>
                  b.date.localeCompare(a.date) ||
                  b.recordedAt.localeCompare(a.recordedAt)
              );
            const latest = slotHistory[0];
            return {
              ...b,
              updatedAt: now,
              messages: {
                ...b.messages,
                [targetEvent.slot]: latest
                  ? {
                      text: latest.text,
                      date: latest.date,
                      savedAt: latest.recordedAt,
                      note: latest.note || '',
                      resolved: Boolean(latest.resolved),
                      resolvedAt: latest.resolvedAt,
                    }
                  : null,
              },
            };
          });
          return {
            ...c,
            updatedAt: now,
            blocks: nextBlocks,
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );
    },
    []
  );

  const handleDeleteHistoryEvent = useCallback(
    (contactId: string, eventId: string) => {
      const now = new Date().toISOString();
      setContacts((prev) =>
        prev.map((c) => {
          if (c.id !== contactId) return c;
          const targetEvent = c.history.find((ev) => ev.id === eventId);
          const nextHistory = c.history.filter((ev) => ev.id !== eventId);
          const nextBlocks = (c.blocks ?? [])
            .map((b) => {
              if (!targetEvent?.blockId || b.id !== targetEvent.blockId) return b;
              const slotHistory = nextHistory
                .filter(
                  (h) => h.blockId === b.id && h.slot === targetEvent.slot
                )
                .sort(
                  (a, b) =>
                    b.date.localeCompare(a.date) ||
                    b.recordedAt.localeCompare(a.recordedAt)
                );
              const latest = slotHistory[0];
              return {
                ...b,
                updatedAt: now,
                messages: {
                  ...b.messages,
                  [targetEvent.slot]: latest
                    ? {
                        text: latest.text,
                        date: latest.date,
                        savedAt: latest.recordedAt,
                        note: latest.note || '',
                        resolved: Boolean(latest.resolved),
                        resolvedAt: latest.resolvedAt,
                      }
                    : null,
                },
              };
            })
            .filter(
              (b) => b.messages[1] || b.messages[2] || b.messages[3]
            );
          return {
            ...c,
            updatedAt: now,
            blocks: nextBlocks,
            messages: rebuildCurrentMessages(nextHistory),
            history: nextHistory,
          };
        })
      );
    },
    []
  );

  // Template CRUD
  const handleAddTemplate = useCallback(
    (title: string, category: string, content: string, note = '') => {
      const now = new Date().toISOString();
      const tpl: SavedTemplate = {
        id: generateId(),
        title,
        category,
        content,
        note: note.trim(),
        createdAt: now,
        updatedAt: now,
      };
      setTemplates((prev) => [tpl, ...prev]);
    },
    []
  );

  const handleUpdateTemplate = useCallback(
    (id: string, title: string, category: string, content: string, note = '') => {
      setTemplates((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                title,
                category,
                content,
                note: note.trim(),
                updatedAt: new Date().toISOString(),
              }
            : t
        )
      );
    },
    []
  );

  const handleDeleteTemplate = useCallback((id: string) => {
    setTemplates((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const handleUseTemplateForContact = useCallback(
    (
      contactId: string,
      slot: MessageSlotNumber,
      content: string,
      note = ''
    ) => {
      const contact = contacts.find((c) => c.id === contactId);
      if (!contact) return;
      const existingDate =
        drafts[contactId]?.[slot]?.date ||
        contact.messages[slot]?.date ||
        getTodayISO();
      handleUpdateDraft(contactId, slot, content, existingDate, note);
      setOpenSelectContactId(contactId);
      setActiveTab('selecionar');
      notify(`Texto carregado na ${slot}ª mensagem de ${contact.name}.`, 'success');
    },
    [contacts, drafts, handleUpdateDraft, notify]
  );

  // Backup export & import
  const handleExportBackup = useCallback(() => {
    exportBackupJSON(contacts, templates);
    notify('Backup JSON baixado com sucesso!', 'success');
  }, [contacts, templates, notify]);

  const handleImportBackup = useCallback(
    (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = parseBackupJSON(String(reader.result || ''));
        if (!result) {
          notify('Arquivo de backup inválido.', 'error');
          return;
        }
        // Merge contacts without duplicating phone numbers
        setContacts((prev) => {
          const map = new Map(prev.map((c) => [c.normalizedPhone, c]));
          for (const incoming of result.contacts) {
            if (!incoming.normalizedPhone) continue;
            if (!map.has(incoming.normalizedPhone)) {
              map.set(incoming.normalizedPhone, migrateContactBlocks(incoming));
            }
          }
          return Array.from(map.values());
        });
        setTemplates((prev) => {
          const ids = new Set(prev.map((t) => t.id));
          const merged = [...prev];
          for (const tpl of result.templates) {
            if (!ids.has(tpl.id)) merged.push(tpl);
          }
          return merged;
        });
        notify('Backup importado sem duplicar contatos!', 'success');
      };
      reader.readAsText(file);
    },
    [notify]
  );

  const navigate = (tab: AppTab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openContactInCadastro = (contactId: string) => {
    setActiveContactId(contactId);
    navigate('cadastro');
  };

  const historyContact = contacts.find((c) => c.id === historyContactId) || null;

  return (
    <div className="min-h-screen flex bg-[#F5F7FB] text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 xl:w-68 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {/* Brand */}
        <div className="px-6 py-6 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <img
              src="/pwa-192x192.png"
              alt="Mensagem Personalizada"
              className="w-10 h-10 rounded-xl shadow-sm shrink-0 object-cover"
            />
            <div className="min-w-0">
              <span className="block font-display text-sm font-extrabold tracking-tight text-slate-900 leading-tight">
                MENSAGEM
              </span>
              <span className="block font-display text-sm font-extrabold tracking-tight text-emerald-600 leading-tight">
                PERSONALIZADA
              </span>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-4 space-y-1.5" aria-label="Menu principal">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet local storage footer info + PWA Install */}
        <div className="p-4 border-t border-slate-100 text-xs text-slate-500 space-y-2.5">
          <PWAInstallButton />
          <div className="space-y-1">
            <p className="font-medium text-slate-700 font-mono tabular-nums">
              {contacts.length} {contacts.length === 1 ? 'cliente' : 'clientes'} ·{' '}
              {templates.length} {templates.length === 1 ? 'texto' : 'textos'}
            </p>
            <p className="leading-snug text-[11px] text-slate-400">
              Dados salvos localmente neste navegador. Use Backup para exportar cópia.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-slate-900/45 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-72 max-w-[82vw] h-full bg-white shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Mensagem Personalizada"
                  className="w-9 h-9 rounded-xl shrink-0 object-cover"
                />
                <span className="font-display text-xs font-extrabold tracking-tight text-slate-900">
                  MENSAGEM PERSONALIZADA
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
                aria-label="Fechar menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-4 space-y-1.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-100">
              <PWAInstallButton />
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile Header (compact single row) */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-1.5 -ml-1.5 rounded-lg text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img
              src="/pwa-192x192.png"
              alt="Mensagem Personalizada"
              className="w-7 h-7 rounded-lg shrink-0 object-cover"
            />
            <span className="font-display text-sm font-extrabold tracking-tight text-slate-900 truncate whitespace-nowrap">
              Mensagem Personalizada
            </span>
          </div>
          <button
            type="button"
            onClick={() => navigate('cadastro')}
            className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium whitespace-nowrap shrink-0"
          >
            Novo contato
          </button>
        </header>

        {/* Scrollable Workspace */}
        <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeTab === 'dashboard' && (
            <DashboardView
              contacts={contacts}
              onNavigate={navigate}
              onSelectContactForEdit={(id) => {
                setOpenSelectContactId(id);
                navigate('selecionar');
              }}
              onOpenHistory={(c) => setHistoryContactId(c.id)}
              onExportBackup={handleExportBackup}
            />
          )}

          {activeTab === 'cadastro' && (
            <CadastroClientesView
              contacts={contacts}
              activeContactId={activeContactId}
              onSetActiveContactId={setActiveContactId}
              onAddContact={handleAddContact}
              onAddContactsBatch={handleAddContactsBatch}
              onUpdateContactInfo={handleUpdateContactInfo}
              onDeleteContact={handleDeleteContact}
              onOpenHistory={(c) => setHistoryContactId(c.id)}
              onGoToSelectMessages={(id) => {
                setOpenSelectContactId(id);
                navigate('selecionar');
              }}
              onNotify={notify}
            />
          )}

          {activeTab === 'mensagens' && (
            <MinhasMensagensView
              templates={templates}
              contacts={contacts}
              onAddTemplate={handleAddTemplate}
              onUpdateTemplate={handleUpdateTemplate}
              onDeleteTemplate={handleDeleteTemplate}
              onUseTemplateForContact={handleUseTemplateForContact}
              onNotify={notify}
            />
          )}

          {activeTab === 'selecionar' && (
            <SelecionarMensagensView
              contacts={contacts}
              templates={templates}
              drafts={drafts}
              selectedIds={selectTabIds}
              onChangeSelectedIds={setSelectTabIds}
              initialOpenContactId={openSelectContactId}
              onClearInitialOpenContactId={() => setOpenSelectContactId(null)}
              onUpdateDraft={handleUpdateDraft}
              onClearDraft={handleClearDraft}
              onSaveMessageSlot={handleSaveMessageSlot}
              onSaveAllSlotsForContact={handleSaveAllSlotsForContact}
              onToggleSlotResolved={handleToggleSlotResolved}
              onDeleteMessageBlocks={handleDeleteMessageBlocks}
              onGoToPdf={(ids) => {
                setPdfSelectedIds(ids);
                navigate('envio');
                notify(
                  `${ids.length} ${
                    ids.length === 1 ? 'cliente enviado' : 'clientes enviados'
                  } para Envio e PDF.`,
                  'info'
                );
              }}
              onGoToMessagesBlock={() => navigate('mensagens')}
              onOpenHistory={(c) => setHistoryContactId(c.id)}
              onNotify={notify}
            />
          )}

          {activeTab === 'historico' && (
            <HistoricoView
              contacts={contacts}
              onOpenHistory={(c) => setHistoryContactId(c.id)}
              onEditContact={openContactInCadastro}
              onDeleteContact={handleDeleteContact}
              onSendToPdf={(ids) => {
                setPdfSelectedIds(ids);
                navigate('envio');
                notify(
                  `${ids.length} ${
                    ids.length === 1 ? 'cliente selecionado' : 'clientes selecionados'
                  } para Envio e PDF.`,
                  'info'
                );
              }}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              onNotify={notify}
            />
          )}

          {activeTab === 'envio' && (
            <EnvioPdfView
              contacts={contacts}
              drafts={drafts}
              templates={templates}
              selectedIds={pdfSelectedIds}
              onChangeSelectedIds={setPdfSelectedIds}
              sendDate={pdfSendDate}
              onChangeSendDate={setPdfSendDate}
              onBatchSaveMessage={handleBatchSaveMessage}
              onOpenHistory={(c) => setHistoryContactId(c.id)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Contact Full History Modal */}
      <ContactHistoryModal
        contact={historyContact}
        onClose={() => setHistoryContactId(null)}
        onUpdateHistoryEvent={handleUpdateHistoryEvent}
        onDeleteHistoryEvent={handleDeleteHistoryEvent}
        onNotify={notify}
      />

      {/* Toasts */}
      <div
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
        aria-live="polite"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium animate-fade-in ${
              toast.type === 'success'
                ? 'bg-slate-900 border-slate-800 text-white'
                : toast.type === 'error'
                ? 'bg-red-600 border-red-700 text-white'
                : 'bg-white border-slate-200 text-slate-800'
            }`}
          >
            {toast.type === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            {toast.type === 'error' && (
              <XCircle className="w-4 h-4 text-red-100 shrink-0" />
            )}
            {toast.type === 'info' && (
              <Info className="w-4 h-4 text-blue-600 shrink-0" />
            )}
            <span className="leading-snug">{toast.message}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
