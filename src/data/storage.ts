import { Contact, ContactDraft, MessageBlock, MessageSlotNumber, SavedTemplate } from '../types';
import { generateId, getTodayISO } from '../utils/format';

const CONTACTS_KEY = 'mp_contacts_v1';
const TEMPLATES_KEY = 'mp_templates_v1';
const DRAFTS_KEY = 'mp_drafts_v1';
const TEMPLATES_INIT_KEY = 'mp_templates_initialized_v1';

export function getStarterTemplates(): SavedTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: generateId(),
      title: 'Apresentação inicial amigável',
      category: 'Primeiro contato',
      content:
        'Olá, tudo bem? Estou entrando em contato para apresentar nossas opções e me colocar à disposição caso precise de alguma informação. Posso te ajudar com algo hoje?',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Retomada de cliente sem compra',
      category: 'Cliente inativo',
      content:
        'Olá! Faz um tempo desde nosso último atendimento e passamos para saber como você está. Caso tenha interesse, estamos com novidades e condições especiais para o seu retorno.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Divulgação de oferta especial',
      category: 'Promoções',
      content:
        'Olá! Preparamos uma promoção exclusiva para esta semana e lembrei de você. Se quiser conferir os detalhes e aproveitar antes que encerre, é só me responder por aqui.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Campanha volta às aulas',
      category: 'Volta às aulas',
      content:
        'Olá, tudo bem? A temporada de Volta às Aulas já começou por aqui! Estamos com tudo organizado para te atender com agilidade. Quer que eu te envie as opções disponíveis?',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Acompanhamento após entrega',
      category: 'Pós-venda',
      content:
        'Olá! Passando para saber se deu tudo certo com seu pedido e se você ficou satisfeito(a). Se precisar de qualquer suporte ou ajuste, estou à disposição!',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Lembrete educado de retorno',
      category: 'Cobrança de retorno',
      content:
        'Olá! Só passando para confirmar se você conseguiu analisar a proposta que enviamos. Fico à disposição para tirar dúvidas ou adaptar o que for necessário.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Agradecimento pela confiança',
      category: 'Agradecimento',
      content:
        'Muito obrigado(a) pela confiança e pela preferência! É sempre um prazer te atender. Sempre que precisar, pode contar conosco.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: generateId(),
      title: 'Condição para reativação',
      category: 'Reativação de clientes',
      content:
        'Olá! Sentimos sua falta por aqui. Separamos uma condição especial para o seu retorno neste mês. Gostaria que eu te explicasse como funciona?',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function migrateContactBlocks(contact: Contact): Contact {
  const safeHistory = Array.isArray(contact.history) ? contact.history : [];
  if (Array.isArray(contact.blocks)) {
    return {
      ...contact,
      history: safeHistory,
      blocks: contact.blocks,
    };
  }

  const hasAnySlot = Boolean(
    contact.messages?.[1]?.text?.trim() ||
      contact.messages?.[2]?.text?.trim() ||
      contact.messages?.[3]?.text?.trim()
  );

  if (!hasAnySlot && safeHistory.length === 0) {
    return {
      ...contact,
      history: safeHistory,
      blocks: [],
    };
  }

  const blockId = generateId();
  const slotDates = ([1, 2, 3] as MessageSlotNumber[])
    .map((s) => contact.messages?.[s]?.date)
    .filter((d): d is string => Boolean(d));
  const primaryDate =
    slotDates.sort()[0] ||
    safeHistory[0]?.date ||
    contact.createdAt?.slice(0, 10) ||
    getTodayISO();

  const initialBlock: MessageBlock = {
    id: blockId,
    number: 1,
    date: primaryDate,
    createdAt: contact.createdAt || new Date().toISOString(),
    updatedAt: contact.updatedAt || contact.createdAt || new Date().toISOString(),
    messages: {
      1: contact.messages?.[1] ?? null,
      2: contact.messages?.[2] ?? null,
      3: contact.messages?.[3] ?? null,
    },
  };

  return {
    ...contact,
    blocks: [initialBlock],
    history: safeHistory.map((ev) => (ev.blockId ? ev : { ...ev, blockId })),
  };
}

export function loadContacts(): Contact[] {
  try {
    const raw = localStorage.getItem(CONTACTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? (parsed as Contact[]).map(migrateContactBlocks)
      : [];
  } catch {
    return [];
  }
}

export function saveContacts(contacts: Contact[]): void {
  try {
    localStorage.setItem(CONTACTS_KEY, JSON.stringify(contacts));
  } catch {
    // Handle storage quota gracefully in UI if needed
  }
}

export function loadTemplates(): SavedTemplate[] {
  try {
    const raw = localStorage.getItem(TEMPLATES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    // Seed editable starter models once on first launch
    const initialized = localStorage.getItem(TEMPLATES_INIT_KEY);
    if (!initialized) {
      const starters = getStarterTemplates();
      localStorage.setItem(TEMPLATES_KEY, JSON.stringify(starters));
      localStorage.setItem(TEMPLATES_INIT_KEY, '1');
      return starters;
    }
    return [];
  } catch {
    return [];
  }
}

export function saveTemplates(templates: SavedTemplate[]): void {
  try {
    localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
    localStorage.setItem(TEMPLATES_INIT_KEY, '1');
  } catch {
    // Ignore storage error
  }
}

export function loadDrafts(): Record<string, ContactDraft> {
  try {
    const raw = localStorage.getItem(DRAFTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveDrafts(drafts: Record<string, ContactDraft>): void {
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
  } catch {
    // Ignore storage error
  }
}
