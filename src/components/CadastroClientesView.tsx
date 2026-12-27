import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Edit3,
  History,
  Plus,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Contact, MessageSlotNumber } from '../types';
import {
  formatDateBR,
  formatDateTimeBR,
  formatPhoneBR,
  normalizePhone,
  parseCombinedContactsInput,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface CadastroClientesViewProps {
  contacts: Contact[];
  activeContactId: string | null;
  onSetActiveContactId: (id: string | null) => void;
  onAddContact: (
    name: string,
    phone: string
  ) => { ok: boolean; error?: string; contactId?: string };
  onAddContactsBatch: (entries: { name: string; phone: string }[]) => {
    added: number;
    skipped: number;
    firstId?: string;
  };
  onUpdateContactInfo: (
    id: string,
    name: string,
    phone: string
  ) => { ok: boolean; error?: string };
  onDeleteContact: (id: string) => void;
  onOpenHistory: (contact: Contact) => void;
  onGoToSelectMessages: (contactId: string) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const CadastroClientesView: React.FC<CadastroClientesViewProps> = ({
  contacts,
  activeContactId,
  onSetActiveContactId,
  onAddContact,
  onAddContactsBatch,
  onUpdateContactInfo,
  onDeleteContact,
  onOpenHistory,
  onGoToSelectMessages,
  onNotify,
}) => {
  const [combinedInput, setCombinedInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicateContactId, setDuplicateContactId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');

  // Inline edit state for selected client
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);

  const activeContact = useMemo(
    () => contacts.find((c) => c.id === activeContactId) || null,
    [contacts, activeContactId]
  );

  useEffect(() => {
    if (!activeContactId && contacts.length > 0) {
      onSetActiveContactId(contacts[0].id);
    } else if (activeContactId && !contacts.some((c) => c.id === activeContactId)) {
      onSetActiveContactId(contacts[0]?.id ?? null);
    }
  }, [contacts, activeContactId, onSetActiveContactId]);

  // Live parse preview for combined "Nome + Telefone" field
  const parsedEntries = useMemo(
    () => parseCombinedContactsInput(combinedInput),
    [combinedInput]
  );

  // Real-time duplicate check
  useEffect(() => {
    if (parsedEntries.length === 1) {
      const match = contacts.find(
        (c) => c.normalizedPhone === parsedEntries[0].normalizedPhone
      );
      if (match) {
        setDuplicateContactId(match.id);
        setFormError(`Este telefone já está cadastrado para ${match.name}.`);
        return;
      }
    }
    setDuplicateContactId(null);
    if (formError?.startsWith('Este telefone já está cadastrado')) {
      setFormError(null);
    }
  }, [parsedEntries, contacts]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = normalizePhone(searchQuery);
    return contacts.filter((c) => {
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (qDigits.length > 0 && c.normalizedPhone.includes(qDigits))
      );
    });
  }, [contacts, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!combinedInput.trim()) {
      setFormError('Cole ou digite o nome do cliente junto com o telefone.');
      return;
    }

    if (parsedEntries.length === 0) {
      setFormError(
        'Não foi possível identificar nome e telefone juntos. Exemplo: Maria Oliveira (11) 99999-9999'
      );
      return;
    }

    if (parsedEntries.length > 1) {
      const res = onAddContactsBatch(
        parsedEntries.map((item) => ({ name: item.name, phone: item.phone }))
      );
      if (res.added === 0) {
        setFormError('Todos os telefones colados já estão cadastrados.');
        return;
      }
      setCombinedInput('');
      if (res.firstId) {
        onSetActiveContactId(res.firstId);
      }
      onNotify(
        res.skipped > 0
          ? `${res.added} clientes cadastrados (${res.skipped} duplicados ignorados).`
          : `${res.added} clientes cadastrados com sucesso!`,
        'success'
      );
      return;
    }

    const single = parsedEntries[0];
    const result = onAddContact(single.name, single.phone);
    if (!result.ok) {
      setFormError(result.error || 'Não foi possível cadastrar o cliente.');
      return;
    }
    setCombinedInput('');
    if (result.contactId) {
      onSetActiveContactId(result.contactId);
    }
    onNotify(`Cliente ${single.name} cadastrado com sucesso!`, 'success');
  };

  const startEdit = (contact: Contact) => {
    setEditingId(contact.id);
    setEditName(contact.name);
    setEditPhone(contact.phone);
  };

  const saveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    const res = onUpdateContactInfo(editingId, editName, editPhone);
    if (!res.ok) {
      onNotify(res.error || 'Não foi possível atualizar os dados.', 'error');
      return;
    }
    setEditingId(null);
    onNotify('Dados do cliente atualizados.', 'success');
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Page Title */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Cadastro de clientes
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Área exclusiva para cadastrar clientes. Cole o nome e o telefone juntos e acompanhe na lateral todos os clientes cadastrados.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main area: Dedicated Client Registration Form + Selected Client Summary */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-5">
          {/* Registration Form */}
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <UserPlus className="w-5 h-5 text-emerald-600" />
                <span>Novo cliente</span>
              </div>
              <span className="text-xs text-slate-500">
                Cole nome + telefone juntos (ou vários, um por linha)
              </span>
            </div>

            <div>
              <label
                htmlFor="only-contact-combined"
                className="block text-xs font-medium text-slate-600 mb-1.5"
              >
                Nome do cliente e telefone / WhatsApp
              </label>
              <textarea
                id="only-contact-combined"
                rows={
                  combinedInput.includes('\n')
                    ? Math.min(8, Math.max(2, combinedInput.split('\n').length))
                    : 2
                }
                value={combinedInput}
                onChange={(e) => setCombinedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Cole aqui os dados juntos:&#10;Ex.: Maria Oliveira (11) 99999-9999"
                className="w-full p-3.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-colors leading-relaxed resize-y"
              />
            </div>

            {/* Live parsed preview */}
            {parsedEntries.length === 1 && !duplicateContactId && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-emerald-800 bg-emerald-50/80 border border-emerald-200 rounded-xl px-4 py-2.5">
                <span className="font-semibold">Identificado:</span>
                <span>
                  Nome: <strong>{parsedEntries[0].name}</strong>
                </span>
                <span className="text-emerald-400" aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  WhatsApp: <strong>{parsedEntries[0].phone}</strong>
                </span>
              </div>
            )}

            {parsedEntries.length > 1 && (
              <div className="text-xs text-emerald-800 bg-emerald-50/80 border border-emerald-200 rounded-xl px-4 py-2.5 space-y-1">
                <p className="font-semibold">
                  {parsedEntries.length} clientes identificados prontos para cadastrar:
                </p>
                <p className="text-emerald-700 truncate">
                  {parsedEntries
                    .slice(0, 3)
                    .map((p) => `${p.name} (${p.phone})`)
                    .join(' · ')}
                  {parsedEntries.length > 3 && ` · e mais ${parsedEntries.length - 3}`}
                </p>
              </div>
            )}

            {formError && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-4 py-2.5">
                <span>{formError}</span>
                {duplicateContactId && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetActiveContactId(duplicateContactId);
                      setCombinedInput('');
                      setFormError(null);
                    }}
                    className="font-semibold underline hover:text-red-900 whitespace-nowrap"
                  >
                    Ver na lista lateral
                  </button>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-slate-500">
                Pressione <span className="font-mono text-slate-700">Enter</span> ou clique no botão para adicionar. Telefones duplicados são bloqueados automaticamente.
              </p>
              <button
                type="submit"
                disabled={Boolean(duplicateContactId)}
                className="h-11 inline-flex items-center justify-center gap-2 px-6 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {parsedEntries.length > 1
                  ? `Cadastrar ${parsedEntries.length} clientes`
                  : 'Cadastrar cliente'}
              </button>
            </div>
          </form>

          {/* Active Client Details Card (Clean, no message composer here) */}
          {activeContact && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              {editingId === activeContact.id ? (
                <form onSubmit={saveEdit} className="space-y-4">
                  <h2 className="text-base font-bold text-slate-900">
                    Editar dados do cliente
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Nome do cliente
                      </label>
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1.5">
                        Telefone / WhatsApp
                      </label>
                      <input
                        type="tel"
                        value={editPhone}
                        onChange={(e) => setEditPhone(formatPhoneBR(e.target.value))}
                        className="w-full h-10 px-3 rounded-lg border border-slate-200 text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                    >
                      Salvar alterações
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-slate-500">
                        Cliente selecionado · Cadastrado em{' '}
                        <span className="font-mono tabular-nums">
                          {formatDateTimeBR(activeContact.createdAt)}
                        </span>
                      </p>
                      <h2 className="mt-1 text-xl font-bold text-slate-900">
                        {activeContact.name}
                      </h2>
                      <p className="mt-0.5 text-sm font-mono tabular-nums text-slate-600">
                        {activeContact.phone}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(activeContact)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenHistory(activeContact)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 transition-colors whitespace-nowrap"
                      >
                        <History className="w-3.5 h-3.5" />
                        Histórico
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(activeContact)}
                        className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition-colors"
                        title="Excluir cliente"
                        aria-label="Excluir cliente"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quiet summary of 1ª/2ª/3ª dates */}
                  <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-xs">
                    {([1, 2, 3] as MessageSlotNumber[]).map((s) => {
                      const slot = activeContact.messages[s];
                      return (
                        <div
                          key={s}
                          className={`rounded-xl border p-3 ${
                            slot?.resolved
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-slate-50 border-slate-100'
                          }`}
                        >
                          <span className="font-semibold text-slate-700">
                            {s}ª mensagem
                          </span>
                          <p className="mt-1 font-mono tabular-nums text-slate-500">
                            {slot ? formatDateBR(slot.date) : 'Não registrada'}
                          </p>
                          {slot && (
                            <p
                              className={`mt-0.5 text-[11px] font-medium ${
                                slot.resolved ? 'text-emerald-700' : 'text-slate-500'
                              }`}
                            >
                              {slot.resolved ? 'Resolvido' : 'Em aberto'}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onGoToSelectMessages(activeContact.id)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      Selecionar mensagens para este cliente
                      <ArrowRight className="w-3.5 h-3.5 text-emerald-400" />
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </div>

        {/* Lateral Panel: ONLY Registered Clients */}
        <aside className="lg:col-span-5 xl:col-span-4 rounded-2xl bg-white border border-slate-200 overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3 bg-slate-50/60">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-emerald-600" />
                <h2 className="text-sm font-bold text-slate-900">
                  Clientes cadastrados
                </h2>
              </div>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
                {contacts.length}
              </span>
            </div>

            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar cliente ou telefone..."
                className="w-full h-9 pl-9 pr-8 rounded-lg border border-slate-200 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                  aria-label="Limpar busca"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[580px] overflow-y-auto divide-y divide-slate-100">
            {filteredContacts.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {contacts.length === 0
                  ? 'Nenhum cliente cadastrado ainda. Cole o primeiro nome e telefone ao lado.'
                  : 'Nenhum cliente encontrado nesta busca.'}
              </div>
            ) : (
              filteredContacts.map((contact, index) => {
                const isActive = activeContact?.id === contact.id;
                return (
                  <div
                    key={contact.id}
                    onClick={() => onSetActiveContactId(contact.id)}
                    className={`flex items-center justify-between gap-3 px-4 py-3 cursor-pointer transition-colors ${
                      isActive ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          isActive ? 'text-emerald-950 font-semibold' : 'text-slate-900'
                        }`}
                      >
                        <span className="text-xs font-mono tabular-nums text-slate-400 mr-1.5">
                          {index + 1}.
                        </span>
                        {contact.name}
                      </p>
                      <p className="text-xs font-mono tabular-nums text-slate-500 truncate mt-0.5 pl-4">
                        {contact.phone}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSetActiveContactId(contact.id);
                          startEdit(contact);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-200/60 transition-colors"
                        title="Editar cliente"
                        aria-label={`Editar ${contact.name}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDelete(contact);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Excluir cliente"
                        aria-label={`Excluir ${contact.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Excluir cliente?"
        description={
          pendingDelete
            ? `O cliente ${pendingDelete.name} (${pendingDelete.phone}) e todo o seu histórico de ${pendingDelete.history.length} mensagens serão removidos permanentemente.`
            : ''
        }
        confirmLabel="Excluir cliente"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteContact(pendingDelete.id);
            setPendingDelete(null);
            onNotify('Cliente excluído com sucesso.', 'info');
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
