import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Edit3,
  ExternalLink,
  History,
  Trash2,
  X,
} from 'lucide-react';
import { Contact, HistoryEvent } from '../types';
import {
  buildWhatsAppUrl,
  copyToClipboard,
  formatDateBR,
  formatDateTimeBR,
  getSlotMeta,
} from '../utils/format';
import { DateInputBR } from './DateInputBR';
import { ConfirmDialog } from './ConfirmDialog';

interface ContactHistoryModalProps {
  contact: Contact | null;
  onClose: () => void;
  onUpdateHistoryEvent: (
    contactId: string,
    eventId: string,
    updates: { text: string; date: string; note?: string; resolved?: boolean }
  ) => void;
  onDeleteHistoryEvent: (contactId: string, eventId: string) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ContactHistoryModal: React.FC<ContactHistoryModalProps> = ({
  contact,
  onClose,
  onUpdateHistoryEvent,
  onDeleteHistoryEvent,
  onNotify,
}) => {
  const [slotFilter, setSlotFilter] = useState<'all' | 1 | 2 | 3>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editNote, setEditNote] = useState('');
  const [pendingDelete, setPendingDelete] = useState<HistoryEvent | null>(null);

  useEffect(() => {
    if (!contact) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !pendingDelete) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [contact, onClose, pendingDelete]);

  if (!contact) return null;

  const sortedHistory = [...contact.history]
    .filter((ev) => (slotFilter === 'all' ? true : ev.slot === slotFilter))
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt)
    );

  const handleCopy = async (ev: HistoryEvent) => {
    const ok = await copyToClipboard(ev.text);
    if (ok) {
      setCopiedId(ev.id);
      onNotify('Mensagem copiada para a área de transferência.', 'success');
      setTimeout(() => setCopiedId((curr) => (curr === ev.id ? null : curr)), 1800);
    }
  };

  const startEdit = (ev: HistoryEvent) => {
    setEditingId(ev.id);
    setEditText(ev.text);
    setEditDate(ev.date);
    setEditNote(ev.note || '');
  };

  const saveEdit = (eventId: string) => {
    if (!editText.trim()) {
      onNotify('O texto da mensagem não pode ficar vazio.', 'error');
      return;
    }
    if (!editDate) {
      onNotify('Informe a data do envio no formato DD/MM/AAAA.', 'error');
      return;
    }
    onUpdateHistoryEvent(contact.id, eventId, {
      text: editText.trim(),
      date: editDate,
      note: editNote.trim(),
    });
    setEditingId(null);
    onNotify('Registro atualizado no histórico.', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-slate-200 flex items-start justify-between gap-4 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <History className="w-3.5 h-3.5 text-emerald-600" />
              <span>Histórico individual</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {contact.history.length}{' '}
                {contact.history.length === 1 ? 'registro' : 'registros'}
              </span>
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-900">{contact.name}</h2>
            <p className="mt-0.5 text-sm font-mono tabular-nums text-slate-600">
              {contact.phone}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors"
            aria-label="Fechar histórico"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter bar */}
        <div className="px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-white">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100">
            {[
              { id: 'all' as const, label: 'Todas' },
              { id: 1 as const, label: '1ª mensagem' },
              { id: 2 as const, label: '2ª mensagem' },
              { id: 3 as const, label: '3ª mensagem' },
            ].map((tab) => (
              <button
                key={String(tab.id)}
                type="button"
                onClick={() => setSlotFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  slotFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <a
            href={buildWhatsAppUrl(contact.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-emerald-700 hover:bg-emerald-50 border border-emerald-200 transition-colors whitespace-nowrap shrink-0"
          >
            Abrir conversa no WhatsApp
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>

        {/* Timeline list */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {sortedHistory.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                Nenhuma mensagem registrada nesta visualização.
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Registre a 1ª, 2ª ou 3ª mensagem na aba Cadastro de contatos para preservar todo o histórico aqui.
              </p>
            </div>
          ) : (
            sortedHistory.map((ev) => {
              const meta = getSlotMeta(ev.slot);
              const isEditing = editingId === ev.id;
              return (
                <div
                  key={ev.id}
                  className={`rounded-xl border p-4 transition-colors ${
                    ev.resolved
                      ? 'bg-emerald-50/40 border-emerald-200'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`font-semibold ${meta.textClass}`}>
                        {meta.label}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums text-slate-700">
                        Envio: {formatDateBR(ev.date)}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className={`font-semibold ${ev.resolved ? 'text-emerald-700' : 'text-slate-500'}`}>
                        {ev.resolved ? 'Resolvido' : 'Em aberto'}
                      </span>
                      <span className="text-slate-300 hidden sm:inline" aria-hidden="true">·</span>
                      <span className="text-slate-400 font-mono tabular-nums hidden sm:inline">
                        Salvo em {formatDateTimeBR(ev.recordedAt)}
                      </span>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const nextVal = !ev.resolved;
                            onUpdateHistoryEvent(contact.id, ev.id, {
                              text: ev.text,
                              date: ev.date,
                              note: ev.note,
                              resolved: nextVal,
                            });
                            onNotify(
                              nextVal
                                ? 'Mensagem marcada como resolvida (cadastro mantido).'
                                : 'Mensagem marcada como em aberto.',
                              'info'
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                            ev.resolved
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                          title="Alternar status resolvido apenas para esta mensagem"
                        >
                          {ev.resolved ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Resolvido
                            </>
                          ) : (
                            <>
                              <Circle className="w-3.5 h-3.5" />
                              Resolver
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy(ev)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                        >
                          {copiedId === ev.id ? (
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
                          href={buildWhatsAppUrl(contact.phone, ev.text)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors"
                          title="Abrir no WhatsApp com este texto exato"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          WhatsApp
                        </a>
                        <button
                          type="button"
                          onClick={() => startEdit(ev)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors"
                          title="Editar este registro"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingDelete(ev)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                          title="Excluir este registro"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditing ? (
                    <div className="mt-3 space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Data do envio (DD/MM/AAAA)
                        </label>
                        <DateInputBR
                          value={editDate}
                          onChange={setEditDate}
                          className="max-w-[200px]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Texto da mensagem
                        </label>
                        <textarea
                          rows={4}
                          value={editText}
                          onChange={(e) => setEditText(e.target.value)}
                          className="w-full p-3 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          Observação complementar
                        </label>
                        <textarea
                          rows={2}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="Anotação complementar sobre esta mensagem (opcional)..."
                          className="w-full p-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEdit(ev.id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                        >
                          Salvar alteração
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2.5">
                      <p className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {ev.text}
                      </p>
                      {ev.note && (
                        <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-xs text-slate-600">
                          <span className="font-semibold text-slate-700">
                            Observação complementar:{' '}
                          </span>
                          <span className="whitespace-pre-wrap">{ev.note}</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Excluir registro do histórico?"
        description={
          pendingDelete
            ? `A ${pendingDelete.slot}ª mensagem enviada em ${formatDateBR(
                pendingDelete.date
              )} será removida permanentemente do histórico de ${contact.name}.`
            : ''
        }
        confirmLabel="Excluir registro"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteHistoryEvent(contact.id, pendingDelete.id);
            setPendingDelete(null);
            onNotify('Registro excluído do histórico.', 'info');
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
