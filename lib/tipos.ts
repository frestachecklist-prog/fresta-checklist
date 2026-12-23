export type StatusOS = 'aguardando' | 'em_execucao' | 'aguardando_peca' | 'finalizada' | 'entregue';
export type StatusItem = 'pendente' | 'ok' | 'atencao' | 'nao_aplica';

export interface ItemChecklist {
  id: string;
  categoria: string;
  item: string;
  status: StatusItem;
  observacao?: string;
}

export interface Cliente {
  id: string;
  nome: string;
  telefone?: string;
  email?: string;
  documento?: string;
  observacoes?: string;
}

// Item atendido pela OS: pode ser um veículo, um equipamento, um imóvel/ambiente
// ou qualquer outro objeto da operação do cliente. A tabela no banco continua
// chamando "veiculos" por compatibilidade; na tela é "Item/Equipamento".
export type TipoItem = 'Veículo' | 'Equipamento' | 'Imóvel/Ambiente' | 'Outro';
export const TIPOS_ITEM: TipoItem[] = ['Veículo', 'Equipamento', 'Imóvel/Ambiente', 'Outro'];

export interface ItemAtendido {
  id: string;
  clienteId: string;
  tipo: TipoItem;
  marca?: string;
  modelo: string; // nome/descrição do item
  ano?: number | null;
  identificacao?: string; // placa, nº de série, código, endereço…
  km?: number | null; // só faz sentido para veículo
}

export interface OrdemServico {
  id: string;
  numero: number;
  clienteId?: string;
  itemId?: string;
  cliente: string;
  item: string;
  identificacao: string;
  categoria: string;
  status: StatusOS;
  descricao?: string;
  valor?: number | null;
  data: string; // ISO
  arquivada: boolean;
  itens: ItemChecklist[];
}

export interface ModeloChecklist {
  id: string;
  nome: string;
  itens: Array<{ categoria: string; item: string }>;
}

export const ROTULO_STATUS: Record<StatusOS, string> = {
  aguardando: 'Aguardando',
  em_execucao: 'Em execução',
  aguardando_peca: 'Aguardando material',
  finalizada: 'Finalizada',
  entregue: 'Entregue',
};

// Segmento/ramo da empresa: define categorias e itens sugeridos, mas tudo é
// editável pela empresa — a especificidade vem da operação do cliente.
export const SEGMENTOS = [
  'Oficina mecânica',
  'Laudo/inspeção técnica',
  'Manutenção',
  'Construção',
  'Limpeza',
  'Outro',
] as const;
export type Segmento = (typeof SEGMENTOS)[number];

export const CATEGORIAS_POR_SEGMENTO: Record<string, string[]> = {
  'Oficina mecânica': ['Revisão', 'Motor', 'Freios', 'Suspensão', 'Elétrica', 'Troca de óleo', 'Outro'],
  'Laudo/inspeção técnica': ['Laudo', 'Inspeção', 'Vistoria', 'Avaliação', 'Outro'],
  'Manutenção': ['Preventiva', 'Corretiva', 'Instalação', 'Reparo', 'Outro'],
  'Construção': ['Obra', 'Reforma', 'Vistoria de entrega', 'Manutenção predial', 'Outro'],
  'Limpeza': ['Limpeza comum', 'Pós-obra', 'Limpeza pesada', 'Outro'],
  'Outro': ['Geral', 'Inspeção', 'Manutenção', 'Outro'],
};

export const categoriasDoSegmento = (segmento?: string): string[] =>
  CATEGORIAS_POR_SEGMENTO[segmento ?? ''] ?? CATEGORIAS_POR_SEGMENTO['Outro'];

// Categorias padrão (segmento genérico); a empresa edita as dela em Configurações.
export const CATEGORIAS = categoriasDoSegmento('Outro');

export function progresso(os: OrdemServico): number {
  if (!os.itens.length) return 0;
  const feitos = os.itens.filter((i) => i.status !== 'pendente').length;
  return Math.round((feitos / os.itens.length) * 100);
}

export const ITENS_POR_SEGMENTO: Record<string, Array<[string, string]>> = {
  'Oficina mecânica': [
    ['Motor', 'Nível e vazamento de óleo'],
    ['Motor', 'Correias e mangueiras'],
    ['Freios', 'Pastilhas e discos'],
    ['Freios', 'Fluido de freio'],
    ['Suspensão', 'Amortecedores'],
    ['Suspensão', 'Pneus e calibragem'],
    ['Elétrica', 'Bateria e alternador'],
    ['Elétrica', 'Luzes e faróis'],
  ],
  'Laudo/inspeção técnica': [
    ['Estrutura', 'Fissuras e trincas'],
    ['Estrutura', 'Umidade e infiltração'],
    ['Instalações', 'Elétrica'],
    ['Instalações', 'Hidráulica'],
    ['Acabamento', 'Pintura e revestimentos'],
    ['Segurança', 'Itens de segurança'],
  ],
  'Manutenção': [
    ['Geral', 'Funcionamento geral'],
    ['Geral', 'Ruídos e vibrações'],
    ['Elétrica', 'Alimentação e cabos'],
    ['Limpeza', 'Filtros e partes móveis'],
    ['Segurança', 'Proteções e sensores'],
  ],
  'Construção': [
    ['Estrutura', 'Alvenaria e estrutura'],
    ['Instalações', 'Elétrica'],
    ['Instalações', 'Hidráulica'],
    ['Acabamento', 'Pisos e revestimentos'],
    ['Acabamento', 'Pintura'],
    ['Limpeza', 'Limpeza final da obra'],
  ],
  'Limpeza': [
    ['Ambientes', 'Pisos'],
    ['Ambientes', 'Vidros e espelhos'],
    ['Banheiros', 'Louças e metais'],
    ['Cozinha', 'Bancadas e eletros'],
    ['Geral', 'Retirada de resíduos'],
  ],
  'Outro': [
    ['Geral', 'Condição geral'],
    ['Geral', 'Funcionamento'],
    ['Segurança', 'Itens de segurança'],
    ['Limpeza', 'Limpeza e organização'],
  ],
};

export const itensDoSegmento = (segmento?: string): Array<[string, string]> =>
  ITENS_POR_SEGMENTO[segmento ?? ''] ?? ITENS_POR_SEGMENTO['Outro'];

export const ITENS_PADRAO = itensDoSegmento('Outro');

const montarItens = (prefixo: string, pares: Array<[string, string]>, feitos: number): ItemChecklist[] =>
  pares.map(([categoria, item], idx) => ({
    id: `${prefixo}-${idx}`,
    categoria,
    item,
    status: idx < feitos ? 'ok' : 'pendente',
  }));

// Dados de exemplo do modo demonstração (sem variáveis do Supabase):
// genéricos, cobrindo operações diferentes.
export const CLIENTES_EXEMPLO: Cliente[] = [
  { id: 'c1', nome: 'Maria Silva', telefone: '(11) 99999-0001' },
  { id: 'c2', nome: 'Condomínio Alphaville', telefone: '(11) 99999-0002' },
  { id: 'c3', nome: 'Padaria Trigo Real', telefone: '(11) 99999-0003' },
  { id: 'c4', nome: 'Carlos Lima', telefone: '(11) 99999-0004' },
  { id: 'c5', nome: 'Imobiliária Horizonte', telefone: '(11) 99999-0005' },
];

export const ITENS_EXEMPLO: ItemAtendido[] = [
  { id: 'v1', clienteId: 'c1', tipo: 'Veículo', modelo: 'Onix 1.0', ano: 2022, identificacao: 'ABC1D23' },
  { id: 'v2', clienteId: 'c2', tipo: 'Imóvel/Ambiente', modelo: 'Bloco B — fachada e garagem', identificacao: 'Rua das Flores, 120' },
  { id: 'v3', clienteId: 'c3', tipo: 'Equipamento', modelo: 'Ar-condicionado split 18.000 BTUs', identificacao: 'Série AC-88412' },
  { id: 'v4', clienteId: 'c4', tipo: 'Veículo', modelo: 'Gol', ano: 2019, identificacao: 'QWE4R56' },
  { id: 'v5', clienteId: 'c5', tipo: 'Imóvel/Ambiente', modelo: 'Apto 72 — vistoria de saída', identificacao: 'Ed. Horizonte' },
];

export const MODELOS_EXEMPLO: ModeloChecklist[] = [
  {
    id: 'm1', nome: 'Revisão veicular completa',
    itens: itensDoSegmento('Oficina mecânica').map(([categoria, item]) => ({ categoria, item })),
  },
  {
    id: 'm2', nome: 'Vistoria de imóvel',
    itens: itensDoSegmento('Laudo/inspeção técnica').map(([categoria, item]) => ({ categoria, item })),
  },
];

export const ORDENS_EXEMPLO: OrdemServico[] = [
  { id: 'os1', numero: 101, clienteId: 'c1', itemId: 'v1', cliente: 'Maria Silva', item: 'Onix 1.0 2022', identificacao: 'ABC1D23', categoria: 'Revisão', status: 'em_execucao', data: new Date().toISOString(), arquivada: false, itens: montarItens('os1', itensDoSegmento('Oficina mecânica'), 5) },
  { id: 'os2', numero: 102, clienteId: 'c2', itemId: 'v2', cliente: 'Condomínio Alphaville', item: 'Bloco B — fachada e garagem', identificacao: 'Rua das Flores, 120', categoria: 'Laudo', status: 'aguardando_peca', data: new Date().toISOString(), arquivada: false, itens: montarItens('os2', itensDoSegmento('Laudo/inspeção técnica'), 3) },
  { id: 'os3', numero: 103, clienteId: 'c3', itemId: 'v3', cliente: 'Padaria Trigo Real', item: 'Ar-condicionado split 18.000 BTUs', identificacao: 'Série AC-88412', categoria: 'Preventiva', status: 'aguardando', data: new Date().toISOString(), arquivada: false, itens: montarItens('os3', itensDoSegmento('Manutenção'), 0) },
  { id: 'os4', numero: 104, clienteId: 'c4', itemId: 'v4', cliente: 'Carlos Lima', item: 'Gol 2019', identificacao: 'QWE4R56', categoria: 'Motor', status: 'finalizada', data: new Date().toISOString(), arquivada: false, itens: montarItens('os4', itensDoSegmento('Oficina mecânica'), 8) },
  { id: 'os5', numero: 98, clienteId: 'c5', itemId: 'v5', cliente: 'Imobiliária Horizonte', item: 'Apto 72 — vistoria de saída', identificacao: 'Ed. Horizonte', categoria: 'Vistoria', status: 'entregue', data: new Date(Date.now() - 864e5 * 6).toISOString(), arquivada: true, itens: montarItens('os5', itensDoSegmento('Laudo/inspeção técnica'), 6) },
];
