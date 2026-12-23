'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  CLIENTES_EXEMPLO, ITENS_EXEMPLO, MODELOS_EXEMPLO, ORDENS_EXEMPLO, ROTULO_STATUS, SEGMENTOS,
  TIPOS_ITEM, categoriasDoSegmento, itensDoSegmento, progresso,
  type Cliente, type ItemAtendido, type ModeloChecklist, type OrdemServico,
  type StatusItem, type StatusOS, type TipoItem,
} from '@/lib/tipos';
import { supabase, supabaseConfigurado } from '@/lib/supabase';

const MENU = ['Ordens de Serviço', 'Clientes', 'Itens/Equipamentos', 'Modelos de checklist', 'Agenda', 'Financeiro', 'Usuários', 'Configurações'] as const;
type Secao = (typeof MENU)[number];

const COR_STATUS: Record<StatusOS, string> = {
  aguardando: 'bg-amber-100 text-amber-800',
  em_execucao: 'bg-blue-100 text-blue-800',
  aguardando_peca: 'bg-purple-100 text-purple-800',
  finalizada: 'bg-lime-100 text-lime-800',
  entregue: 'bg-slate-200 text-slate-700',
};

interface Perfil { empresaId: string; empresaNome: string; segmento: string; categorias: string[]; nome: string; papel: string }

function mensagemErro(e: unknown): string {
  const m = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
  if (/already registered|already exists/i.test(m)) return 'Este e-mail já tem conta. Use a aba Entrar.';
  if (/email not confirmed/i.test(m)) return 'Confirme seu e-mail pelo link que enviamos e depois entre.';
  if (/password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
  if (/23503|foreign key/i.test(m)) return 'Não dá para excluir: existe ordem de serviço ligada a este cadastro.';
  if (/criar_empresa_admin|modelos_checklist|segmento|categorias_os|function .* does not exist/i.test(m)) return 'Falta rodar o sql-amplo.sql no Supabase (SQL Editor).';
  return m;
}

function nomeItem(v: { marca?: string | null; modelo: string; ano?: number | null }): string {
  return [v.marca, v.modelo, v.ano].filter(Boolean).join(' ');
}

// Cadastro da empresa com segmento; se o sql-amplo ainda não rodou, tenta a
// assinatura antiga para não travar o primeiro acesso.
async function rpcCriarEmpresa(nomeEmpresa: string, nomeUsuario: string, segmento: string) {
  if (!supabase) return;
  const { error } = await supabase.rpc('criar_empresa_admin', {
    nome_empresa: nomeEmpresa, nome_usuario: nomeUsuario, segmento_empresa: segmento,
  });
  if (!error) return;
  const { error: erroAntigo } = await supabase.rpc('criar_empresa_admin', {
    nome_empresa: nomeEmpresa, nome_usuario: nomeUsuario,
  });
  if (erroAntigo) throw error;
}

function parseValor(texto: string): number | null {
  const limpo = texto.trim().replace(/\./g, '').replace(',', '.');
  if (!limpo) return null;
  const n = Number(limpo);
  return Number.isFinite(n) ? n : null;
}

const fmtValor = (v?: number | null) =>
  v == null ? '' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export default function App() {
  const demo = !supabaseConfigurado || !supabase;
  const [secao, setSecao] = useState<Secao>('Ordens de Serviço');
  const [sessao, setSessao] = useState<Session | null>(null);
  const [authPronto, setAuthPronto] = useState(demo);
  const [perfil, setPerfil] = useState<Perfil | null>(null);
  const [precisaEmpresa, setPrecisaEmpresa] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const [ordens, setOrdens] = useState<OrdemServico[]>(demo ? ORDENS_EXEMPLO : []);
  const [clientes, setClientes] = useState<Cliente[]>(demo ? CLIENTES_EXEMPLO : []);
  const [itensAtendidos, setItensAtendidos] = useState<ItemAtendido[]>(demo ? ITENS_EXEMPLO : []);
  const [modelos, setModelos] = useState<ModeloChecklist[]>(demo ? MODELOS_EXEMPLO : []);

  const [busca, setBusca] = useState('');
  const [periodo, setPeriodo] = useState('todos');
  const [categoria, setCategoria] = useState('todas');
  const [arquivados, setArquivados] = useState(false);
  const [statusFiltro, setStatusFiltro] = useState<StatusOS | 'todos'>('todos');
  const [abertaId, setAbertaId] = useState<string | null>(null);
  const aberta = ordens.find((o) => o.id === abertaId) ?? null;

  const [osModal, setOsModal] = useState(false);
  const [editandoOsId, setEditandoOsId] = useState<string | null>(null);
  const [formOs, setFormOs] = useState({
    clienteId: 'novo', novoCliente: '', novoClienteTelefone: '',
    itemId: 'novo', novoItemNome: '', novaIdentificacao: '', novoItemTipo: 'Veículo' as TipoItem,
    categoria: 'Geral', modeloId: '', status: 'aguardando' as StatusOS, descricao: '', valor: '',
  });
  const [clienteModal, setClienteModal] = useState<Cliente | 'novo' | null>(null);
  const [formCliente, setFormCliente] = useState({ nome: '', telefone: '', email: '', documento: '', observacoes: '' });
  const [itemModal, setItemModal] = useState<ItemAtendido | 'novo' | null>(null);
  const [formItem, setFormItem] = useState({ clienteId: '', tipo: 'Veículo' as TipoItem, marca: '', modelo: '', ano: '', identificacao: '', km: '' });
  const [novoItem, setNovoItem] = useState({ categoria: 'Geral', item: '' });
  const [empresaNomeEdit, setEmpresaNomeEdit] = useState('');
  const [segmentoEdit, setSegmentoEdit] = useState<string>('Outro');
  const [categoriasEdit, setCategoriasEdit] = useState<string[]>([]);
  const [novaCategoria, setNovaCategoria] = useState('');
  const [modeloModal, setModeloModal] = useState<ModeloChecklist | 'novo' | null>(null);
  const [formModelo, setFormModelo] = useState({ nome: '', itensTexto: '' });

  const segmento = demo ? 'Outro' : perfil?.segmento ?? 'Outro';
  const categorias = demo ? categoriasDoSegmento('Outro')
    : (perfil?.categorias?.length ? perfil.categorias : categoriasDoSegmento(perfil?.segmento));

  const carregarDados = useCallback(async (empresaId: string) => {
    if (!supabase) return;
    setCarregando(true);
    try {
      const [rc, rv, ro, ri, rm] = await Promise.all([
        supabase.from('clientes').select('*').eq('empresa_id', empresaId).order('nome'),
        supabase.from('veiculos').select('*').eq('empresa_id', empresaId).order('criado_em', { ascending: false }),
        supabase.from('ordens_servico')
          .select('*, clientes(nome), veiculos(marca, modelo, ano, placa, identificacao)')
          .eq('empresa_id', empresaId).order('criado_em', { ascending: false }),
        supabase.from('checklist_itens').select('*').eq('empresa_id', empresaId).order('ordem'),
        supabase.from('modelos_checklist').select('*').eq('empresa_id', empresaId).order('nome'),
      ]);
      for (const r of [rc, rv, ro, ri]) if (r.error) throw r.error;
      if (rm.error) {
        // sql-amplo ainda não rodado: modelos ficam vazios, resto funciona.
        setModelos([]);
        setAviso('Rode o sql-amplo.sql no Supabase para liberar modelos de checklist e segmento.');
      } else {
        setModelos((rm.data ?? []).map((m: any) => ({
          id: m.id, nome: m.nome,
          itens: Array.isArray(m.itens) ? m.itens : [],
        })));
      }
      setClientes((rc.data ?? []).map((c: any) => ({
        id: c.id, nome: c.nome, telefone: c.telefone ?? '', email: c.email ?? '',
        documento: c.documento ?? '', observacoes: c.observacoes ?? '',
      })));
      setItensAtendidos((rv.data ?? []).map((v: any) => ({
        id: v.id, clienteId: v.cliente_id, tipo: (v.tipo ?? 'Veículo') as TipoItem,
        marca: v.marca ?? '', modelo: v.modelo, ano: v.ano,
        identificacao: v.identificacao ?? v.placa ?? '', km: v.km,
      })));
      const itensPorOs = new Map<string, OrdemServico['itens']>();
      for (const i of ri.data ?? []) {
        const lista = itensPorOs.get(i.ordem_servico_id) ?? [];
        lista.push({ id: i.id, categoria: i.categoria, item: i.item, status: i.status, observacao: i.observacao ?? '' });
        itensPorOs.set(i.ordem_servico_id, lista);
      }
      setOrdens((ro.data ?? []).map((o: any) => ({
        id: o.id, numero: Number(o.numero), clienteId: o.cliente_id, itemId: o.veiculo_id ?? undefined,
        cliente: o.clientes?.nome ?? 'Cliente', item: o.veiculos ? nomeItem(o.veiculos) : '',
        identificacao: o.veiculos?.identificacao ?? o.veiculos?.placa ?? '', categoria: o.categoria, status: o.status,
        descricao: o.descricao ?? '', valor: o.valor == null ? null : Number(o.valor),
        data: o.criado_em, arquivada: o.arquivada, itens: itensPorOs.get(o.id) ?? [],
      })));
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setCarregando(false);
    }
  }, []);

  const carregarPerfil = useCallback(async (session: Session) => {
    if (!supabase) return;
    setCarregando(true);
    setErro('');
    try {
      let { data: usuario, error } = await supabase
        .from('usuarios').select('empresa_id, nome, papel').eq('id', session.user.id).maybeSingle();
      if (error) throw error;
      if (!usuario) {
        const meta = session.user.user_metadata ?? {};
        if (meta.empresa_nome) {
          await rpcCriarEmpresa(meta.empresa_nome, meta.nome ?? '', meta.empresa_segmento ?? 'Outro');
          ({ data: usuario, error } = await supabase
            .from('usuarios').select('empresa_id, nome, papel').eq('id', session.user.id).maybeSingle());
          if (error) throw error;
        }
      }
      if (!usuario) {
        setPrecisaEmpresa(true);
        setPerfil(null);
        return;
      }
      setPrecisaEmpresa(false);
      let { data: empresa } = await supabase
        .from('empresas').select('nome, segmento, categorias_os').eq('id', usuario.empresa_id).maybeSingle();
      if (!empresa) {
        // sql-amplo ainda não rodado: colunas novas não existem.
        ({ data: empresa } = await supabase
          .from('empresas').select('nome').eq('id', usuario.empresa_id).maybeSingle());
      }
      const seg = (empresa as any)?.segmento ?? 'Outro';
      const p: Perfil = {
        empresaId: usuario.empresa_id, empresaNome: empresa?.nome ?? 'Minha empresa',
        segmento: seg,
        categorias: (empresa as any)?.categorias_os?.length
          ? (empresa as any).categorias_os : categoriasDoSegmento(seg),
        nome: usuario.nome, papel: usuario.papel,
      };
      setPerfil(p);
      setEmpresaNomeEdit(p.empresaNome);
      setSegmentoEdit(p.segmento);
      setCategoriasEdit(p.categorias);
      await carregarDados(p.empresaId);
    } catch (e) {
      setErro(mensagemErro(e));
    } finally {
      setCarregando(false);
    }
  }, [carregarDados]);

  useEffect(() => {
    if (demo || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSessao(data.session);
      setAuthPronto(true);
      if (data.session) void carregarPerfil(data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_evento, session) => {
      setSessao(session);
      setAuthPronto(true);
      if (session) void carregarPerfil(session);
      else { setPerfil(null); setOrdens([]); setClientes([]); setItensAtendidos([]); setModelos([]); }
    });
    return () => sub.subscription.unsubscribe();
  }, [demo, carregarPerfil]);

  async function recarregar() {
    if (!demo && perfil) await carregarDados(perfil.empresaId);
  }

  async function sair() {
    if (supabase) await supabase.auth.signOut();
  }

  async function completarEmpresa(nomeEmpresa: string, nomeUsuario: string, segmentoEmpresa: string) {
    if (!supabase || !sessao) return;
    setSalvando(true); setErro('');
    try {
      await rpcCriarEmpresa(nomeEmpresa, nomeUsuario, segmentoEmpresa);
      await carregarPerfil(sessao);
    } catch (e) { setErro(mensagemErro(e)); } finally { setSalvando(false); }
  }

  async function salvarCliente() {
    if (!formCliente.nome.trim()) { setErro('Informe o nome do cliente.'); return; }
    setSalvando(true); setErro('');
    try {
      if (demo) {
        const dados = { ...formCliente, nome: formCliente.nome.trim() };
        if (clienteModal === 'novo') setClientes((l) => [...l, { id: `c-${Date.now()}`, ...dados }]);
        else if (clienteModal) {
          setClientes((l) => l.map((c) => (c.id === clienteModal.id ? { ...c, ...dados } : c)));
          setOrdens((l) => l.map((o) => (o.clienteId === clienteModal.id ? { ...o, cliente: dados.nome } : o)));
        }
      } else if (supabase && perfil) {
        const dados = {
          empresa_id: perfil.empresaId, nome: formCliente.nome.trim(),
          telefone: formCliente.telefone || null, email: formCliente.email || null,
          documento: formCliente.documento || null, observacoes: formCliente.observacoes || null,
        };
        const { error } = clienteModal === 'novo'
          ? await supabase.from('clientes').insert(dados)
          : await supabase.from('clientes').update(dados).eq('id', (clienteModal as Cliente).id);
        if (error) throw error;
        await recarregar();
      }
      setClienteModal(null);
    } catch (e) { setErro(mensagemErro(e)); } finally { setSalvando(false); }
  }

  async function excluirCliente(c: Cliente) {
    if (!window.confirm(`Excluir o cliente ${c.nome}?`)) return;
    setErro('');
    try {
      if (demo) {
        setClientes((l) => l.filter((x) => x.id !== c.id));
        setItensAtendidos((l) => l.filter((v) => v.clienteId !== c.id));
      } else if (supabase) {
        const { error } = await supabase.from('clientes').delete().eq('id', c.id);
        if (error) throw error;
        await recarregar();
      }
    } catch (e) { setErro(mensagemErro(e)); }
  }

  async function salvarItemAtendido() {
    if (!formItem.modelo.trim()) { setErro('Informe o nome/descrição do item.'); return; }
    if (!formItem.clienteId) { setErro('Escolha o cliente do item.'); return; }
    setSalvando(true); setErro('');
    try {
      const dados = {
        clienteId: formItem.clienteId, tipo: formItem.tipo, marca: formItem.marca,
        modelo: formItem.modelo.trim(),
        ano: formItem.ano ? Number(formItem.ano) : null,
        identificacao: formItem.identificacao.trim(),
        km: formItem.km ? Number(formItem.km) : null,
      };
      if (demo) {
        if (itemModal === 'novo') setItensAtendidos((l) => [...l, { id: `v-${Date.now()}`, ...dados }]);
        else if (itemModal) setItensAtendidos((l) => l.map((v) => (v.id === itemModal.id ? { ...v, ...dados } : v)));
      } else if (supabase && perfil) {
        const linha = {
          empresa_id: perfil.empresaId, cliente_id: dados.clienteId, tipo: dados.tipo,
          marca: dados.marca || null, modelo: dados.modelo, ano: dados.ano,
          identificacao: dados.identificacao || null,
          placa: dados.tipo === 'Veículo' ? (dados.identificacao.toUpperCase() || null) : null,
          km: dados.km,
        };
        const { error } = itemModal === 'novo'
          ? await supabase.from('veiculos').insert(linha)
          : await supabase.from('veiculos').update(linha).eq('id', (itemModal as ItemAtendido).id);
        if (error) throw error;
        await recarregar();
      }
      setItemModal(null);
    } catch (e) { setErro(mensagemErro(e)); } finally { setSalvando(false); }
  }

  async function excluirItemAtendido(v: ItemAtendido) {
    if (!window.confirm(`Excluir o item ${nomeItem(v)}?`)) return;
    setErro('');
    try {
      if (demo) setItensAtendidos((l) => l.filter((x) => x.id !== v.id));
      else if (supabase) {
        const { error } = await supabase.from('veiculos').delete().eq('id', v.id);
        if (error) throw error;
        await recarregar();
      }
    } catch (e) { setErro(mensagemErro(e)); }
  }

  // ---- Modelos de checklist ----
  function abrirModelo(m: ModeloChecklist | 'novo') {
    setModeloModal(m);
    setFormModelo(m === 'novo'
      ? { nome: '', itensTexto: '' }
      : { nome: m.nome, itensTexto: m.itens.map((i) => `${i.categoria} | ${i.item}`).join('\n') });
  }

  async function salvarModelo() {
    if (!formModelo.nome.trim()) { setErro('Informe o nome do modelo.'); return; }
    const itens = formModelo.itensTexto.split('\n').map((linha) => linha.trim()).filter(Boolean)
      .map((linha) => {
        const [categoria, ...resto] = linha.split('|').map((t) => t.trim());
        return resto.length ? { categoria: categoria || 'Geral', item: resto.join(' | ') }
          : { categoria: 'Geral', item: categoria };
      });
    if (!itens.length) { setErro('Adicione pelo menos um item ao modelo (um por linha).'); return; }
    setSalvando(true); setErro('');
    try {
      if (demo) {
        if (modeloModal === 'novo') setModelos((l) => [...l, { id: `m-${Date.now()}`, nome: formModelo.nome.trim(), itens }]);
        else if (modeloModal) setModelos((l) => l.map((m) => (m.id === modeloModal.id ? { ...m, nome: formModelo.nome.trim(), itens } : m)));
      } else if (supabase && perfil) {
        const linha = { empresa_id: perfil.empresaId, nome: formModelo.nome.trim(), itens };
        const { error } = modeloModal === 'novo'
          ? await supabase.from('modelos_checklist').insert(linha)
          : await supabase.from('modelos_checklist').update(linha).eq('id', (modeloModal as ModeloChecklist).id);
        if (error) throw error;
        await recarregar();
      }
      setModeloModal(null);
      setAviso('Modelo de checklist salvo.');
    } catch (e) { setErro(mensagemErro(e)); } finally { setSalvando(false); }
  }

  async function excluirModelo(m: ModeloChecklist) {
    if (!window.confirm(`Excluir o modelo "${m.nome}"? As OS já criadas não mudam.`)) return;
    setErro('');
    try {
      if (demo) setModelos((l) => l.filter((x) => x.id !== m.id));
      else if (supabase) {
        const { error } = await supabase.from('modelos_checklist').delete().eq('id', m.id);
        if (error) throw error;
        await recarregar();
      }
    } catch (e) { setErro(mensagemErro(e)); }
  }

  function abrirNovaOs() {
    setEditandoOsId(null);
    setFormOs({
      clienteId: clientes[0]?.id ?? 'novo', novoCliente: '', novoClienteTelefone: '',
      itemId: 'novo', novoItemNome: '', novaIdentificacao: '', novoItemTipo: 'Veículo',
      categoria: categorias[0] ?? 'Geral', modeloId: '', status: 'aguardando', descricao: '', valor: '',
    });
    setOsModal(true);
  }

  function abrirEditarOs(os: OrdemServico) {
    setEditandoOsId(os.id);
    setFormOs({
      clienteId: os.clienteId ?? 'novo', novoCliente: '', novoClienteTelefone: '',
      itemId: os.itemId ?? 'nenhum', novoItemNome: '', novaIdentificacao: '', novoItemTipo: 'Veículo',
      categoria: os.categoria, modeloId: '', status: os.status, descricao: os.descricao ?? '',
      valor: os.valor == null ? '' : String(os.valor).replace('.', ','),
    });
    setOsModal(true);
  }

  async function salvarOs() {
    setSalvando(true); setErro('');
    try {
      if (demo) {
        let cliente = clientes.find((c) => c.id === formOs.clienteId);
        if (!cliente) {
          if (!formOs.novoCliente.trim()) throw new Error('Informe o nome do cliente.');
          cliente = { id: `c-${Date.now()}`, nome: formOs.novoCliente.trim(), telefone: formOs.novoClienteTelefone };
          setClientes((l) => [...l, cliente!]);
        }
        let itemAtendido = itensAtendidos.find((v) => v.id === formOs.itemId);
        if (!itemAtendido && formOs.itemId === 'novo') {
          if (!formOs.novoItemNome.trim()) throw new Error('Informe o item/equipamento ou escolha "Sem item".');
          itemAtendido = {
            id: `v-${Date.now()}`, clienteId: cliente.id, tipo: formOs.novoItemTipo,
            modelo: formOs.novoItemNome.trim(), identificacao: formOs.novaIdentificacao.trim(),
          };
          setItensAtendidos((l) => [...l, itemAtendido!]);
        }
        const base = {
          clienteId: cliente.id, itemId: itemAtendido?.id, cliente: cliente.nome,
          item: itemAtendido ? nomeItem(itemAtendido) : '',
          identificacao: itemAtendido?.identificacao ?? '',
          categoria: formOs.categoria, status: formOs.status,
          descricao: formOs.descricao, valor: parseValor(formOs.valor),
        };
        if (editandoOsId) {
          setOrdens((l) => l.map((o) => (o.id === editandoOsId ? { ...o, ...base } : o)));
        } else {
          const numero = Math.max(100, ...ordens.map((o) => o.numero)) + 1;
          const modelo = modelos.find((m) => m.id === formOs.modeloId);
          const pares = modelo ? modelo.itens.map((i) => [i.categoria, i.item] as [string, string])
            : itensDoSegmento(segmento);
          setOrdens((l) => [{
            id: `os-${Date.now()}`, numero, ...base, data: new Date().toISOString(), arquivada: false,
            itens: pares.map(([categoria, item], idx) => ({ id: `novo-${Date.now()}-${idx}`, categoria, item, status: 'pendente' as StatusItem })),
          }, ...l]);
        }
      } else if (supabase && perfil) {
        let clienteId = formOs.clienteId;
        if (clienteId === 'novo') {
          if (!formOs.novoCliente.trim()) throw new Error('Informe o nome do cliente.');
          const { data, error } = await supabase.from('clientes')
            .insert({ empresa_id: perfil.empresaId, nome: formOs.novoCliente.trim(), telefone: formOs.novoClienteTelefone || null })
            .select('id').single();
          if (error) throw error;
          clienteId = data.id;
        }
        let veiculoId: string | null = formOs.itemId === 'nenhum' ? null : formOs.itemId;
        if (veiculoId === 'novo') {
          if (!formOs.novoItemNome.trim()) throw new Error('Informe o item/equipamento ou escolha "Sem item".');
          const { data, error } = await supabase.from('veiculos')
            .insert({
              empresa_id: perfil.empresaId, cliente_id: clienteId, tipo: formOs.novoItemTipo,
              modelo: formOs.novoItemNome.trim(),
              identificacao: formOs.novaIdentificacao.trim() || null,
              placa: formOs.novoItemTipo === 'Veículo' ? (formOs.novaIdentificacao.trim().toUpperCase() || null) : null,
            })
            .select('id').single();
          if (error) throw error;
          veiculoId = data.id;
        }
        const linha = {
          empresa_id: perfil.empresaId, cliente_id: clienteId, veiculo_id: veiculoId,
          categoria: formOs.categoria, status: formOs.status,
          descricao: formOs.descricao || null, valor: parseValor(formOs.valor),
          atualizado_em: new Date().toISOString(),
        };
        if (editandoOsId) {
          const { error } = await supabase.from('ordens_servico').update(linha).eq('id', editandoOsId);
          if (error) throw error;
        } else {
          const { data: os, error } = await supabase.from('ordens_servico').insert(linha).select('id').single();
          if (error) throw error;
          const modelo = modelos.find((m) => m.id === formOs.modeloId);
          const pares = modelo ? modelo.itens.map((i) => [i.categoria, i.item] as [string, string])
            : itensDoSegmento(segmento);
          const { error: erroItens } = await supabase.from('checklist_itens').insert(
            pares.map(([categoria, item], ordem) => ({
              empresa_id: perfil.empresaId, ordem_servico_id: os.id, categoria, item, ordem,
            })),
          );
          if (erroItens) throw erroItens;
        }
        await recarregar();
      }
      setOsModal(false);
      setArquivados(false);
      setStatusFiltro('todos');
    } catch (e) { setErro(mensagemErro(e)); } finally { setSalvando(false); }
  }

  async function arquivarOs(os: OrdemServico, arquivada: boolean) {
    setErro('');
    const anterior = ordens;
    setOrdens((l) => l.map((o) => (o.id === os.id ? { ...o, arquivada } : o)));
    if (!demo && supabase) {
      const { error } = await supabase.from('ordens_servico')
        .update({ arquivada, atualizado_em: new Date().toISOString() }).eq('id', os.id);
      if (error) { setOrdens(anterior); setErro(mensagemErro(error)); }
    }
  }

  async function mudarStatusOs(os: OrdemServico, status: StatusOS) {
    const anterior = ordens;
    setOrdens((l) => l.map((o) => (o.id === os.id ? { ...o, status } : o)));
    if (!demo && supabase) {
      const { error } = await supabase.from('ordens_servico')
        .update({ status, atualizado_em: new Date().toISOString() }).eq('id', os.id);
      if (error) { setOrdens(anterior); setErro(mensagemErro(error)); }
    }
  }

  async function atualizarItem(osId: string, itemId: string, status: StatusItem) {
    const anterior = ordens;
    setOrdens((l) => l.map((os) => (os.id !== osId ? os
      : { ...os, itens: os.itens.map((i) => (i.id === itemId ? { ...i, status } : i)) })));
    if (!demo && supabase) {
      const { error } = await supabase.from('checklist_itens').update({ status }).eq('id', itemId);
      if (error) { setOrdens(anterior); setErro(mensagemErro(error)); }
    }
  }

  async function adicionarItem(os: OrdemServico) {
    if (!novoItem.item.trim()) return;
    setErro('');
    try {
      if (demo) {
        const item = { id: `item-${Date.now()}`, categoria: novoItem.categoria || 'Geral', item: novoItem.item.trim(), status: 'pendente' as StatusItem };
        setOrdens((l) => l.map((o) => (o.id === os.id ? { ...o, itens: [...o.itens, item] } : o)));
      } else if (supabase && perfil) {
        const { error } = await supabase.from('checklist_itens').insert({
          empresa_id: perfil.empresaId, ordem_servico_id: os.id,
          categoria: novoItem.categoria || 'Geral', item: novoItem.item.trim(), ordem: os.itens.length,
        });
        if (error) throw error;
        await recarregar();
      }
      setNovoItem({ categoria: 'Geral', item: '' });
    } catch (e) { setErro(mensagemErro(e)); }
  }

  async function removerItem(osId: string, itemId: string) {
    const anterior = ordens;
    setOrdens((l) => l.map((os) => (os.id !== osId ? os : { ...os, itens: os.itens.filter((i) => i.id !== itemId) })));
    if (!demo && supabase) {
      const { error } = await supabase.from('checklist_itens').delete().eq('id', itemId);
      if (error) { setOrdens(anterior); setErro(mensagemErro(error)); }
    }
  }

  async function salvarEmpresa() {
    if (!empresaNomeEdit.trim()) return;
    setSalvando(true); setErro('');
    try {
      const cats = categoriasEdit.map((c) => c.trim()).filter(Boolean);
      if (!demo && supabase && perfil) {
        const { error } = await supabase.from('empresas')
          .update({ nome: empresaNomeEdit.trim(), segmento: segmentoEdit, categorias_os: cats })
          .eq('id', perfil.empresaId);
        if (error) throw error;
        setPerfil({ ...perfil, empresaNome: empresaNomeEdit.trim(), segmento: segmentoEdit, categorias: cats });
      }
      setAviso('Dados da empresa salvos.');
    } catch (e) { setErro(mensagemErro(e)); } finally { setSalvando(false); }
  }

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
      if (termo && !`${os.cliente} ${os.item} ${os.identificacao} ${os.categoria} ${os.numero}`.toLowerCase().includes(termo)) return false;
      return true;
    });
  }, [ordens, busca, periodo, categoria, arquivados, statusFiltro]);

  const contagem = (s: StatusOS) => ordens.filter((o) => !o.arquivada && o.status === s).length;
  const itensDoCliente = itensAtendidos.filter((v) => v.clienteId === formOs.clienteId);
  const nomeCliente = (id: string) => clientes.find((c) => c.id === id)?.nome ?? 'Cliente';

  if (!demo && !authPronto) {
    return <div className="min-h-screen grid place-items-center bg-slate-50 text-slate-600 font-semibold">Carregando…</div>;
  }
  if (!demo && !sessao) {
    return <TelaEntrada erro={erro} setErro={setErro} aviso={aviso} setAviso={setAviso} />;
  }
  if (!demo && precisaEmpresa) {
    return <TelaCompletarEmpresa salvando={salvando} erro={erro} aoSalvar={completarEmpresa} aoSair={sair} />;
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      <aside className="bg-white border-b md:border-b-0 md:border-r border-slate-200 md:w-64 md:min-h-screen p-4 shrink-0">
        <div className="flex items-center gap-3 px-2 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-fresta.png" alt="Fresta" className="w-12 h-12 object-contain" />
          <div>
            <p className="font-extrabold text-xl text-blue-700 leading-none">fresta</p>
            <p className="text-xs text-slate-500 mt-1">{demo ? 'Checklist para qualquer operação' : perfil?.empresaNome}</p>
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
        {demo ? (
          <p className="hidden md:block mt-6 text-xs bg-lime-50 border border-lime-200 text-lime-900 rounded-lg p-3">
            Modo demonstração: sem as variáveis do Supabase, os dados são de exemplo e não salvam.
          </p>
        ) : (
          <div className="hidden md:block mt-6 text-sm bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="font-bold">{perfil?.nome}</p>
            <p className="text-xs text-slate-500 capitalize">{perfil?.papel} · {sessao?.user.email}</p>
            <button onClick={sair} className="btn-ghost w-full mt-3">Sair</button>
          </div>
        )}
      </aside>

      <main className="flex-1 p-4 md:p-8 pb-28 max-w-6xl mx-auto w-full">
        {erro && <div className="mb-4 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm font-semibold">{erro}</div>}
        {aviso && <div className="mb-4 bg-lime-50 border border-lime-200 text-lime-900 rounded-xl px-4 py-3 text-sm font-semibold">{aviso}</div>}
        {carregando && <p className="mb-4 text-sm font-semibold text-slate-500">Carregando dados…</p>}

        {secao === 'Ordens de Serviço' && (
          <>
            <header>
              <h1 className="text-3xl font-extrabold">Ordens de Serviço</h1>
              <p className="text-slate-500 mt-1">Acompanhe o checklist de cada serviço — oficina, laudo, manutenção e mais.</p>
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
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por cliente, item, identificação ou nº da OS" className="input" />
              <select value={periodo} onChange={(e) => setPeriodo(e.target.value)} className="input">
                <option value="todos">Todo o período</option>
                <option value="hoje">Hoje</option>
                <option value="7dias">Últimos 7 dias</option>
                <option value="30dias">Últimos 30 dias</option>
              </select>
              <select value={categoria} onChange={(e) => setCategoria(e.target.value)} className="input">
                <option value="todas">Todas as categorias</option>
                {categorias.map((c) => <option key={c}>{c}</option>)}
              </select>
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700 px-1">
                <input type="checkbox" checked={arquivados} onChange={(e) => setArquivados(e.target.checked)} className="w-4 h-4 accent-blue-700" />
                Arquivados
              </label>
            </section>
            <section className="mt-4 space-y-3">
              {filtradas.length === 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">
                  Nenhuma ordem de serviço encontrada. Toque em <b>+ Novo</b> para criar a primeira.
                </div>
              )}
              {filtradas.map((os) => {
                const pct = progresso(os);
                return (
                  <article key={os.id} className="bg-white rounded-2xl border border-slate-200 p-4 md:p-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-400">OS #{os.numero} · {os.categoria}</p>
                        <h2 className="text-lg font-extrabold mt-1">{os.cliente}</h2>
                        {os.item && <p className="text-sm text-slate-600">{os.item}{os.identificacao ? ` · ${os.identificacao}` : ''}</p>}
                        {os.descricao && <p className="text-sm text-slate-500 mt-1">{os.descricao}</p>}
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
                      <p className="text-sm text-slate-500">
                        {new Date(os.data).toLocaleDateString('pt-BR')}{os.valor != null ? ` · ${fmtValor(os.valor)}` : ''}
                      </p>
                      <div className="flex gap-2">
                        <button onClick={() => arquivarOs(os, !os.arquivada)} className="btn-ghost">{os.arquivada ? 'Desarquivar' : 'Arquivar'}</button>
                        <button onClick={() => abrirEditarOs(os)} className="btn-ghost">Editar</button>
                        <button onClick={() => setAbertaId(os.id)} className="btn">Abrir checklist</button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        )}

        {secao === 'Clientes' && (
          <section>
            <h1 className="text-3xl font-extrabold">Clientes</h1>
            <p className="text-slate-500 mt-1">{clientes.length} cliente(s) cadastrado(s).</p>
            <div className="mt-4 space-y-3">
              {clientes.length === 0 && <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">Nenhum cliente ainda. Toque em <b>+ Novo</b>.</div>}
              {clientes.map((c) => (
                <article key={c.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-extrabold">{c.nome}</h2>
                    <p className="text-sm text-slate-600">{[c.telefone, c.email, c.documento].filter(Boolean).join(' · ') || 'Sem contato'}</p>
                    <p className="text-xs text-slate-400">{itensAtendidos.filter((v) => v.clienteId === c.id).length} item(ns) · {ordens.filter((o) => o.clienteId === c.id).length} OS</p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-ghost" onClick={() => { setFormCliente({ nome: c.nome, telefone: c.telefone ?? '', email: c.email ?? '', documento: c.documento ?? '', observacoes: c.observacoes ?? '' }); setClienteModal(c); }}>Editar</button>
                    <button className="btn-ghost" onClick={() => excluirCliente(c)}>Excluir</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {secao === 'Itens/Equipamentos' && (
          <section>
            <h1 className="text-3xl font-extrabold">Itens/Equipamentos</h1>
            <p className="text-slate-500 mt-1">{itensAtendidos.length} item(ns) cadastrado(s) — veículo, equipamento, imóvel ou outro.</p>
            <div className="mt-4 space-y-3">
              {itensAtendidos.length === 0 && <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">Nenhum item ainda. Toque em <b>+ Novo</b>.</div>}
              {itensAtendidos.map((v) => (
                <article key={v.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-blue-700 uppercase">{v.tipo}</p>
                    <h2 className="font-extrabold">{nomeItem(v)}{v.identificacao ? ` · ${v.identificacao}` : ''}</h2>
                    <p className="text-sm text-slate-600">{nomeCliente(v.clienteId)}{v.km ? ` · ${v.km.toLocaleString('pt-BR')} km` : ''}</p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-ghost" onClick={() => { setFormItem({ clienteId: v.clienteId, tipo: v.tipo, marca: v.marca ?? '', modelo: v.modelo, ano: v.ano ? String(v.ano) : '', identificacao: v.identificacao ?? '', km: v.km ? String(v.km) : '' }); setItemModal(v); }}>Editar</button>
                    <button className="btn-ghost" onClick={() => excluirItemAtendido(v)}>Excluir</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {secao === 'Modelos de checklist' && (
          <section>
            <h1 className="text-3xl font-extrabold">Modelos de checklist</h1>
            <p className="text-slate-500 mt-1">
              Monte os checklists do seu jeito e aplique numa OS ao criar. Sem modelo,
              a OS nasce com os itens sugeridos para o seu segmento ({segmento}).
            </p>
            <div className="mt-4 space-y-3">
              {modelos.length === 0 && <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500">Nenhum modelo ainda. Toque em <b>+ Novo</b> para criar o primeiro.</div>}
              {modelos.map((m) => (
                <article key={m.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-extrabold">{m.nome}</h2>
                    <p className="text-sm text-slate-600">{m.itens.length} item(ns): {m.itens.slice(0, 3).map((i) => i.item).join(', ')}{m.itens.length > 3 ? '…' : ''}</p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-ghost" onClick={() => abrirModelo(m)}>Editar</button>
                    <button className="btn-ghost" onClick={() => excluirModelo(m)}>Excluir</button>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {secao === 'Agenda' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-8">
            <h1 className="text-2xl font-extrabold text-blue-800">Agenda</h1>
            <p className="text-slate-600 mt-2">
              {contagem('aguardando')} OS aguardando e {contagem('em_execucao')} em execução agora.
              O agendamento com data/hora entra na próxima etapa.
            </p>
          </section>
        )}

        {secao === 'Financeiro' && (
          <section>
            <h1 className="text-3xl font-extrabold">Financeiro</h1>
            <div className="grid grid-cols-2 gap-3 mt-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <p className="text-sm font-semibold text-slate-500">Finalizadas/entregues</p>
                <p className="text-2xl font-extrabold text-blue-700 mt-1">
                  {fmtValor(ordens.filter((o) => ['finalizada', 'entregue'].includes(o.status)).reduce((s, o) => s + (o.valor ?? 0), 0))}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <p className="text-sm font-semibold text-slate-500">Em aberto</p>
                <p className="text-2xl font-extrabold text-blue-700 mt-1">
                  {fmtValor(ordens.filter((o) => !['finalizada', 'entregue'].includes(o.status) && !o.arquivada).reduce((s, o) => s + (o.valor ?? 0), 0))}
                </p>
              </div>
            </div>
            <p className="text-slate-500 mt-4 text-sm">Valores vêm do campo Valor de cada OS.</p>
          </section>
        )}

        {secao === 'Usuários' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-8">
            <h1 className="text-2xl font-extrabold text-blue-800">Usuários</h1>
            {demo ? <p className="text-slate-600 mt-2">Modo demonstração, sem login.</p> : (
              <p className="text-slate-600 mt-2"><b>{perfil?.nome}</b> · {sessao?.user.email} · papel: <span className="capitalize">{perfil?.papel}</span></p>
            )}
            <p className="text-slate-500 mt-2 text-sm">Convite de atendente/técnico entra na próxima etapa.</p>
          </section>
        )}

        {secao === 'Configurações' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-8 max-w-xl">
            <h1 className="text-2xl font-extrabold text-blue-800">Configurações</h1>
            <label className="lbl">Nome da empresa</label>
            <input className="input" value={demo ? 'Empresa Demonstração' : empresaNomeEdit}
              onChange={(e) => setEmpresaNomeEdit(e.target.value)} disabled={demo} />
            <label className="lbl">Ramo/segmento</label>
            <select className="input" value={demo ? 'Outro' : segmentoEdit} disabled={demo}
              onChange={(e) => {
                setSegmentoEdit(e.target.value);
                setCategoriasEdit(categoriasDoSegmento(e.target.value));
              }}>
              {SEGMENTOS.map((seg) => <option key={seg}>{seg}</option>)}
            </select>
            <p className="text-xs text-slate-500 mt-1">Trocar o segmento sugere as categorias dele — você pode ajustar abaixo antes de salvar.</p>
            <label className="lbl">Categorias de OS da sua empresa</label>
            <div className="flex flex-wrap gap-2">
              {(demo ? categorias : categoriasEdit).map((c) => (
                <span key={c} className="inline-flex items-center gap-1 bg-blue-50 border border-blue-200 text-blue-800 rounded-full px-3 py-1 text-sm font-semibold">
                  {c}
                  {!demo && (
                    <button title="Remover categoria"
                      onClick={() => setCategoriasEdit(categoriasEdit.filter((x) => x !== c))}
                      className="text-blue-400 hover:text-red-600 font-bold">×</button>
                  )}
                </span>
              ))}
            </div>
            {!demo && (
              <div className="flex gap-2 mt-3">
                <input className="input" value={novaCategoria} onChange={(e) => setNovaCategoria(e.target.value)}
                  placeholder="Nova categoria (ex.: Laudo predial)" />
                <button className="btn-ghost shrink-0" onClick={() => {
                  const c = novaCategoria.trim();
                  if (c && !categoriasEdit.includes(c)) setCategoriasEdit([...categoriasEdit, c]);
                  setNovaCategoria('');
                }}>Adicionar</button>
              </div>
            )}
            {!demo && <button className="btn mt-5" onClick={salvarEmpresa} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar'}</button>}
            {!demo && <button className="btn-ghost mt-5 ml-3" onClick={sair}>Sair da conta</button>}
          </section>
        )}
      </main>

      <button onClick={() => {
        if (secao === 'Clientes') { setFormCliente({ nome: '', telefone: '', email: '', documento: '', observacoes: '' }); setClienteModal('novo'); }
        else if (secao === 'Itens/Equipamentos') { setFormItem({ clienteId: clientes[0]?.id ?? '', tipo: 'Veículo', marca: '', modelo: '', ano: '', identificacao: '', km: '' }); setItemModal('novo'); }
        else if (secao === 'Modelos de checklist') { abrirModelo('novo'); }
        else { setSecao('Ordens de Serviço'); abrirNovaOs(); }
      }} className="fixed bottom-6 right-6 z-40 bg-blue-700 hover:bg-blue-800 text-white font-extrabold px-6 py-4 rounded-full shadow-xl">
        + Novo
      </button>

      {osModal && (
        <Modal titulo={editandoOsId ? 'Editar ordem de serviço' : 'Nova ordem de serviço'} fechar={() => setOsModal(false)}>
          <label className="lbl">Cliente</label>
          <select className="input" value={formOs.clienteId}
            onChange={(e) => setFormOs({ ...formOs, clienteId: e.target.value, itemId: 'novo' })}>
            <option value="novo">＋ Novo cliente</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          {formOs.clienteId === 'novo' && (
            <div className="grid md:grid-cols-2 gap-3">
              <div><label className="lbl">Nome do cliente</label>
                <input className="input" value={formOs.novoCliente} onChange={(e) => setFormOs({ ...formOs, novoCliente: e.target.value })} placeholder="Nome completo" /></div>
              <div><label className="lbl">Telefone/WhatsApp</label>
                <input className="input" value={formOs.novoClienteTelefone} onChange={(e) => setFormOs({ ...formOs, novoClienteTelefone: e.target.value })} placeholder="(11) 99999-9999" /></div>
            </div>
          )}
          <label className="lbl">Item/equipamento</label>
          <select className="input" value={formOs.itemId} onChange={(e) => setFormOs({ ...formOs, itemId: e.target.value })}>
            <option value="novo">＋ Novo item/equipamento</option>
            <option value="nenhum">Sem item (serviço avulso)</option>
            {itensDoCliente.map((v) => <option key={v.id} value={v.id}>{v.tipo}: {nomeItem(v)}{v.identificacao ? ` · ${v.identificacao}` : ''}</option>)}
          </select>
          {formOs.itemId === 'novo' && (
            <div className="grid grid-cols-2 gap-3">
              <div><label className="lbl">Tipo</label>
                <select className="input" value={formOs.novoItemTipo} onChange={(e) => setFormOs({ ...formOs, novoItemTipo: e.target.value as TipoItem })}>
                  {TIPOS_ITEM.map((t) => <option key={t}>{t}</option>)}
                </select></div>
              <div><label className="lbl">Identificação</label>
                <input className="input" value={formOs.novaIdentificacao} onChange={(e) => setFormOs({ ...formOs, novaIdentificacao: e.target.value })} placeholder="Placa, série, código…" /></div>
              <div className="col-span-2"><label className="lbl">Nome/descrição do item</label>
                <input className="input" value={formOs.novoItemNome} onChange={(e) => setFormOs({ ...formOs, novoItemNome: e.target.value })} placeholder="Ex.: Onix 1.0 2022, ar-condicionado, apto 72…" /></div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div><label className="lbl">Categoria</label>
              <select className="input" value={formOs.categoria} onChange={(e) => setFormOs({ ...formOs, categoria: e.target.value })}>
                {(categorias.includes(formOs.categoria) ? categorias : [formOs.categoria, ...categorias])
                  .map((c) => <option key={c}>{c}</option>)}
              </select></div>
            <div><label className="lbl">Status</label>
              <select className="input" value={formOs.status} onChange={(e) => setFormOs({ ...formOs, status: e.target.value as StatusOS })}>
                {(Object.keys(ROTULO_STATUS) as StatusOS[]).map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}
              </select></div>
          </div>
          {!editandoOsId && (
            <>
              <label className="lbl">Modelo de checklist</label>
              <select className="input" value={formOs.modeloId} onChange={(e) => setFormOs({ ...formOs, modeloId: e.target.value })}>
                <option value="">Itens sugeridos do meu segmento ({segmento})</option>
                {modelos.map((m) => <option key={m.id} value={m.id}>{m.nome} ({m.itens.length} itens)</option>)}
              </select>
            </>
          )}
          <label className="lbl">Descrição do serviço</label>
          <textarea className="input" rows={2} value={formOs.descricao} onChange={(e) => setFormOs({ ...formOs, descricao: e.target.value })} placeholder="Ex.: revisão completa, laudo da fachada, manutenção preventiva…" />
          <label className="lbl">Valor (R$)</label>
          <input className="input" inputMode="decimal" value={formOs.valor} onChange={(e) => setFormOs({ ...formOs, valor: e.target.value })} placeholder="Ex.: 350,00" />
          <div className="flex gap-3 mt-6">
            <button className="btn-ghost flex-1" onClick={() => setOsModal(false)}>Cancelar</button>
            <button className="btn flex-1" onClick={salvarOs} disabled={salvando}>{salvando ? 'Salvando…' : editandoOsId ? 'Salvar alterações' : 'Criar OS'}</button>
          </div>
        </Modal>
      )}

      {clienteModal && (
        <Modal titulo={clienteModal === 'novo' ? 'Novo cliente' : 'Editar cliente'} fechar={() => setClienteModal(null)}>
          <label className="lbl">Nome</label>
          <input className="input" value={formCliente.nome} onChange={(e) => setFormCliente({ ...formCliente, nome: e.target.value })} />
          <div className="grid md:grid-cols-2 gap-3">
            <div><label className="lbl">Telefone/WhatsApp</label>
              <input className="input" value={formCliente.telefone} onChange={(e) => setFormCliente({ ...formCliente, telefone: e.target.value })} /></div>
            <div><label className="lbl">E-mail</label>
              <input className="input" value={formCliente.email} onChange={(e) => setFormCliente({ ...formCliente, email: e.target.value })} /></div>
          </div>
          <label className="lbl">CPF/CNPJ</label>
          <input className="input" value={formCliente.documento} onChange={(e) => setFormCliente({ ...formCliente, documento: e.target.value })} />
          <label className="lbl">Observações</label>
          <textarea className="input" rows={2} value={formCliente.observacoes} onChange={(e) => setFormCliente({ ...formCliente, observacoes: e.target.value })} />
          <div className="flex gap-3 mt-6">
            <button className="btn-ghost flex-1" onClick={() => setClienteModal(null)}>Cancelar</button>
            <button className="btn flex-1" onClick={salvarCliente} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar cliente'}</button>
          </div>
        </Modal>
      )}

      {itemModal && (
        <Modal titulo={itemModal === 'novo' ? 'Novo item/equipamento' : 'Editar item/equipamento'} fechar={() => setItemModal(null)}>
          <label className="lbl">Cliente</label>
          <select className="input" value={formItem.clienteId} onChange={(e) => setFormItem({ ...formItem, clienteId: e.target.value })}>
            <option value="">Escolha o cliente</option>
            {clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="lbl">Tipo</label>
              <select className="input" value={formItem.tipo} onChange={(e) => setFormItem({ ...formItem, tipo: e.target.value as TipoItem })}>
                {TIPOS_ITEM.map((t) => <option key={t}>{t}</option>)}
              </select></div>
            <div><label className="lbl">Identificação</label>
              <input className="input" value={formItem.identificacao} onChange={(e) => setFormItem({ ...formItem, identificacao: e.target.value })} placeholder="Placa, série, código…" /></div>
            <div><label className="lbl">Marca/fabricante</label>
              <input className="input" value={formItem.marca} onChange={(e) => setFormItem({ ...formItem, marca: e.target.value })} placeholder="Ex.: Chevrolet, Daikin" /></div>
            <div><label className="lbl">Nome/modelo</label>
              <input className="input" value={formItem.modelo} onChange={(e) => setFormItem({ ...formItem, modelo: e.target.value })} placeholder="Ex.: Onix 1.0, split 18.000 BTUs" /></div>
            <div><label className="lbl">Ano</label>
              <input className="input" inputMode="numeric" value={formItem.ano} onChange={(e) => setFormItem({ ...formItem, ano: e.target.value })} placeholder="2022" /></div>
            <div><label className="lbl">Quilometragem (veículo)</label>
              <input className="input" inputMode="numeric" value={formItem.km} onChange={(e) => setFormItem({ ...formItem, km: e.target.value })} placeholder="Ex.: 45000" /></div>
          </div>
          <div className="flex gap-3 mt-6">
            <button className="btn-ghost flex-1" onClick={() => setItemModal(null)}>Cancelar</button>
            <button className="btn flex-1" onClick={salvarItemAtendido} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar item'}</button>
          </div>
        </Modal>
      )}

      {modeloModal && (
        <Modal titulo={modeloModal === 'novo' ? 'Novo modelo de checklist' : 'Editar modelo de checklist'} fechar={() => setModeloModal(null)} largo>
          <label className="lbl">Nome do modelo</label>
          <input className="input" value={formModelo.nome} onChange={(e) => setFormModelo({ ...formModelo, nome: e.target.value })}
            placeholder="Ex.: Revisão veicular, vistoria de imóvel, manutenção de ar" />
          <label className="lbl">Itens (um por linha; categoria opcional antes do |)</label>
          <textarea className="input" rows={10} value={formModelo.itensTexto}
            onChange={(e) => setFormModelo({ ...formModelo, itensTexto: e.target.value })}
            placeholder={'Estrutura | Fissuras e trincas\nInstalações | Elétrica\nLimpeza final'} />
          <p className="text-xs text-slate-500 mt-1">Ao criar uma OS, escolha este modelo e o checklist já nasce com estes itens.</p>
          <div className="flex gap-3 mt-6">
            <button className="btn-ghost flex-1" onClick={() => setModeloModal(null)}>Cancelar</button>
            <button className="btn flex-1" onClick={salvarModelo} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar modelo'}</button>
          </div>
        </Modal>
      )}

      {aberta && (
        <Modal titulo="" fechar={() => setAbertaId(null)} largo>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-slate-400">OS #{aberta.numero} · {aberta.categoria}</p>
              <h2 className="text-xl font-extrabold mt-1">{aberta.cliente}</h2>
              <p className="text-sm text-slate-600">{aberta.item ? `${aberta.item}${aberta.identificacao ? ` · ${aberta.identificacao}` : ''} · ` : ''}{progresso(aberta)}% concluído</p>
            </div>
            <button onClick={() => setAbertaId(null)} className="btn-ghost px-3 py-1">Fechar</button>
          </div>
          <label className="lbl">Status da OS</label>
          <select className="input" value={aberta.status} onChange={(e) => mudarStatusOs(aberta, e.target.value as StatusOS)}>
            {(Object.keys(ROTULO_STATUS) as StatusOS[]).map((s) => <option key={s} value={s}>{ROTULO_STATUS[s]}</option>)}
          </select>
          <div className="mt-5 space-y-2">
            {aberta.itens.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 rounded-xl px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-blue-700 uppercase">{item.categoria}</p>
                  <p className="font-semibold">{item.item}</p>
                </div>
                <div className="flex items-center gap-1">
                  {(['ok', 'atencao', 'nao_aplica'] as StatusItem[]).map((s) => (
                    <button key={s} onClick={() => atualizarItem(aberta.id, item.id, item.status === s ? 'pendente' : s)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border ${item.status === s ? (s === 'ok' ? 'bg-lime-500 text-white border-lime-500' : s === 'atencao' ? 'bg-amber-500 text-white border-amber-500' : 'bg-slate-500 text-white border-slate-500') : 'border-slate-300 text-slate-600'}`}>
                      {s === 'ok' ? 'OK' : s === 'atencao' ? 'Atenção' : 'N/A'}
                    </button>
                  ))}
                  <button title="Remover item" onClick={() => removerItem(aberta.id, item.id)}
                    className="px-2 py-1.5 text-slate-400 hover:text-red-600 font-bold">×</button>
                </div>
              </div>
            ))}
            {aberta.itens.length === 0 && <p className="text-slate-500 text-sm">Checklist vazio. Adicione itens abaixo.</p>}
          </div>
          <div className="grid md:grid-cols-[160px_1fr_auto] gap-2 mt-4">
            <input className="input" value={novoItem.categoria} onChange={(e) => setNovoItem({ ...novoItem, categoria: e.target.value })} placeholder="Categoria" />
            <input className="input" value={novoItem.item} onChange={(e) => setNovoItem({ ...novoItem, item: e.target.value })} placeholder="Novo item do checklist" />
            <button className="btn" onClick={() => adicionarItem(aberta)}>Adicionar</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Modal({ titulo, fechar, largo, children }: {
  titulo: string; fechar: () => void; largo?: boolean; children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex items-end md:items-center justify-center p-3" onClick={fechar}>
      <div className={`bg-white rounded-2xl w-full ${largo ? 'max-w-2xl' : 'max-w-lg'} max-h-[92vh] overflow-y-auto p-6`}
        onClick={(e) => e.stopPropagation()}>
        {titulo && <h2 className="text-xl font-extrabold">{titulo}</h2>}
        {children}
      </div>
    </div>
  );
}

function TelaEntrada({ erro, setErro, aviso, setAviso }: {
  erro: string; setErro: (s: string) => void; aviso: string; setAviso: (s: string) => void;
}) {
  const [aba, setAba] = useState<'entrar' | 'criar'>('entrar');
  const [form, setForm] = useState({ nome: '', empresa: '', segmento: 'Outro', email: '', senha: '' });
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) return;
    setEnviando(true); setErro(''); setAviso('');
    try {
      if (aba === 'criar') {
        if (!form.nome.trim() || !form.empresa.trim()) throw new Error('Informe seu nome e o nome da empresa.');
        const { data, error } = await supabase.auth.signUp({
          email: form.email.trim(), password: form.senha,
          options: { data: { nome: form.nome.trim(), empresa_nome: form.empresa.trim(), empresa_segmento: form.segmento } },
        });
        if (error) throw error;
        if (data.session) {
          await rpcCriarEmpresa(form.empresa.trim(), form.nome.trim(), form.segmento);
        } else {
          setAba('entrar');
          setAviso('Conta criada! Confirme seu e-mail pelo link que enviamos e depois entre — sua empresa é criada no primeiro acesso.');
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: form.email.trim(), password: form.senha,
        });
        if (error) throw error;
      }
    } catch (err) {
      setErro(mensagemErro(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 grid place-items-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm w-full max-w-md p-8">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-fresta.png" alt="Fresta" className="w-24 h-24 object-contain mx-auto" />
          <h1 className="text-3xl font-extrabold text-blue-700">fresta</h1>
          <p className="text-slate-500 text-sm mt-1">Checklist e ordens de serviço para qualquer operação</p>
        </div>
        <div className="grid grid-cols-2 gap-1 bg-slate-100 rounded-xl p-1 mt-6">
          {(['entrar', 'criar'] as const).map((a) => (
            <button key={a} onClick={() => { setAba(a); setErro(''); }}
              className={`py-2 rounded-lg text-sm font-bold ${aba === a ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>
              {a === 'entrar' ? 'Entrar' : 'Criar conta'}
            </button>
          ))}
        </div>
        {erro && <div className="mt-4 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm font-semibold">{erro}</div>}
        {aviso && <div className="mt-4 bg-lime-50 border border-lime-200 text-lime-900 rounded-xl px-4 py-3 text-sm font-semibold">{aviso}</div>}
        <form onSubmit={enviar}>
          {aba === 'criar' && (
            <>
              <label className="lbl">Seu nome</label>
              <input className="input" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} placeholder="Nome completo" required />
              <label className="lbl">Nome da empresa</label>
              <input className="input" value={form.empresa} onChange={(e) => setForm({ ...form, empresa: e.target.value })} placeholder="Ex.: Oficina do Igor, Laudos Prime…" required />
              <label className="lbl">Ramo/segmento</label>
              <select className="input" value={form.segmento} onChange={(e) => setForm({ ...form, segmento: e.target.value })}>
                {SEGMENTOS.map((seg) => <option key={seg}>{seg}</option>)}
              </select>
              <p className="text-xs text-slate-500 mt-1">Só sugere categorias e itens iniciais — tudo é editável depois.</p>
            </>
          )}
          <label className="lbl">E-mail</label>
          <input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="voce@email.com" required />
          <label className="lbl">Senha</label>
          <input className="input" type="password" value={form.senha} onChange={(e) => setForm({ ...form, senha: e.target.value })} placeholder="Mínimo 6 caracteres" required />
          <button className="btn w-full mt-6 py-3" disabled={enviando}>
            {enviando ? 'Aguarde…' : aba === 'criar' ? 'Criar conta e empresa' : 'Entrar'}
          </button>
        </form>
      </div>
    </div>
  );
}

function TelaCompletarEmpresa({ salvando, erro, aoSalvar, aoSair }: {
  salvando: boolean; erro: string;
  aoSalvar: (empresa: string, nome: string, segmento: string) => void; aoSair: () => void;
}) {
  const [form, setForm] = useState({ nome: '', empresa: '', segmento: 'Outro' });
  return (
    <div className="min-h-screen bg-slate-50 grid place-items-center p-4">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm w-full max-w-md p-8">
        <div className="text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-fresta.png" alt="Fresta" className="w-20 h-20 object-contain mx-auto" />
          <h1 className="text-2xl font-extrabold text-blue-700">Quase lá!</h1>
          <p className="text-slate-500 text-sm mt-1">Falta criar sua empresa para começar.</p>
        </div>
        {erro && <div className="mt-4 bg-red-50 border border-red-200 text-red-800 rounded-xl px-4 py-3 text-sm font-semibold">{erro}</div>}
        <label className="lbl">Seu nome</label>
        <input className="input" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} />
        <label className="lbl">Nome da empresa</label>
        <input className="input" value={form.empresa} onChange={(e) => setForm({ ...form, empresa: e.target.value })} />
        <label className="lbl">Ramo/segmento</label>
        <select className="input" value={form.segmento} onChange={(e) => setForm({ ...form, segmento: e.target.value })}>
          {SEGMENTOS.map((seg) => <option key={seg}>{seg}</option>)}
        </select>
        <button className="btn w-full mt-6 py-3" disabled={salvando || !form.empresa.trim()}
          onClick={() => aoSalvar(form.empresa.trim(), form.nome.trim(), form.segmento)}>
          {salvando ? 'Criando…' : 'Criar minha empresa'}
        </button>
        <button className="btn-ghost w-full mt-3" onClick={aoSair}>Sair</button>
      </div>
    </div>
  );
}
