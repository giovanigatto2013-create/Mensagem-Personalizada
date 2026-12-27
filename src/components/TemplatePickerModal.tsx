import React, { useEffect, useMemo, useState } from 'react';
import { BookMarked, Search, X } from 'lucide-react';
import { MessageSlotNumber, SavedTemplate } from '../types';
import { getSlotMeta } from '../utils/format';

interface TemplatePickerModalProps {
  open: boolean;
  targetSlot: MessageSlotNumber;
  templates: SavedTemplate[];
  onSelect: (template: SavedTemplate) => void;
  onClose: () => void;
}

export const TemplatePickerModal: React.FC<TemplatePickerModalProps> = ({
  open,
  targetSlot,
  templates,
  onSelect,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Todas');

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setCategory('Todas');
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const categories = useMemo(() => {
    const set = new Set<string>(templates.map((t) => t.category));
    return ['Todas', ...Array.from(set)];
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return templates.filter((t) => {
      if (category !== 'Todas' && t.category !== category) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.content.toLowerCase().includes(q)
      );
    });
  }, [templates, search, category]);

  if (!open) return null;

  const slotMeta = getSlotMeta(targetSlot);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4 animate-fade-in"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[84vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-slate-50/70">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <BookMarked className="w-3.5 h-3.5 text-emerald-600" />
              <span>Biblioteca Minhas Mensagens</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${slotMeta.textClass}`}>
                Inserir na {slotMeta.label}
              </span>
            </div>
            <h3 className="mt-1 text-lg font-bold text-slate-900">
              Selecionar mensagem salva
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-4 border-b border-slate-200 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Pesquisar por título, categoria ou texto..."
              className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === cat
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Nenhuma mensagem salva encontrada para este filtro.
            </div>
          ) : (
            filtered.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-200 p-4 hover:border-emerald-400 hover:bg-emerald-50/20 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-emerald-700">
                      {tpl.category}
                    </p>
                    <h4 className="mt-0.5 text-sm font-semibold text-slate-900">
                      {tpl.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(tpl);
                      onClose();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${slotMeta.btnClass}`}
                  >
                    Usar texto
                  </button>
                </div>
                <p className="mt-2.5 text-sm text-slate-600 whitespace-pre-wrap leading-relaxed line-clamp-4">
                  {tpl.content}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
