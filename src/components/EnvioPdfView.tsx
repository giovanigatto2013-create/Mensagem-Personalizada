import React, { useEffect, useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  CheckSquare,
  Copy,
  ExternalLink,
  FileDown,
  History,
  Save,
  Search,
  Square,
  X,
} from 'lucide-react';
import { Contact, ContactDraft, MessageSlotNumber, SavedTemplate } from '../types';
import {
  buildWhatsAppUrl,
  copyToClipboard,
  formatDateBR,
  getHighestSlot,
  getSlotMeta,
  getTodayISO,
  normalizePhone,
} from '../utils/format';
import { collectContactMessages, exportMessagesToPDF } from '../utils/export';
import { DateInputBR } from './DateInputBR';
import { TemplatePickerModal } from './TemplatePickerModal';

interface EnvioPdfViewProps {
  contacts: Contact[];
  drafts: Record<string, ContactDraft>;
  templates: SavedTemplate[];
  selectedIds: string[];
  onChangeSelectedIds: (ids: string[]) => void;
  sendDate: string;
  onChangeSendDate: (isoDate: string) => void;
  onBatchSaveMessage: (
    contactIds: string[],
    slot: MessageSlotNumber,
    text: string,
    date: string
  ) => void;
  onOpenHistory: (contact: Contact) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type StageFilter = 'all' | '0' | '1' | '2' | '3';

export const EnvioPdfView: React.FC<EnvioPdfViewProps> = ({
  contacts,
  drafts,
  templates,
  selectedIds,
  onChangeSelectedIds,
  sendDate,
  onChangeSendDate,
  onBatchSaveMessage,
  onOpenHistory,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');

  // PDF content mode
  const [includeAllHistory, setIncludeAllHistory] = useState(true);

  // Optional message to attach for the scheduled send date
  const [scheduledSlot, setScheduledSlot] = useState<MessageSlotNumber>(1);
  const [scheduledMessage, setScheduledMessage] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Keep selectedIds synced if any contact is deleted
  useEffect(() => {
    const valid = selectedIds.filter((id) => contacts.some((c) => c.id === id));
    if (valid.length !== selectedIds.length) {
      onChangeSelectedIds(valid);
    }
  }, [contacts, selectedIds, onChangeSelectedIds]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizePhone(search);
    return contacts.filter((contact) => {
      if (q) {
        const matches =
          contact.name.toLowerCase().includes(q) ||
          contact.phone.toLowerCase().includes(q) ||
          (qDigits.length > 0 && contact.normalizedPhone.includes(qDigits));
        if (!matches) return false;
      }

      if (stageFilter !== 'all') {
        if (String(getHighestSlot(contact)) !== stageFilter) return false;
      }

      if (dateStart || dateEnd) {
        const dates = [
          contact.messages[1]?.date,
          contact.messages[2]?.date,
          contact.messages[3]?.date,
          ...contact.history.map((h) => h.date),
        ].filter((d): d is string => Boolean(d));

        const matchedDate = dates.some((d) => {
          if (dateStart && d < dateStart) return false;
          if (dateEnd && d > dateEnd) return false;
          return true;
        });
        if (!matchedDate) return false;
      }

      return true;
    });
  }, [contacts, search, dateStart, dateEnd, stageFilter]);

  const selectedContacts = useMemo(
    () => contacts.filter((c) => selectedIds.includes(c.id)),
    [contacts, selectedIds]
  );

  const getContactMessagesForPdf = (contact: Contact) =>
    collectContactMessages(contact, drafts[contact.id], includeAllHistory);

  const totalPrintedMessagesCount = useMemo(() => {
    let total = 0;
    const hasExtra = Boolean(scheduledMessage.trim());
    for (const c of selectedContacts) {
      total += getContactMessagesForPdf(c).length;
      if (hasExtra) total += 1;
    }
    return total;
  }, [selectedContacts, drafts, includeAllHistory, scheduledMessage]);

  const allFilteredSelected =
    filteredContacts.length > 0 &&
    filteredContacts.every((c) => selectedIds.includes(c.id));

  const toggleSelect = (id: string) => {
    onChangeSelectedIds(
      selectedIds.includes(id)
        ? selectedIds.filter((item) => item !== id)
        : [...selectedIds, id]
    );
  };

  const toggleSelectAllFiltered = () => {
    const visibleIds = filteredContacts.map((c) => c.id);
    if (allFilteredSelected) {
      onChangeSelectedIds(selectedIds.filter((id) => !visibleIds.includes(id)));
    } else {
      onChangeSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])));
    }
  };

  const handleExportPdf = () => {
    if (selectedContacts.length === 0) {
      onNotify('Selecione ao menos um cliente para gerar o PDF.', 'info');
      return;
    }
    const targetDate = sendDate || getTodayISO();
    const count = exportMessagesToPDF({
      contacts: selectedContacts,
      drafts,
      sendDate: targetDate,
      scheduledMessage: scheduledMessage.trim() || undefined,
      scheduledSlot,
      includeAllHistory,
    });
    onNotify(
      `PDF salvo com ${selectedContacts.length} ${
        selectedContacts.length === 1 ? 'cliente' : 'clientes'
      } e ${count} ${count === 1 ? 'mensagem impressa' : 'mensagens impressas'}!`,
      'success'
    );
  };

  const handleRegisterScheduledMessage = () => {
    if (selectedContacts.length === 0) {
      onNotify('Selecione ao menos um cliente primeiro.', 'info');
      return;
    }
    if (!scheduledMessage.trim()) {
      onNotify('Digite ou selecione uma mensagem salva antes de registrar o envio.', 'error');
      return;
    }
    const targetDate = sendDate || getTodayISO();
    onBatchSaveMessage(
      selectedContacts.map((c) => c.id),
      scheduledSlot,
      scheduledMessage.trim(),
      targetDate
    );
    onNotify(
      `${scheduledSlot}ª mensagem registrada para ${selectedContacts.length} ${
        selectedContacts.length === 1 ? 'cliente' : 'clientes'
      } na data ${formatDateBR(targetDate)}.`,
      'success'
    );
  };

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyToClipboard(text);
    if (ok) {
      setCopiedKey(key);
      onNotify('Mensagem copiada!', 'success');
      setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    }
  };

  const hasFilters = Boolean(search || dateStart || dateEnd || stageFilter !== 'all');

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Envio e PDF
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Selecione os clientes do histórico para uma data específica e salve um PDF com todas as mensagens impressas.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportPdf}
          disabled={selectedContacts.length === 0}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <FileDown className="w-4 h-4" />
          Salvar em PDF ({selectedContacts.length})
        </button>
      </div>

      {/* Scheduling & PDF Options Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-3">
            <label
              htmlFor="pdf-send-date"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Data para envio (DD/MM/AAAA)
            </label>
            <DateInputBR
              id="pdf-send-date"
              value={sendDate}
              onChange={onChangeSendDate}
            />
          </div>

          <div className="md:col-span-5">
            <span className="block text-xs font-medium text-slate-600 mb-1.5">
              Mensagens exibidas no PDF
            </span>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
              <button
                type="button"
                onClick={() => setIncludeAllHistory(true)}
                className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  includeAllHistory
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todas as mensagens (histórico completo)
              </button>
              <button
                type="button"
                onClick={() => setIncludeAllHistory(false)}
                className={`flex-1 py-1.5 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                  !includeAllHistory
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Apenas atuais (1ª, 2ª e 3ª)
              </button>
            </div>
          </div>

          <div className="md:col-span-4 flex flex-wrap items-center justify-start md:justify-end gap-x-3 gap-y-1 text-xs text-slate-600 pb-2">
            <span className="font-mono tabular-nums font-semibold text-slate-900">
              {selectedContacts.length}{' '}
              {selectedContacts.length === 1 ? 'cliente' : 'clientes'}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700">
              {totalPrintedMessagesCount}{' '}
              {totalPrintedMessagesCount === 1
                ? 'mensagem no PDF'
                : 'mensagens no PDF'}
            </span>
          </div>
        </div>

        {/* Optional scheduled message to include / migrate */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="scheduled-msg-text"
              className="text-xs font-semibold text-slate-700"
            >
              Mensagem opcional para incluir neste envio ({formatDateBR(sendDate)})
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100">
                {([1, 2, 3] as MessageSlotNumber[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScheduledSlot(s)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      scheduledSlot === s
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {s}ª msg
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
              >
                <BookMarked className="w-3.5 h-3.5 text-emerald-600" />
                Escolher de Minhas Mensagens
              </button>
            </div>
          </div>

          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-end">
            <textarea
              id="scheduled-msg-text"
              rows={2}
              value={scheduledMessage}
              onChange={(e) => setScheduledMessage(e.target.value)}
              placeholder="Opcional: digite ou cole aqui uma mensagem para sair junto no PDF e registrar na fila dos clientes selecionados..."
              className="flex-1 p-3 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
            {scheduledMessage.trim() && (
              <button
                type="button"
                onClick={handleRegisterScheduledMessage}
                disabled={selectedContacts.length === 0}
                className="h-10 px-4 inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 disabled:opacity-50 text-emerald-800 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                Registrar no histórico
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Select Clients from History + Live Printed Messages Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Client Selection Table */}
        <div className="xl:col-span-6 rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                1. Selecionar clientes do histórico
              </h2>
              {filteredContacts.length > 0 && (
                <button
                  type="button"
                  onClick={toggleSelectAllFiltered}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                >
                  {allFilteredSelected ? 'Desmarcar filtrados' : 'Selecionar todos'}
                </button>
              )}
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome ou telefone..."
                className="w-full h-9 pl-9 pr-3 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  De (DD/MM/AAAA)
                </label>
                <DateInputBR value={dateStart} onChange={setDateStart} allowEmpty />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Até (DD/MM/AAAA)
                </label>
                <DateInputBR value={dateEnd} onChange={setDateEnd} allowEmpty />
              </div>
              <div className="col-span-2 sm:col-span-2 flex justify-end">
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setDateStart('');
                      setDateEnd('');
                      setStageFilter('all');
                    }}
                    className="h-10 w-full inline-flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                    title="Limpar filtros"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto">
              {[
                { id: 'all' as const, label: 'Todos' },
                { id: '0' as const, label: 'Sem envio' },
                { id: '1' as const, label: '1ª msg' },
                { id: '2' as const, label: '2ª msg' },
                { id: '3' as const, label: '3ª msg' },
              ].map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setStageFilter(st.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    stageFilter === st.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
            {filteredContacts.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                {contacts.length === 0
                  ? 'Nenhum cliente cadastrado ainda. Adicione contatos na aba Cadastro de contatos.'
                  : 'Nenhum cliente encontrado para os filtros aplicados.'}
              </div>
            ) : (
              filteredContacts.map((contact) => {
                const isSelected = selectedIds.includes(contact.id);
                const msgCount = getContactMessagesForPdf(contact).length;
                return (
                  <div
                    key={contact.id}
                    onClick={() => toggleSelect(contact.id)}
                    className={`flex items-start gap-3 px-4 py-3.5 cursor-pointer transition-colors ${
                      isSelected ? 'bg-emerald-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSelect(contact.id);
                      }}
                      className="mt-0.5 text-slate-400 hover:text-emerald-600 shrink-0"
                      aria-label={`Selecionar ${contact.name}`}
                    >
                      {isSelected ? (
                        <CheckSquare className="w-4 h-4 text-emerald-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {contact.name}
                        </p>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenHistory(contact);
                          }}
                          className="text-xs font-medium text-emerald-700 hover:underline inline-flex items-center gap-1 shrink-0"
                        >
                          <History className="w-3 h-3" />
                          Histórico
                        </button>
                      </div>
                      <p className="text-xs font-mono tabular-nums text-slate-600 mt-0.5">
                        {contact.phone}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-1 font-mono tabular-nums">
                        {msgCount} {msgCount === 1 ? 'mensagem' : 'mensagens'}
                        {contact.messages[1]?.date && ` · 1ª: ${formatDateBR(contact.messages[1].date)}`}
                        {contact.messages[2]?.date && ` · 2ª: ${formatDateBR(contact.messages[2].date)}`}
                        {contact.messages[3]?.date && ` · 3ª: ${formatDateBR(contact.messages[3].date)}`}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Preview of All Printed Messages for PDF / Sending */}
        <div className="xl:col-span-6 rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3 bg-slate-50/70">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                2. Prévia das mensagens para envio / PDF
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Data programada: <span className="font-mono tabular-nums font-medium text-slate-700">{formatDateBR(sendDate)}</span> · Todas as mensagens abaixo sairão impressas no PDF
              </p>
            </div>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeSelectedIds([])}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
              >
                Limpar seleção
              </button>
            )}
          </div>

          <div className="max-h-[640px] overflow-y-auto p-4 sm:p-5 space-y-4">
            {selectedContacts.length === 0 ? (
              <div className="py-16 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  Nenhum cliente selecionado
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                  Marque os clientes desejados na lista ao lado para visualizar todas as mensagens que serão impressas no PDF e enviadas na data selecionada.
                </p>
              </div>
            ) : (
              selectedContacts.map((contact, idx) => {
                const msgs = getContactMessagesForPdf(contact);
                return (
                  <div
                    key={contact.id}
                    className="rounded-xl border border-slate-200 overflow-hidden"
                  >
                    <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          {idx + 1}. {contact.name}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-slate-600">
                          {contact.phone} · Envio: {formatDateBR(sendDate)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSelect(contact.id)}
                        className="text-xs text-slate-400 hover:text-red-600 p-1 rounded-md"
                        title="Remover da lista de envio"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="p-4 space-y-3 bg-white">
                      {scheduledMessage.trim() && (
                        <div className="rounded-lg bg-emerald-50/70 border border-emerald-200 p-3 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-emerald-800">
                              Mensagem programada ({scheduledSlot}ª) · {formatDateBR(sendDate)}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(
                                    scheduledMessage.trim(),
                                    `${contact.id}-extra`
                                  )
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-emerald-800 hover:bg-emerald-100"
                              >
                                {copiedKey === `${contact.id}-extra` ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    Copiado
                                  </>
                                ) : (
                                  <>
                                    <Copy className="w-3 h-3" />
                                    Copiar
                                  </>
                                )}
                              </button>
                              <a
                                href={buildWhatsAppUrl(
                                  contact.phone,
                                  scheduledMessage.trim()
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-emerald-600 text-white hover:bg-emerald-700"
                              >
                                <ExternalLink className="w-3 h-3" />
                                WhatsApp
                              </a>
                            </div>
                          </div>
                          <p className="text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                            {scheduledMessage.trim()}
                          </p>
                        </div>
                      )}

                      {msgs.length === 0 ? (
                        <p className="text-xs italic text-slate-500">
                          Nenhuma mensagem registrada anteriormente para este cliente.
                        </p>
                      ) : (
                        msgs.map((msg) => {
                          const meta = getSlotMeta(msg.slot);
                          const copyId = `${contact.id}-${msg.id}`;
                          return (
                            <div
                              key={msg.id}
                              className={`rounded-lg border p-3 space-y-1.5 ${
                                msg.resolved
                                  ? 'bg-emerald-50/40 border-emerald-200'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-semibold ${
                                    msg.resolved ? 'text-emerald-800' : meta.textClass
                                  }`}
                                >
                                  {meta.label}{' '}
                                  <span className="font-normal text-slate-500 font-mono tabular-nums">
                                    · {formatDateBR(msg.date)}
                                  </span>
                                  {msg.resolved && (
                                    <span className="font-semibold text-emerald-700">
                                      {' '}· Resolvido
                                    </span>
                                  )}
                                  {msg.isDraft && (
                                    <span className="font-normal text-amber-700">
                                      {' '}· rascunho
                                    </span>
                                  )}
                                </span>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(msg.text, copyId)}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                                  >
                                    {copiedKey === copyId ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-600" />
                                        Copiado
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copiar
                                      </>
                                    )}
                                  </button>
                                  <a
                                    href={buildWhatsAppUrl(contact.phone, msg.text)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-emerald-700 hover:bg-emerald-50"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    WhatsApp
                                  </a>
                                </div>
                              </div>
                              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                                {msg.text}
                              </p>
                              {msg.note && (
                                <p className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200/80 rounded-md px-2.5 py-1.5 whitespace-pre-wrap">
                                  <strong className="text-slate-700">
                                    Observação complementar:{' '}
                                  </strong>
                                  {msg.note}
                                </p>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      <TemplatePickerModal
        open={pickerOpen}
        targetSlot={scheduledSlot}
        templates={templates}
        onSelect={(tpl) => {
          setScheduledMessage(tpl.content);
          onNotify(`Texto "${tpl.title}" carregado.`, 'info');
        }}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};
