export type AppTab =
  | 'cadastro'
  | 'mensagens'
  | 'selecionar'
  | 'historico'
  | 'envio'
  | 'dashboard';

export type MessageSlotNumber = 1 | 2 | 3;

export const SUGGESTED_CATEGORIES = [
  'Primeiro contato',
  'Cliente inativo',
  'Promoções',
  'Volta às aulas',
  'Pós-venda',
  'Cobrança de retorno',
  'Agradecimento',
  'Reativação de clientes',
] as const;

export interface MessageSlot {
  text: string;
  date: string; // ISO YYYY-MM-DD (displayed as DD/MM/AAAA)
  savedAt: string; // ISO timestamp
  note?: string; // Observação complementar daquela mensagem
  resolved?: boolean; // Bloco de mensagem marcado como resolvido (sem excluir o cliente)
  resolvedAt?: string; // ISO timestamp
}

export interface HistoryEvent {
  id: string;
  blockId?: string; // Independent saved message block this event belongs to
  slot: MessageSlotNumber;
  text: string;
  date: string; // ISO YYYY-MM-DD
  recordedAt: string; // ISO timestamp
  note?: string; // Observação complementar
  resolved?: boolean; // Status resolvido deste bloco de mensagem
  resolvedAt?: string; // ISO timestamp
}

export interface MessageBlock {
  id: string;
  number: number; // Sequential number per client (1, 2, 3...)
  date: string; // Primary date of this block (ISO YYYY-MM-DD)
  createdAt: string; // ISO timestamp
  updatedAt: string; // ISO timestamp
  messages: {
    1: MessageSlot | null;
    2: MessageSlot | null;
    3: MessageSlot | null;
  };
}

export interface Contact {
  id: string;
  name: string;
  phone: string; // Formatted Brazilian phone e.g. (11) 99999-9999
  normalizedPhone: string; // Digits only (for duplicate check)
  createdAt: string;
  updatedAt: string;
  messages: {
    1: MessageSlot | null;
    2: MessageSlot | null;
    3: MessageSlot | null;
  };
  blocks?: MessageBlock[];
  history: HistoryEvent[];
}

export interface SavedTemplate {
  id: string;
  title: string;
  category: string;
  content: string;
  note?: string; // Observação complementar opcional do modelo
  createdAt: string;
  updatedAt: string;
}

export interface ContactDraftSlot {
  text: string;
  date: string;
  note?: string;
}

export interface ContactDraft {
  1: ContactDraftSlot;
  2: ContactDraftSlot;
  3: ContactDraftSlot;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}
