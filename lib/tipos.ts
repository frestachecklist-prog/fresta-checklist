export type StatusOS = 'aguardando' | 'em_execucao' | 'aguardando_peca' | 'finalizada' | 'entregue';
export type StatusItem = 'pendente' | 'ok' | 'atencao' | 'nao_aplica';

export interface ItemChecklist {
  id: string;
  categoria: string;
  item: string;
  status: StatusItem;
  observacao?: string;
}

export interface OrdemServico {
  id: string;
  numero: number;
  cliente: string;
  veiculo: string;
  placa: string;
  categoria: string;
  status: StatusOS;
  data: string; // ISO
  arquivada: boolean;
  itens: ItemChecklist[];
}

export const ROTULO_STATUS: Record<StatusOS, string> = {
  aguardando: 'Aguardando',
  em_execucao: 'Em execução',
  aguardando_peca: 'Aguardando peça',
  finalizada: 'Finalizada',
  entregue: 'Entregue',
};

export const CATEGORIAS = ['Revisão', 'Motor', 'Freios', 'Suspensão', 'Elétrica', 'Troca de óleo', 'Outro'];

export function progresso(os: OrdemServico): number {
  if (!os.itens.length) return 0;
  const feitos = os.itens.filter((i) => i.status !== 'pendente').length;
  return Math.round((feitos / os.itens.length) * 100);
}

const itensPadrao = (prefixo: string, feitos: number): ItemChecklist[] =>
  [
    ['Motor', 'Nível e vazamento de óleo'],
    ['Motor', 'Correias e mangueiras'],
    ['Freios', 'Pastilhas e discos'],
    ['Freios', 'Fluido de freio'],
    ['Suspensão', 'Amortecedores'],
    ['Suspensão', 'Pneus e calibragem'],
    ['Elétrica', 'Bateria e alternador'],
    ['Elétrica', 'Luzes e faróis'],
  ].map(([categoria, item], idx) => ({
    id: `${prefixo}-${idx}`,
    categoria,
    item,
    status: idx < feitos ? 'ok' : 'pendente',
  }));

// Dados de exemplo enquanto o Supabase não é conectado.
export const ORDENS_EXEMPLO: OrdemServico[] = [
  { id: 'os1', numero: 101, cliente: 'Maria Silva', veiculo: 'Onix 1.0 2022', placa: 'ABC1D23', categoria: 'Revisão', status: 'em_execucao', data: new Date().toISOString(), arquivada: false, itens: itensPadrao('os1', 5) },
  { id: 'os2', numero: 102, cliente: 'João Pereira', veiculo: 'HB20 2021', placa: 'XYZ9K87', categoria: 'Freios', status: 'aguardando_peca', data: new Date().toISOString(), arquivada: false, itens: itensPadrao('os2', 3) },
  { id: 'os3', numero: 103, cliente: 'Ana Costa', veiculo: 'Corolla 2023', placa: 'BRA2E19', categoria: 'Troca de óleo', status: 'aguardando', data: new Date().toISOString(), arquivada: false, itens: itensPadrao('os3', 0) },
  { id: 'os4', numero: 104, cliente: 'Carlos Lima', veiculo: 'Gol 2019', placa: 'QWE4R56', categoria: 'Motor', status: 'finalizada', data: new Date().toISOString(), arquivada: false, itens: itensPadrao('os4', 8) },
  { id: 'os5', numero: 98, cliente: 'Fernanda Rocha', veiculo: 'Kwid 2020', placa: 'MNO7P31', categoria: 'Elétrica', status: 'entregue', data: new Date(Date.now() - 864e5 * 6).toISOString(), arquivada: true, itens: itensPadrao('os5', 8) },
];
