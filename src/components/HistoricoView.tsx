import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit3,
  FileDown,
  FileSpreadsheet,
  FileText,
  History,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Contact } from '../types';
import {
  formatDateBR,
  getHighestSlot,
  getLastApproachDate,
  normalizePhone,
} from '../utils/format';
import {
  exportContactsToCSV,
  exportContactsToExcel,
} from '../utils/export';
import { DateInputBR } from './DateInputBR';
import { ConfirmDialog } from './ConfirmDialog';

interface HistoricoViewProps {
  contacts: Contact[];
  onOpenHistory: (contact: Contact) => void;
  onEditContact: (contactId: string) => void;
  onDeleteContact: (contactId: string) => void;
  onSendToPdf?: (contactIds: string[]) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onNotify: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type StageFilter = 'all' | '0' | '1' | '2' | '3';

export const HistoricoView: React.FC<HistoricoViewProps> = ({
  contacts,
  onOpenHistory,
  onEditContact,
  onDeleteContact,
  onSendToPdf,
  onExportBackup,
  onImportBackup,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [dateStart, setDateStart] = useState('');
  const [dateEnd, setDateEnd] = useState('');
  const [stageFilter, setStageFilter] = useState<StageFilter>('all');
  const [pendingDelete, setPendingDelete] = useState<Contact | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizePhone(search);

    return contacts
      .filter((contact) => {
        if (q) {
          const matchesText =
            contact.name.toLowerCase().includes(q) ||
            contact.phone.toLowerCase().includes(q) ||
            (qDigits.length > 0 && contact.normalizedPhone.includes(qDigits));
          if (!matchesText) return false;
        }

        if (stageFilter !== 'all') {
          const highest = getHighestSlot(contact);
          if (String(highest) !== stageFilter) return false;
        }

        if (dateStart || dateEnd) {
          const dates: string[] = [];
          if (contact.messages[1]?.date) dates.push(contact.messages[1].date);
          if (contact.messages[2]?.date) dates.push(contact.messages[2].date);
          if (contact.messages[3]?.date) dates.push(contact.messages[3].date);
          for (const ev of contact.history) dates.push(ev.date);

          const hasMatch = dates.some((d) => {
            if (dateStart && d < dateStart) return false;
            if (dateEnd && d > dateEnd) return false;
            return true;
          });
          if (!hasMatch) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const la = getLastApproachDate(a) || '';
        const lb = getLastApproachDate(b) || '';
        if (lb !== la) return lb.localeCompare(la);
        return b.createdAt.localeCompare(a.createdAt);
      });
  }, [contacts, search, dateStart, dateEnd, stageFilter]);

  const hasActiveFilters = Boolean(search || dateStart || dateEnd || stageFilter !== 'all');

  const clearFilters = () => {
    setSearch('');
    setDateStart('');
    setDateEnd('');
    setStageFilter('all');
  };

  const handleExportExcel = () => {
    exportContactsToExcel(filtered);
    onNotify(
      `Planilha Excel exportada com ${filtered.length} ${
        filtered.length === 1 ? 'contato' : 'contatos'
      }.`,
      'success'
    );
  };

  const handleExportCSV = () => {
    exportContactsToCSV(filtered);
    onNotify(
      `Arquivo CSV exportado com ${filtered.length} ${
        filtered.length === 1 ? 'contato' : 'contatos'
      }.`,
      'success'
    );
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Histórico de contatos
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Consulte todos os clientes registrados, datas das abordagens e exporte para Excel ou CSV.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSendToPdf && filtered.length > 0 && (
            <button
              type="button"
              onClick={() => onSendToPdf(filtered.map((c) => c.id))}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              title="Levar os clientes exibidos para a aba Envio e PDF"
            >
              <FileDown className="w-4 h-4 text-emerald-400" />
              Gerar PDF ({filtered.length})
            </button>
          )}
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Exportar Excel
          </button>
          <button
            type="button"
            onClick={handleExportCSV}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            Exportar CSV
          </button>
          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            title="Baixar backup completo em JSON"
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            title="Restaurar backup JSON"
          >
            <Upload className="w-3.5 h-3.5" />
            Importar
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) onImportBackup(file);
              e.target.value = '';
            }}
          />
        </div>
      </div>

      {/* Filters Card */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-5">
            <label
              htmlFor="history-search"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Pesquisar por nome ou telefone
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="history-search"
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Digite o nome ou número do WhatsApp..."
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
              />
            </div>
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="history-start"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              De (DD/MM/AAAA)
            </label>
            <DateInputBR
              id="history-start"
              value={dateStart}
              onChange={setDateStart}
              allowEmpty
            />
          </div>

          <div className="md:col-span-3">
            <label
              htmlFor="history-end"
              className="block text-xs font-medium text-slate-600 mb-1.5"
            >
              Até (DD/MM/AAAA)
            </label>
            <DateInputBR
              id="history-end"
              value={dateEnd}
              onChange={setDateEnd}
              allowEmpty
            />
          </div>

          <div className="md:col-span-1">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="w-full h-10 inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 transition-colors"
                title="Limpar filtros"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 overflow-x-auto">
            {[
              { id: 'all' as const, label: 'Todos' },
              { id: '0' as const, label: 'Sem envio' },
              { id: '1' as const, label: 'Até 1ª msg' },
              { id: '2' as const, label: 'Até 2ª msg' },
              { id: '3' as const, label: 'Com 3ª msg' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setStageFilter(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  stageFilter === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Exibindo {filtered.length} de {contacts.length}{' '}
            {contacts.length === 1 ? 'cliente' : 'clientes'}
          </p>
        </div>
      </div>

      {/* Contacts Table */}
      <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-semibold text-slate-800">
              {contacts.length === 0
                ? 'Nenhum contato cadastrado até o momento.'
                : 'Nenhum registro encontrado com os filtros aplicados.'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {contacts.length === 0
                ? 'Cadastre clientes na aba Cadastro de contatos para visualizar o histórico aqui.'
                : 'Tente limpar a pesquisa ou ampliar o período selecionado.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3.5 px-5 whitespace-nowrap">Nome do cliente</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Telefone</th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-blue-700">
                    1ª mensagem
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-orange-700">
                    2ª mensagem
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap text-violet-700">
                    3ª mensagem
                  </th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Última abordagem</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((contact) => {
                  const lastDate = getLastApproachDate(contact);
                  return (
                    <tr
                      key={contact.id}
                      className="hover:bg-slate-50/80 transition-colors"
                    >
                      <td className="py-3.5 px-5">
                        <div className="font-medium text-slate-900">
                          {contact.name}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                          {contact.history.length}{' '}
                          {contact.history.length === 1
                            ? 'registro salvo'
                            : 'registros salvos'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                        {contact.phone}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatDateBR(contact.messages[1]?.date)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatDateBR(contact.messages[2]?.date)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                        {formatDateBR(contact.messages[3]?.date)}
                      </td>
                      <td className="py-3.5 px-4 font-mono tabular-nums text-xs font-medium text-slate-900 whitespace-nowrap">
                        {formatDateBR(lastDate)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenHistory(contact)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors"
                            title="Ver histórico completo"
                          >
                            <History className="w-3.5 h-3.5" />
                            Ver histórico
                          </button>
                          <button
                            type="button"
                            onClick={() => onEditContact(contact.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            title="Editar no cadastro"
                            aria-label="Editar no cadastro"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPendingDelete(contact)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 transition-colors"
                            title="Excluir contato"
                            aria-label="Excluir contato"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Excluir contato?"
        description={
          pendingDelete
            ? `Tem certeza que deseja excluir ${pendingDelete.name} (${pendingDelete.phone}) e todos os seus ${pendingDelete.history.length} registros de mensagens?`
            : ''
        }
        confirmLabel="Excluir contato"
        onConfirm={() => {
          if (pendingDelete) {
            onDeleteContact(pendingDelete.id);
            setPendingDelete(null);
            onNotify('Contato excluído com sucesso.', 'info');
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
};
