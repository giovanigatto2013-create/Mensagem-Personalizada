import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  Edit3,
  Plus,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  Contact,
  MessageSlotNumber,
  SUGGESTED_CATEGORIES,
  SavedTemplate,
} from '../types';
import {
  copyToClipboard,
  formatDateTimeBR,
  getSlotMeta,
} from '../utils/format';
import { ConfirmDialog } from './ConfirmDialog';

interface MinhasMensagensViewProps {
  templates: SavedTemplate[];
  contacts: Contact[];
  onAddTemplate: (title: string, category: string, content: string, note?: string) => void;
  onUpdateTemplate: (
    id: string,
    title: string,
    category: string,
    content: string,
    note?: string
  ) => void;
  onDeleteTemplate: (id: string) => void;
  onUseTemplateForContact: (
    contactId: string,
    slot: MessageSlotNumber,
    content: string,
    note?: string
  ) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const MinhasMensagensView: React.FC<MinhasMensagensViewProps> = ({
  templates,
  contacts,
  onAddTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onUseTemplateForContact,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('Todas');

  // Create / Edit modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<SavedTemplate | null>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(SUGGESTED_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState('');
  const [content, setContent] = useState('');
  const [note, setNote] = useState('');

  // Use in client modal
  const [useTemplate, setUseTemplate] = useState<SavedTemplate | null>(null);
  const [targetContactId, setTargetContactId] = useState<string>('');
  const [targetSlot, setTargetSlot] = useState<MessageSlotNumber>(1);

  // Copy feedback
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Delete confirmation
  const [pendingDelete, setPendingDelete] = useState<SavedTemplate | null>(null);

  const allCategories = useMemo(() => {
    const set = new Set<string>(SUGGESTED_CATEGORIES);
    for (const t of templates) {
      if (t.category) set.add(t.category);
    }
    return Array.from(set);
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates
      .filter((t) => {
        if (selectedCategory !== 'Todas' && t.category !== selectedCategory) {
          return false;
        }
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q) ||
          t.content.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [templates, search, selectedCategory]);

  const openCreate = () => {
    setEditingTemplate(null);
    setTitle('');
    setCategory(SUGGESTED_CATEGORIES[0]);
    setCustomCategory('');
    setContent('');
    setNote('');
    setFormOpen(true);
  };

  const openEdit = (tpl: SavedTemplate) => {
    setEditingTemplate(tpl);
    setTitle(tpl.title);
    const isPreset = (SUGGESTED_CATEGORIES as readonly string[]).includes(tpl.category);
    if (isPreset) {
      setCategory(tpl.category);
      setCustomCategory('');
    } else {
      setCategory('__custom__');
      setCustomCategory(tpl.category);
    }
    setContent(tpl.content);
    setNote(tpl.note || '');
    setFormOpen(true);
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    const finalCategory =
      category === '__custom__' ? customCategory.trim() : category.trim();

    if (!title.trim()) {
      onNotify('Dê um título para a mensagem.', 'error');
      return;
    }
    if (!finalCategory) {
      onNotify('Escolha ou informe uma categoria.', 'error');
      return;
    }
    if (!content.trim()) {
      onNotify('Digite o texto da mensagem.', 'error');
      return;
    }

    if (editingTemplate) {
      onUpdateTemplate(
        editingTemplate.id,
        title.trim(),
        finalCategory,
        content.trim(),
        note.trim()
      );
      onNotify('Mensagem atualizada na biblioteca!', 'success');
    } else {
      onAddTemplate(title.trim(), finalCategory, content.trim(), note.trim());
      onNotify('Nova mensagem salva no Bloco de mensagens!', 'success');
    }
    setFormOpen(false);
  };

  const handleCopy = async (tpl: SavedTemplate) => {
    const ok = await copyToClipboard(tpl.content);
    if (ok) {
      setCopiedId(tpl.id);
      onNotify('Mensagem copiada!', 'success');
      setTimeout(() => setCopiedId((curr) => (curr === tpl.id ? null : curr)), 1800);
    }
  };

  const openUseModal = (tpl: SavedTemplate) => {
    setUseTemplate(tpl);
    setTargetContactId(contacts[0]?.id || '');
    setTargetSlot(1);
  };

  const confirmUseInContact = () => {
    if (!useTemplate) return;
    if (!targetContactId) {
      onNotify('Cadastre ou selecione um cliente primeiro.', 'info');
      return;
    }
    onUseTemplateForContact(
      targetContactId,
      targetSlot,
      useTemplate.content,
      useTemplate.note || ''
    );
    setUseTemplate(null);
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Bloco de mensagens
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Cadastre e organize suas mensagens pré-cadastradas para selecionar como 1ª, 2ª ou 3ª mensagem na próxima aba.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          Nova mensagem
        </button>
      </div>

      {/* Search & Category Filter */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3.5">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título, categoria ou texto..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('Todas')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedCategory === 'Todas'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Todas ({templates.length})
          </button>
          {allCategories.map((cat) => {
            const count = templates.filter((t) => t.category === cat).length;
            if (count === 0 && selectedCategory !== cat) return null;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedCategory === cat
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Templates Grid */}
      {filteredTemplates.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <BookMarked className="w-7 h-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Nenhuma mensagem encontrada
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Salve seus textos mais utilizados e organize por categoria para copiar ou aplicar em clientes com um clique.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors"
          >
            <Plus className="w-4 h-4" />
            Criar primeira mensagem
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredTemplates.map((tpl) => {
            const isCopied = copiedId === tpl.id;
            return (
              <div
                key={tpl.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-slate-300 transition-colors"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-emerald-700">
                        {tpl.category}
                      </p>
                      <h3 className="mt-1 text-base font-bold text-slate-900 leading-snug">
                        {tpl.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(tpl)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors"
                        title="Editar mensagem"
                        aria-label="Editar mensagem"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPendingDelete(tpl)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                        title="Excluir mensagem"
                        aria-label="Excluir mensagem"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-slate-600 whitespace-pre-wrap leading-relaxed line-clamp-6">
                    {tpl.content}
                  </p>
                  {tpl.note && (
                    <p className="mt-2.5 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2 whitespace-pre-wrap line-clamp-3">
                      <strong className="text-slate-700">Obs.: </strong>
                      {tpl.note}
                    </p>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <p className="text-[11px] font-mono tabular-nums text-slate-400">
                    Atualizado em {formatDateTimeBR(tpl.updatedAt)}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopy(tpl)}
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
                    <button
                      type="button"
                      onClick={() => openUseModal(tpl)}
                      className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Usar em cliente
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Template Modal */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setFormOpen(false)}
        >
          <form
            onSubmit={handleSaveForm}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTemplate ? 'Editar mensagem salva' : 'Nova mensagem salva'}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label
                  htmlFor="tpl-title"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Título da mensagem
                </label>
                <input
                  id="tpl-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Promoção de fim de mês"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="tpl-category"
                    className="block text-xs font-medium text-slate-600 mb-1.5"
                  >
                    Categoria
                  </label>
                  <select
                    id="tpl-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  >
                    {SUGGESTED_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="__custom__">Outra categoria...</option>
                  </select>
                </div>

                {category === '__custom__' && (
                  <div>
                    <label
                      htmlFor="tpl-custom-category"
                      className="block text-xs font-medium text-slate-600 mb-1.5"
                    >
                      Nome da categoria
                    </label>
                    <input
                      id="tpl-custom-category"
                      type="text"
                      value={customCategory}
                      onChange={(e) => setCustomCategory(e.target.value)}
                      placeholder="Ex.: Aniversário"
                      className="w-full h-10 px-3.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    />
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="tpl-content"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Texto da mensagem
                </label>
                <textarea
                  id="tpl-content"
                  rows={5}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Digite ou cole aqui a mensagem que deseja guardar para futuras abordagens..."
                  className="w-full p-3.5 rounded-lg border border-slate-200 text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>

              <div>
                <label
                  htmlFor="tpl-note"
                  className="block text-xs font-medium text-slate-600 mb-1.5"
                >
                  Observação complementar (opcional)
                </label>
                <textarea
                  id="tpl-note"
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Anotação complementar desta mensagem (ex.: condições, prazo, lembrete interno)..."
                  className="w-full p-2.5 rounded-lg border border-slate-200 text-xs text-slate-800 leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
              >
                {editingTemplate ? 'Salvar alterações' : 'Salvar mensagem'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Use Template in Contact Modal */}
      {useTemplate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 animate-fade-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setUseTemplate(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
              <h2 className="text-lg font-bold text-slate-900">
                Aplicar mensagem em um cliente
              </h2>
              <button
                type="button"
                onClick={() => setUseTemplate(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
                aria-label="Fechar"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                <p className="text-xs font-medium text-emerald-700">
                  {useTemplate.category} · {useTemplate.title}
                </p>
                <p className="mt-1.5 text-xs text-slate-600 line-clamp-3 whitespace-pre-wrap">
                  {useTemplate.content}
                </p>
              </div>

              {contacts.length === 0 ? (
                <p className="text-sm text-slate-600">
                  Você ainda não possui clientes cadastrados. Adicione um contato na aba <strong>Cadastro de contatos</strong> primeiro.
                </p>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="use-contact-select"
                      className="block text-xs font-medium text-slate-600 mb-1.5"
                    >
                      Selecione o cliente
                    </label>
                    <select
                      id="use-contact-select"
                      value={targetContactId}
                      onChange={(e) => setTargetContactId(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                    >
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} — {c.phone}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1.5">
                      Qual campo deseja preencher?
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {([1, 2, 3] as MessageSlotNumber[]).map((s) => {
                        const meta = getSlotMeta(s);
                        const active = targetSlot === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setTargetSlot(s)}
                            className={`h-10 rounded-lg text-xs font-medium border transition-colors ${
                              active
                                ? `${meta.btnClass} border-transparent`
                                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setUseTemplate(null)}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancelar
              </button>
              {contacts.length > 0 && (
                <button
                  type="button"
                  onClick={confirmUseInContact}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium"
                >
                  Abrir no cadastro
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Excluir mensagem salva?"
        description={
          pendingDelete
            ? `A mensagem "${pendingDelete.title}" será removida permanentemente da sua biblioteca.`
            : ''
        }
        confirmLabel="Excluir mensagem"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteTemplate(pendingDelete.id);
            setPendingDelete(null);
            onNotify('Mensagem excluída da biblioteca.', 'info');
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
