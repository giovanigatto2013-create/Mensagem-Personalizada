import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Clock,
  Download,
  History,
  MessageSquare,
  Send,
  Users,
} from 'lucide-react';
import { AppTab, Contact } from '../types';
import {
  formatDateBR,
  getHighestSlot,
  getLastApproachDate,
  getRelativeDateISO,
  getTodayISO,
} from '../utils/format';
import { DateInputBR } from './DateInputBR';

type PeriodPreset = 'all' | '7d' | '30d' | 'month' | 'custom';

interface DashboardViewProps {
  contacts: Contact[];
  onNavigate: (tab: AppTab) => void;
  onSelectContactForEdit: (contactId: string) => void;
  onOpenHistory: (contact: Contact) => void;
  onExportBackup: () => void;
}

const STAGE_COLORS = {
  sem: '#CBD5E1',
  msg1: '#2563EB',
  msg2: '#EA580C',
  msg3: '#7C3AED',
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  contacts,
  onNavigate,
  onSelectContactForEdit,
  onOpenHistory,
  onExportBackup,
}) => {
  const [period, setPeriod] = useState<PeriodPreset>('all');
  const [customStart, setCustomStart] = useState<string>(getRelativeDateISO(-30));
  const [customEnd, setCustomEnd] = useState<string>(getTodayISO());

  const dateRange = useMemo(() => {
    const today = getTodayISO();
    if (period === 'all') return { start: '', end: '' };
    if (period === '7d') return { start: getRelativeDateISO(-6), end: today };
    if (period === '30d') return { start: getRelativeDateISO(-29), end: today };
    if (period === 'month') {
      const now = new Date();
      const firstDay = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
        2,
        '0'
      )}-01`;
      return { start: firstDay, end: today };
    }
    return { start: customStart, end: customEnd };
  }, [period, customStart, customEnd]);

  const stats = useMemo(() => {
    const { start, end } = dateRange;
    const inRange = (d: string) => {
      if (start && d < start) return false;
      if (end && d > end) return false;
      return true;
    };

    let msg1Count = 0;
    let msg2Count = 0;
    let msg3Count = 0;

    const byDate = new Map<string, { date: string; m1: number; m2: number; m3: number }>();

    const sevenDaysAgo = getRelativeDateISO(-6);
    const recentlyContactedSet = new Set<string>();

    const stageDistribution = {
      sem: 0,
      msg1: 0,
      msg2: 0,
      msg3: 0,
    };

    for (const contact of contacts) {
      const highest = getHighestSlot(contact);
      if (highest === 0) stageDistribution.sem += 1;
      else if (highest === 1) stageDistribution.msg1 += 1;
      else if (highest === 2) stageDistribution.msg2 += 1;
      else stageDistribution.msg3 += 1;

      const lastDate = getLastApproachDate(contact);
      if (lastDate && lastDate >= sevenDaysAgo) {
        recentlyContactedSet.add(contact.id);
      }

      for (const ev of contact.history) {
        if (!inRange(ev.date)) continue;
        if (ev.slot === 1) msg1Count += 1;
        if (ev.slot === 2) msg2Count += 1;
        if (ev.slot === 3) msg3Count += 1;

        const existing = byDate.get(ev.date) || {
          date: ev.date,
          m1: 0,
          m2: 0,
          m3: 0,
        };
        if (ev.slot === 1) existing.m1 += 1;
        if (ev.slot === 2) existing.m2 += 1;
        if (ev.slot === 3) existing.m3 += 1;
        byDate.set(ev.date, existing);
      }
    }

    const totalMessagesInPeriod = msg1Count + msg2Count + msg3Count;

    const timelineData = Array.from(byDate.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((item) => ({
        ...item,
        label: formatDateBR(item.date).slice(0, 5),
        fullDate: formatDateBR(item.date),
      }));

    const stageBarData = [
      { etapa: '1ª mensagem', quantidade: msg1Count, fill: STAGE_COLORS.msg1 },
      { etapa: '2ª mensagem', quantidade: msg2Count, fill: STAGE_COLORS.msg2 },
      { etapa: '3ª mensagem', quantidade: msg3Count, fill: STAGE_COLORS.msg3 },
    ];

    const stagePieData = [
      { name: 'Sem envio', value: stageDistribution.sem, color: STAGE_COLORS.sem },
      { name: 'Parou na 1ª', value: stageDistribution.msg1, color: STAGE_COLORS.msg1 },
      { name: 'Parou na 2ª', value: stageDistribution.msg2, color: STAGE_COLORS.msg2 },
      { name: 'Chegou na 3ª', value: stageDistribution.msg3, color: STAGE_COLORS.msg3 },
    ].filter((d) => d.value > 0);

    const recentClients = contacts
      .map((contact) => ({ contact, lastDate: getLastApproachDate(contact) }))
      .filter((item): item is { contact: Contact; lastDate: string } => Boolean(item.lastDate))
      .sort((a, b) => b.lastDate.localeCompare(a.lastDate))
      .slice(0, 6);

    return {
      totalContacts: contacts.length,
      msg1Count,
      msg2Count,
      msg3Count,
      totalMessagesInPeriod,
      recentlyContacted: recentlyContactedSet.size,
      timelineData,
      stageBarData,
      stagePieData,
      recentClients,
    };
  }, [contacts, dateRange]);

  const periodLabel = useMemo(() => {
    switch (period) {
      case '7d':
        return 'Últimos 7 dias';
      case '30d':
        return 'Últimos 30 dias';
      case 'month':
        return 'Este mês';
      case 'custom':
        return `${formatDateBR(customStart)} até ${formatDateBR(customEnd)}`;
      default:
        return 'Todo o período';
    }
  }, [period, customStart, customEnd]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header & Period Filter */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Resumo das abordagens enviadas pelo WhatsApp · {periodLabel}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-white border border-slate-200 overflow-x-auto">
            {[
              { id: 'all' as const, label: 'Tudo' },
              { id: '7d' as const, label: '7 dias' },
              { id: '30d' as const, label: '30 dias' },
              { id: 'month' as const, label: 'Este mês' },
              { id: 'custom' as const, label: 'Período' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPeriod(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  period === item.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onExportBackup}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            title="Baixar cópia de segurança em arquivo JSON"
          >
            <Download className="w-3.5 h-3.5" />
            Backup
          </button>
        </div>
      </div>

      {/* Custom Date Range */}
      {period === 'custom' && (
        <div className="flex flex-wrap items-end gap-3 p-4 rounded-xl bg-white border border-slate-200">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Data inicial
            </label>
            <DateInputBR
              value={customStart}
              onChange={setCustomStart}
              className="w-[170px]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Data final
            </label>
            <DateInputBR
              value={customEnd}
              onChange={setCustomEnd}
              className="w-[170px]"
            />
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Total de clientes cadastrados
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.totalContacts}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Base ativa sem telefones duplicados
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Mensagens enviadas no período
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.totalMessagesInPeriod}
            </p>
            <p className="mt-1 text-xs text-slate-500">{periodLabel}</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center shrink-0">
            <Send className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Clientes contatados recentemente
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.recentlyContacted}
            </p>
            <p className="mt-1 text-xs text-slate-500">Nos últimos 7 dias</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-blue-700">
              Total de primeiras mensagens
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.msg1Count}
            </p>
            <p className="mt-1 text-xs text-slate-500">1ª abordagem registrada</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-orange-700">
              Total de segundas mensagens
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.msg2Count}
            </p>
            <p className="mt-1 text-xs text-slate-500">2ª abordagem registrada</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-violet-700">
              Total de terceiras mensagens
            </p>
            <p className="mt-2 text-3xl font-bold text-slate-900 font-mono tabular-nums">
              {stats.msg3Count}
            </p>
            <p className="mt-1 text-xs text-slate-500">3ª abordagem registrada</p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-violet-50 text-violet-600 flex items-center justify-center shrink-0">
            <MessageSquare className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Empty state CTA when no contacts yet */}
      {contacts.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Nenhum cliente cadastrado ainda
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 max-w-md mx-auto">
            Adicione seu primeiro contato e registre as abordagens enviadas pelo WhatsApp para acompanhar os gráficos e indicadores aqui.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('cadastro')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium transition-colors"
            >
              Cadastrar primeiro contato
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('mensagens')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium transition-colors"
            >
              Ver minhas mensagens salvas
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Charts Grid */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* Timeline stacked chart */}
            <div className="xl:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Evolução de mensagens por data
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Comparativo entre 1ª, 2ª e 3ª abordagem (últimas 14 datas com envio)
                  </p>
                </div>
              </div>

              {stats.timelineData.length === 0 ? (
                <div className="flex-1 min-h-[260px] flex items-center justify-center text-sm text-slate-500">
                  Nenhuma mensagem registrada no período selecionado.
                </div>
              ) : (
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={stats.timelineData}
                      margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 12, fill: '#64748B' }}
                        axisLine={{ stroke: '#E2E8F0' }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12, fill: '#64748B' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #E2E8F0',
                          boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.08)',
                          fontSize: '12px',
                        }}
                        labelFormatter={(_, payload) =>
                          payload?.[0]?.payload?.fullDate
                            ? `Data: ${payload[0].payload.fullDate}`
                            : ''
                        }
                      />
                      <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '12px' }} />
                      <Bar
                        dataKey="m1"
                        name="1ª mensagem"
                        stackId="a"
                        fill={STAGE_COLORS.msg1}
                        radius={[0, 0, 0, 0]}
                      />
                      <Bar
                        dataKey="m2"
                        name="2ª mensagem"
                        stackId="a"
                        fill={STAGE_COLORS.msg2}
                        radius={[0, 0, 0, 0]}
                      />
                      <Bar
                        dataKey="m3"
                        name="3ª mensagem"
                        stackId="a"
                        fill={STAGE_COLORS.msg3}
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            {/* Donut distribution chart */}
            <div className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col">
              <div className="mb-4">
                <h2 className="text-base font-bold text-slate-900">
                  Clientes por estágio de abordagem
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Situação atual dos {stats.totalContacts} contatos cadastrados
                </p>
              </div>

              {stats.stagePieData.length === 0 ? (
                <div className="flex-1 min-h-[260px] flex items-center justify-center text-sm text-slate-500">
                  Sem dados suficientes para exibir o gráfico.
                </div>
              ) : (
                <div className="h-[280px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.stagePieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="46%"
                        innerRadius={62}
                        outerRadius={94}
                        paddingAngle={3}
                      >
                        {stats.stagePieData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} stroke="none" />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #E2E8F0',
                          fontSize: '12px',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: '12px' }} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Secondary Row: Stage totals chart + Recent clients */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-5 rounded-2xl bg-white border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900">
                Volume por etapa no período
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 mb-5">
                Comparação direta entre as três etapas
              </p>
              <div className="h-[220px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={stats.stageBarData}
                    margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="etapa"
                      tick={{ fontSize: 12, fill: '#475569' }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 12, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="quantidade" name="Mensagens" radius={[8, 8, 0, 0]} maxBarSize={64}>
                      {stats.stageBarData.map((entry) => (
                        <Cell key={entry.etapa} fill={entry.fill} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="xl:col-span-7 rounded-2xl bg-white border border-slate-200 p-6 flex flex-col">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Clientes contatados recentemente
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Últimas abordagens registradas no sistema
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('historico')}
                  className="text-xs font-medium text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  Ver histórico
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {stats.recentClients.length === 0 ? (
                <div className="flex-1 py-10 text-center text-sm text-slate-500">
                  Nenhum cliente recebeu mensagem registrada ainda.
                </div>
              ) : (
                <div className="overflow-x-auto -mx-6 px-6">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                        <th className="py-2.5 pr-4">Cliente</th>
                        <th className="py-2.5 pr-4">Telefone</th>
                        <th className="py-2.5 pr-4">Último envio</th>
                        <th className="py-2.5 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {stats.recentClients.map(({ contact, lastDate }) => {
                        const highest = getHighestSlot(contact);
                        return (
                          <tr
                            key={contact.id}
                            className="hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="py-3 pr-4">
                              <div className="font-medium text-slate-900">
                                {contact.name}
                              </div>
                              <div className="text-xs text-slate-500">
                                Etapa atual: {highest > 0 ? `${highest}ª mensagem` : 'Sem envio'}
                              </div>
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                              {contact.phone}
                            </td>
                            <td className="py-3 pr-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                              {formatDateBR(lastDate)}
                            </td>
                            <td className="py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onOpenHistory(contact)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                                >
                                  <History className="w-3.5 h-3.5" />
                                  Histórico
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onSelectContactForEdit(contact.id)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 hover:bg-emerald-50 transition-colors"
                                >
                                  Abrir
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
          </div>
        </>
      )}
    </div>
  );
};
