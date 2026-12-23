'use client';

import { useMemo, useState } from 'react';
import { CATEGORIAS, ORDENS_EXEMPLO, ROTULO_STATUS, progresso, type OrdemServico, type StatusItem, type StatusOS } from '@/lib/tipos';
import { supabaseConfigurado } from '@/lib/supabase';

const MENU = ['Ordens de Serviço', 'Clientes', 'Veículos', 'Agenda', 'Financeiro', 'Usuários', 'Configurações'] as const;

const COR_STATUS: Record<StatusOS, string> = {
  aguardando: 'bg-amber-100 text-amber-800',
  em_execucao: 'bg-blue-100 text-blue-800',
  aguardando_peca: 'bg-purple-100 text-purple-800',
  finalizada: 'bg-lime-100 text-lime-800',
  entregue: 'bg-slate-200 text-slate-700',
};

export default function App() {
  const [secao, setSecao] = useState<(typeof MENU)[number]>('Ordens de Serviço');
  const [ordens, setOrdens] = useState<OrdemServico[]>(ORDENS_EXEMPLO);
  const [busca, setBusca] = useState('');
  const [periodo, setPeriodo] = useState('todos');
  const [categoria, setCategoria] = useState('todas');
  const [arquivados, setArquivados] = useState(false);
  const [statusFiltro, setStatusFiltro] = useState<StatusOS | 'todos'>('todos');
  const [aberta, setAberta] = useState<OrdemServico | null>(null);
  const [novaAberta, setNovaAberta] = useState(false);
  const [form, setForm] = useState({ cliente: '', veiculo: '', placa: '', categoria: 'Revisão' });

  const filtradas = useMemo(() => {
    const agora = Date.now();
    return ordens.filter((os) => {
      if (os.arquivada !== arquivados) return false;
      if (statusFiltro !== 'todos' && os.status !== statusFiltro) return false;
      if (categoria !== 'todas' && os.categoria !== categoria) return false;
      if (periodo === 'hoje' && new Date(os.data).toDateString() !== new Date().toDateString()) return false;
      if (periodo === '7dias' && agora - new Date(os.data).getTime() > 7 * 864e5) return false;
      if (periodo === '30dias' && agora - new Date(os.data).getTime() > 30 * 864e5) return false;
      const termo = busca.trim().toLowerCase();
      if (termo && !`${os.cliente} ${os.veiculo} ${os.placa} ${os.numero}`.toLowerCase().includes(termo)) return false;
      return true;
    });
  }, [ordens, busca, periodo, categoria, arquivados, statusFiltro]);

  const contagem = (s: StatusOS) => ordens.filter((o) => !o.arquivada && o.status === s).length;

  function atualizarItem(osId: string, itemId: string, status: StatusItem) {
    setOrdens((lista) => lista.map((os) => os.id !== osId ? os : { ...os, itens: os.itens.map((i) => i.id === itemId ? { ...i, status } : i) }));
    setAberta((os) => os && os.id === osId ? { ...os, itens: os.itens.map((i) => i.id === itemId ? { ...i, status } : i) } : os);
  }

  function criarOS() {
    if (!form.cliente.trim() || !form.veiculo.trim()) return;
    const numero = Math.max(100, ...ordens.map((o) => o.numero)) + 1;
    const nova: OrdemServico = {
      id: `os-${Date.now()}`, numero, cliente: form.cliente, veiculo: form.veiculo,
      placa: form.placa.toUpperCase(), categoria: form.categoria, status: 'aguardando',
      data: new Date().toISOString(), arquivada: false,
      itens: ORDENS_EXEMPLO[0].itens.map((i, idx) => ({ ...i, id: `novo-${Date.now()}-${idx}`, status: 'pendente' as StatusItem })),
    };
    setOrdens((l) => [nova, ...l]);
    setForm({ cliente: '', veiculo: '', placa: '', categoria: 'Revisão' });
    setNovaAberta(false);
    setArquivados(false);
    setStatusFiltro('todos');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <aside className="bg-white border-b md:border-b-0 md:border-r border-slate-200 md:w-64 md:min-h-screen p-4 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-fresta.png" alt="Fresta" className="w-12 h-12 object-contain" />
          <div>
            <p className="font-extrabold text-xl text-blue-700 leading-none">fresta</p>
            <p className="text-xs text-slate-500 mt-1">Checklist para oficinas</p>
          </div>
        </div>
        <nav className="mt-4 flex md:flex-col gap-1 overflow-x-auto pb-1">
          {MENU.map((item) => (
            <button key={item} onClick={() => setSecao(item)}
              className={`whitespace-nowrap text-left px-3 py-2 rounded-lg text-sm font-semibold ${secao === item ? 'bg-blue-700 text-white' : 'text-slate-700 hover:bg-blue-50'}`}>
              {item}
            </button>
          ))}
        </nav>
        {!supabaseConfigurado && (
          <p className="hidden md:block mt-6 text-xs bg-lime-50 border border-lime-200 text-lime-900 rounded-lg p-3">
            Modo demonstração: conecte o Supabase pelas variáveis de ambiente para salvar de verdade.
          </p>
        )}
      </aside>

      <main className="flex-1 p-4 md:p-8 pb-28 max-w-6xl mx-auto w-full">
        {secao !== 'Ordens de Serviço' ? (
          <section className="bg-white rounded-2xl border border-slate-200 p-8">
            <h1 className="text-2xl font-extrabold text-blue-800">{secao}</h1>
            <p className="text-slate-600 mt-2">Estrutura inicial pronta. Esta área entra na próxima etapa, já ligada às tabelas do banco.</p>
          </section>
        ) : (
          <>
            <header className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-3xl font-extrabold text-slate-900">Ordens de Serviço</h1>
                <p className="text-slate-500 mt-1">Acompanhe o checklist de cada veículo.</p>
              </div>
            </header>

            <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-6">
              {(Object.keys(ROTULO_STATUS) as StatusOS[]).map((s) => (
                <button key={s} onClick={() => setStatusFiltro(statusFiltro === s ? 'todos' : s)}
                  className={`text-left bg-white rounded-2xl border p-4 ${statusFiltro === s ? 'border-blue-600 ring-2 ring-blue-100' : 'border-slate-200'}`}>
                  <p className="text-3xl font-extrabold text-blue-700">{contagem(s)}</p>
                  <p className="text-sm font-semibold text-slate-600 mt-1">{ROTULO_STATUS[s]}</p>
                </button>
              ))}
            </section>

            <section className="bg-white rounded-2xl border border-slate-200 p-4 mt-4 grid gap-3 md:grid-cols-[1fr_170px_170px_auto]">
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por cliente, veículo, placa ou nº da OS" className="input" />
              <select value={periodo} onChange={(e) => setPeriodo(e.target.value)} className="input">
                <option value="todos">Todo o período</option>
                <option value="hoje">Hoje</option>
                <option value="7dias">Últimos 7 dias</option>
                <option value="30dias">Últimos 30 dias</option>
              </select>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="input">
                <option value="todas">Todas as categorias</option>
                {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 px-1">
                <input type="checkbox" checked={arquivados} onChange={(e) => setArquivados(e.target.checked)} className="w-4 h-4 accent-blue-700" />
                Arquivados
              </label>
            </section>

            <section className="mt-4 space-y-3">
              {filtradas.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">Nenhuma ordem de serviço encontrada.</div>
              )}
              {filtradas.map((os) => {
                const pct = progresso(os);
                return (
                  <article key={os.id} className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-400">OS #{os.numero} · {os.categoria}</p>
                        <h2 className="text-lg font-extrabold mt-1">{os.cliente}</h2>
                        <p className="text-sm text-slate-600">{os.veiculo} · {os.placa}</p>
                      </div>
                      <span className={`px-3 py-1 rounded-full text-xs font-bold ${COR_STATUS[os.status]}`}>{ROTULO_STATUS[os.status]}</span>
                    </div>
                    <div className="mt-4 flex items-center gap-3">
                      <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-lime-500 rounded-full transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <span className="text-sm font-bold text-slate-600 w-12 text-right">{pct}%</span>
                    </div>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-slate-500">{new Date(os.data).toLocaleDateString('pt-BR')}</p>
                      <button onClick={() => setAberta(os)} className="btn">Abrir checklist</button>
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        )}
      </main>

      <button onClick={() => setNovaAberta(true)}
        className="fixed bottom-6 right-6 z-40 bg-blue-700 hover:bg-blue-800 text-white font-extrabold px-6 py-4 rounded-full shadow-xl">
        + Novo
      </button>

      {novaAberta && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end md:items-center justify-center p-3" onClick={() => setNovaAberta(false)}>
          <div className="bg-white rounded-2xl w-full max-w-lg p-6" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-extrabold">Nova ordem de serviço</h2>
            <label className="lbl">Cliente</label>
            <input className="input" value={form.cliente} onChange={(e) => setForm({ ...form, cliente: e.target.value })} placeholder="Nome do cliente" />
            <label className="lbl">Veículo</label>
            <input className="input" value={form.veiculo} onChange={(e) => setForm({ ...form, veiculo: e.target.value })} placeholder="Ex.: Onix 1.0 2022" />
            <div className="grid grid-cols-2 gap-3">
              <div><label className="lbl">Placa</label>
              <input className="input" value={form.placa} onChange={(e) => setForm({ ...form, placa: e.target.value })} placeholder="ABC1D23" /></div>
              <div><label className="lbl">Categoria</label>
              <select className="input" value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })}>
                {CATEGORIAS.map((c) => <option key={c}>{c}</option>)}
              </select></div>
            </div>
            <div className="flex gap-3 mt-6">
              <button className="btn-ghost flex-1" onClick={() => setNovaAberta(false)}>Cancelar</button>
              <button className="btn flex-1" onClick={criarOS}>Criar OS</button>
            </div>
          </div>
        </div>
      )}

      {aberta && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end md:items-center justify-center p-3" onClick={() => setAberta(null)}>
          <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-slate-400">OS #{aberta.numero} · {aberta.categoria}</p>
                <h2 className="text-xl font-extrabold mt-1">{aberta.cliente}</h2>
                <p className="text-sm text-slate-600">{aberta.veiculo} · {aberta.placa} · {progresso(aberta)}% concluído</p>
              </div>
              <button onClick={() => setAberta(null)} className="btn-ghost px-3 py-1">Fechar</button>
            </div>
            <div className="mt-5 space-y-2">
              {aberta.itens.map((item) => (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-xs font-bold text-blue-700 uppercase">{item.categoria}</p>
                    <p className="font-semibold">{item.item}</p>
                  </div>
                  <div className="flex gap-1">
                    {(['ok', 'atencao', 'nao_aplica'] as StatusItem[]).map((s) => (
                      <button key={s} onClick={() => atualizarItem(aberta.id, item.id, item.status === s ? 'pendente' : s)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold border ${item.status === s ? (s === 'ok' ? 'bg-lime-500 text-white border-lime-500' : s === 'atencao' ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-500 text-white border-slate-500') : 'border-slate-300 text-slate-600'}`}>
                        {s === 'ok' ? 'OK' : s === 'atencao' ? 'Atenção' : 'N/A'}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
