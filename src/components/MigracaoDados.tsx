import { useEffect, useState } from "react";
import { Download, Upload, ArrowRight, CheckCircle, XCircle, Loader2, Key, Database, ShieldCheck, Eye, ChevronDown, ChevronUp } from "lucide-react";
import { db } from "../firebase";
import { doc, getDoc, setDoc } from "firebase/firestore";

interface Credenciais {
  clientId: string;
  secretId: string;
}

interface LogMigracao {
  tipo: string;
  status: 'sucesso' | 'erro' | 'processando';
  mensagem: string;
  timestamp: Date;
}

interface Props {
  user?: any; // usuário logado
}

export default function MigracaoDados({ user }: Props) {
  const [credenciaisSbx, setCredenciaisSbx] = useState<Credenciais>({ clientId: '', secretId: '' });
  const [credenciaisPrd, setCredenciaisPrd] = useState<Credenciais>({ clientId: '', secretId: '' });
  const [logs, setLogs] = useState<LogMigracao[]>([]);
  const [processando, setProcessando] = useState(false);
  const [enviarComoJson, setEnviarComoJson] = useState<boolean>(false);
  const [logsExpanded, setLogsExpanded] = useState(false);

  // Tokens criptografados (armazenados apenas em memória)
  const [sbxTokenEnc, setSbxTokenEnc] = useState<string | null>(null);
  const [prdTokenEnc, setPrdTokenEnc] = useState<string | null>(null);
  const [sbxClientName, setSbxClientName] = useState<string | null>(null);
  const [prdClientName, setPrdClientName] = useState<string | null>(null);
  const [sbxSubscriptionId, setSbxSubscriptionId] = useState<string | null>(null);
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);

  // Gera chave simétrica em memória para criptografia AES-GCM
  useEffect(() => {
    const gerarChave = async () => {
      const key = await window.crypto.subtle.generateKey(
        { name: 'AES-GCM', length: 256 },
        true,
        ['encrypt', 'decrypt']
      );
      setCryptoKey(key);
    };
    gerarChave();
  }, []);

  const abToB64 = (buf: ArrayBuffer) => {
    const bytes = new Uint8Array(buf);
    let binary = '';
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    return btoa(binary);
  };

  const b64ToAb = (b64: string) => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes.buffer;
  };

  const encryptToken = async (token: string): Promise<string> => {
    if (!cryptoKey) throw new Error('Chave de criptografia não inicializada');
    const iv = window.crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(token);
    const cipher = await window.crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      encoded
    );
    return `${abToB64(iv.buffer)}.${abToB64(cipher)}`;
  };

  const decryptToken = async (enc: string): Promise<string> => {
    if (!cryptoKey) throw new Error('Chave de criptografia não inicializada');
    const [ivB64, dataB64] = enc.split('.');
    const iv = new Uint8Array(b64ToAb(ivB64));
    const data = b64ToAb(dataB64);
    const plain = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      cryptoKey,
      data
    );
    return new TextDecoder().decode(plain);
  };

  // Estado para fluxo Tax Compliance
  const [modalEmpresasOpen, setModalEmpresasOpen] = useState(false);
  const [contasConsultadas, setContasConsultadas] = useState<any[]>([]);
  const [gruposExtraidos, setGruposExtraidos] = useState<any[]>([]);
  const [referenciaisConsultados, setReferenciaisConsultados] = useState<any[]>([]);
  const [aglutinacaoConsultada, setAglutinacaoConsultada] = useState<any[]>([]);
  const [deParaConsultado, setDeParaConsultado] = useState<any[]>([]);
  const [centroCustoConsultado, setCentroCustoConsultado] = useState<any[]>([]);
  const [etapaAtual, setEtapaAtual] = useState<'inicial' | 'empresas' | 'contas' | 'grupos' | 'plano'>('inicial');

  // Sistema de credenciais salvas
  const [nomeCredencialSbx, setNomeCredencialSbx] = useState('');
  const [nomeCredencialPrd, setNomeCredencialPrd] = useState('');
  const [credenciaisSalvasSbx, setCredenciaisSalvasSbx] = useState<{[key: string]: Credenciais}>({});
  const [credenciaisSalvasPrd, setCredenciaisSalvasPrd] = useState<{[key: string]: Credenciais}>({});

  // Modal de visualização de JSON
  const [modalJsonOpen, setModalJsonOpen] = useState(false);
  const [jsonParaVisualizar, setJsonParaVisualizar] = useState<string>('');

  // Carregar credenciais salvas do Firestore (por usuário)
  useEffect(() => {
    const carregarCredenciais = async () => {
      if (!user?.email) return;
      
      try {
        const credRef = doc(db, "users", user.email, "credenciais", "migracao");
        const snap = await getDoc(credRef);
        if (snap.exists()) {
          const data = snap.data();
          setCredenciaisSalvasSbx(data.sbx || {});
          setCredenciaisSalvasPrd(data.prd || {});
          console.log("✅ Credenciais carregadas do Firestore para usuário:", user.email);
        }
      } catch (e) {
        console.error("Erro ao carregar credenciais do Firestore:", e);
      }
    };
    
    carregarCredenciais();
  }, [user?.email]);

  const salvarCredenciais = async (ambiente: 'SBX' | 'PRD') => {
    if (!user?.email) {
      alert('Você precisa estar logado para salvar credenciais');
      return;
    }
    
    if (ambiente === 'SBX') {
      if (!nomeCredencialSbx.trim()) {
        alert('Digite um nome para identificar essas credenciais');
        return;
      }
      if (!credenciaisSbx.clientId || !credenciaisSbx.secretId) {
        alert('Preencha Client ID e Secret ID antes de salvar');
        return;
      }
      const novas = { ...credenciaisSalvasSbx, [nomeCredencialSbx]: credenciaisSbx };
      setCredenciaisSalvasSbx(novas);
      
      // Salvar no Firestore
      try {
        const credRef = doc(db, "users", user.email, "credenciais", "migracao");
        await setDoc(credRef, { sbx: novas, prd: credenciaisSalvasPrd }, { merge: true });
        alert(`Credenciais "${nomeCredencialSbx}" salvas com sucesso!`);
        setNomeCredencialSbx('');
        console.log("✅ Credenciais SBX salvas no Firestore");
      } catch (e) {
        console.error("Erro ao salvar credenciais SBX:", e);
        alert("Erro ao salvar credenciais no Firestore");
      }
    } else {
      if (!nomeCredencialPrd.trim()) {
        alert('Digite um nome para identificar essas credenciais');
        return;
      }
      if (!credenciaisPrd.clientId || !credenciaisPrd.secretId) {
        alert('Preencha Client ID e Secret ID antes de salvar');
        return;
      }
      const novas = { ...credenciaisSalvasPrd, [nomeCredencialPrd]: credenciaisPrd };
      setCredenciaisSalvasPrd(novas);
      
      // Salvar no Firestore
      try {
        const credRef = doc(db, "users", user.email, "credenciais", "migracao");
        await setDoc(credRef, { sbx: credenciaisSalvasSbx, prd: novas }, { merge: true });
        alert(`Credenciais "${nomeCredencialPrd}" salvas com sucesso!`);
        setNomeCredencialPrd('');
        console.log("✅ Credenciais PRD salvas no Firestore");
      } catch (e) {
        console.error("Erro ao salvar credenciais PRD:", e);
        alert("Erro ao salvar credenciais no Firestore");
      }
    }
  };

  const carregarCredenciais = (ambiente: 'SBX' | 'PRD', nome: string) => {
    if (ambiente === 'SBX') {
      const cred = credenciaisSalvasSbx[nome];
      if (cred) setCredenciaisSbx(cred);
    } else {
      const cred = credenciaisSalvasPrd[nome];
      if (cred) setCredenciaisPrd(cred);
    }
  };

  const deletarCredenciais = (ambiente: 'SBX' | 'PRD', nome: string) => {
    if (!confirm(`Deseja realmente deletar as credenciais "${nome}"?`)) return;
    
    if (ambiente === 'SBX') {
      const { [nome]: _, ...resto } = credenciaisSalvasSbx;
      setCredenciaisSalvasSbx(resto);
      localStorage.setItem('credenciais_sbx', JSON.stringify(resto));
    } else {
      const { [nome]: _, ...resto } = credenciaisSalvasPrd;
      setCredenciaisSalvasPrd(resto);
      localStorage.setItem('credenciais_prd', JSON.stringify(resto));
    }
  };

  const tiposDados = [
    // Removidos: 'Plano de Contas' e 'Plano Referencial' (já possuem fluxo dedicado acima)
    // Mantidos apenas os que possuem API de consulta no SBX
    { id: 'aglutinacao', label: 'Aglutinação', endpoint: '/aglutinacao' },
    { id: 'de-para-aglutinacao', label: 'De/Para Aglutinação', endpoint: '/de-para-aglutinacao' },
    { id: 'centro-custo', label: 'Centro de Custo', endpoint: '/centro-custo' },
  ];

  const adicionarLog = (tipo: string, status: 'sucesso' | 'erro' | 'processando', mensagem: string) => {
    setLogs(prev => {
      // Evita duplicar logs de "processando" para o mesmo tipo
      if (status === 'processando' && prev.some(l => l.tipo === tipo && l.status === 'processando')) {
        return prev; // já existe um indicador de processamento para este tipo
      }
      return [...prev, { tipo, status, mensagem, timestamp: new Date() }];
    });
  };

  const obterToken = async (
    clientId: string,
    secretId: string,
    ambiente: 'SBX' | 'PRD',
    usarJson: boolean
  ): Promise<{ token: string; clientName: string | null } | null> => {
    try {
      const url = ambiente === 'SBX'
        ? 'https://api-gateway.sandbox.avalarabrasil.com.br/oauth/token'
        : 'https://api-gateway.avalarabrasil.com.br/oauth/token';

      const headers: HeadersInit = { 'Accept': 'application/json' };
      let body: BodyInit;

      if (usarJson) {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: secretId,
          disableTokenRefresh: true,
        });
      } else {
        headers['Content-Type'] = 'application/x-www-form-urlencoded';
        body = new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: clientId,
          client_secret: secretId,
          disableTokenRefresh: 'true',
        });
      }

      const response = await fetch(url, { method: 'POST', headers, body });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorJson = JSON.parse(errorText);
          if (errorJson.error_description) errorMessage += ` - ${errorJson.error_description}`;
          else if (errorJson.message) errorMessage += ` - ${errorJson.message}`;
          else if (errorJson.error) errorMessage += ` - ${errorJson.error}`;
        } catch {
          if (errorText) errorMessage += ` - ${errorText.substring(0, 200)}`;
        }
        throw new Error(errorMessage);
      }

      const data = await response.json();
      console.log('Resposta completa da API:', data);
      
      // Extrair nome do cliente do campo login, removendo números e caracteres especiais
      let clientName = null;
      if (data.login) {
        // Remove caracteres especiais e números, mantém apenas letras e espaços
        clientName = data.login
          .replace(/_\$?\d+_\d+_\d+_\d+_\d+_\d+/g, '') // Remove padrões como _$2022_43_07_01_04_09
          .replace(/_/g, ' ') // Substitui underscores por espaços
          .trim();
      }
      
      return { 
        token: data.access_token as string,
        clientName: clientName || data.client_name || data.clientName || data.name || null
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(`Erro ao obter token ${ambiente}:`, errorMsg);
      adicionarLog('Token', 'erro', `Falha ao obter token ${ambiente}: ${errorMsg}`);
      return null;
    }
  };

  const exportarDados = async (endpoint: string, token: string, ambiente: 'SBX' | 'PRD'): Promise<any | null> => {
    try {
      const baseUrl = ambiente === 'SBX' 
        ? 'https://api-gateway.sandbox.avalarabrasil.com.br' 
        : 'https://api-gateway.avalarabrasil.com.br';

      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorJson = JSON.parse(errorText);
          if (errorJson.message) errorMessage += ` - ${errorJson.message}`;
          else if (errorJson.error) errorMessage += ` - ${errorJson.error}`;
          else if (errorJson.errors) errorMessage += ` - ${JSON.stringify(errorJson.errors)}`;
        } catch {
          if (errorText) errorMessage += ` - ${errorText.substring(0, 300)}`;
        }
        throw new Error(errorMessage);
      }

      const dados = await response.json();
      return dados;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('Erro ao exportar dados:', errorMsg);
      throw new Error(errorMsg);
    }
  };

  // Pré-visualização em tela dos dados (SBX)
  const [previewTitulo, setPreviewTitulo] = useState<string>('');
  const [previewJson, setPreviewJson] = useState<string>('');

  // Empresas (SBX) e seleção para migração
  const [empresasSbx, setEmpresasSbx] = useState<Array<{ empresaId: number; codigoCIA: string; descricao: string; idPortalCompany?: string }>>([]);
  const [empresasLoading, setEmpresasLoading] = useState(false);
  const [empresasError, setEmpresasError] = useState<string | null>(null);
  const [selectedEmpresaIds, setSelectedEmpresaIds] = useState<number[]>([]);

  const carregarSelecaoLocal = () => {
    try {
      const raw = localStorage.getItem('selecaoEmpresasTC');
      if (raw) setSelectedEmpresaIds(JSON.parse(raw));
    } catch {}
  };
  const salvarSelecaoLocal = (ids: number[]) => {
    setSelectedEmpresaIds(ids);
    try { localStorage.setItem('selecaoEmpresasTC', JSON.stringify(ids)); } catch {}
  };

  useEffect(() => {
    carregarSelecaoLocal();
  }, []);

  const buscarEmpresasSBX = async () => {
    if (!sbxTokenEnc) { alert('Valide o token do SANDBOX para listar empresas.'); return; }
    setEmpresasLoading(true);
    setEmpresasError(null);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const res = await fetch('https://api-taxcompliance.sandbox.avalarabrasil.com.br/v2/empresa', {
        headers: { Authorization: `Bearer ${tokenSbx}` }
      });
      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`HTTP ${res.status} ${res.statusText} - ${txt}`);
      }
      const data = await res.json();
      const empresas = (Array.isArray(data) ? data : []).map((e: any) => ({
        empresaId: e.empresaId,
        codigoCIA: e.codigoCIA,
        descricao: e.descricao,
        idPortalCompany: e.idPortalCompany,
      }));
      setEmpresasSbx(empresas);
      // Seleção padrão: todas
      salvarSelecaoLocal(empresas.map(e => e.empresaId));
      adicionarLog('Empresas', 'sucesso', `Listadas ${empresas.length} empresas no SBX.`);
    } catch (e: any) {
      const msg = e.message || String(e);
      setEmpresasError(msg);
      adicionarLog('Empresas', 'erro', `Falha ao listar empresas: ${msg}`);
    } finally {
      setEmpresasLoading(false);
    }
  };
  // === NOVO FLUXO TAX COMPLIANCE ===
  
  const consultarEmpresas = async () => {
    await buscarEmpresasSBX();
    setModalEmpresasOpen(true);
    setEtapaAtual('empresas');
  };

  const confirmarSelecaoEmpresas = () => {
    if (!selectedEmpresaIds.length) {
      alert('Selecione ao menos uma empresa.');
      return;
    }
    setModalEmpresasOpen(false);
    setEtapaAtual('empresas');
    adicionarLog('Seleção', 'sucesso', `${selectedEmpresaIds.length} empresa(s) selecionada(s).`);
  };

  const consultarContasContabeis = async () => {
    // Guard para evitar reentrância/loop caso o botão seja clicado repetidamente
    if (processando) {
      console.warn('Consulta de contas já em andamento; ignorando chamada duplicada.');
      return;
    }
    if (!sbxTokenEnc) {
      alert('Valide o token do SANDBOX primeiro.');
      return;
    }
    if (!selectedEmpresaIds.length) {
      alert('Consulte e selecione as empresas primeiro.');
      return;
    }
    
    // O subscriptionId é o mesmo que o clientId do SANDBOX
    const subscriptionId = credenciaisSbx.clientId;
    if (!subscriptionId) {
      alert('Client ID do SANDBOX não encontrado.');
      return;
    }
    
    console.log('📌 SubscriptionId (clientId SBX):', subscriptionId);

    setProcessando(true);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const { listarContasContabeisSBX, derivarGruposPorEmpresa } = await import('../utils/taxComplianceApi');
      
      let todasContas: any[] = [];
      let todosGrupos: any[] = [];
      
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        
        adicionarLog('Consulta', 'processando', `Consultando contas da empresa ${empresa.descricao}...`);
        const contas = await listarContasContabeisSBX(tokenSbx, empresaId, subscriptionId);
        // Anotar com empresaId para permitir filtro correto nas próximas etapas
        const contasComEmpresa = contas.map((c: any) => ({ ...c, empresaId }));
        todasContas = [...todasContas, ...contasComEmpresa];
        
        const grupos = derivarGruposPorEmpresa(empresa, contas);
        todosGrupos = [...todosGrupos, ...grupos];
      }
      
      setContasConsultadas(todasContas);
      setGruposExtraidos(todosGrupos);
      setEtapaAtual('contas');
      
      adicionarLog('Consulta', 'sucesso', `${todasContas.length} contas consultadas, ${todosGrupos.length} grupos únicos extraídos.`);
    } catch (e: any) {
      adicionarLog('Consulta', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const consultarContasReferenciais = async () => {
    if (processando) return;
    if (!sbxTokenEnc) { alert('Valide o token do SANDBOX primeiro.'); return; }
    if (!selectedEmpresaIds.length) { alert('Consulte e selecione as empresas primeiro.'); return; }
    const subscriptionId = credenciaisSbx.clientId || sbxSubscriptionId || '';
    if (!subscriptionId) { alert('Client ID/SubscriptionId do SANDBOX não encontrado.'); return; }
    setProcessando(true);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const { listarContasReferenciaisSBX } = await import('../utils/taxComplianceApi');
      let todos: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        adicionarLog('Referenciais', 'processando', `Consultando referenciais da empresa ${empresa.descricao}...`);
        const itens = await listarContasReferenciaisSBX(tokenSbx, empresaId, subscriptionId);
        const anotados = itens.map((i: any) => ({ ...i, empresaId }));
        todos = [...todos, ...anotados];
      }
      setReferenciaisConsultados(todos);
      adicionarLog('Referenciais', 'sucesso', `${todos.length} itens referenciais consultados.`);
    } catch (e: any) {
      adicionarLog('Referenciais', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const visualizarJsonReferenciais = async () => {
    if (processando) return;
    if (!referenciaisConsultados.length) { alert('Consulte os referenciais primeiro.'); return; }
    setProcessando(true);
    try {
      const { montarPayloadContasReferenciais } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = referenciaisConsultados.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadContasReferenciais(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      setJsonParaVisualizar(JSON.stringify(payloads, null, 2));
      setModalJsonOpen(true);
      adicionarLog('Referenciais', 'sucesso', `Pré-visualização com ${payloads.length} itens.`);
    } catch (e: any) {
      adicionarLog('Referenciais', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const carregarContasReferenciais = async () => {
    if (processando) return;
    if (!prdTokenEnc) { alert('Valide o token de PRODUÇÃO.'); return; }
    if (!referenciaisConsultados.length) { alert('Consulte os referenciais primeiro.'); return; }
    const confirmar = window.confirm(
      `⚠️ CONFIRMAR CARGA\n\n` +
      `Itens referenciais a carregar: ${referenciaisConsultados.length}\n` +
      `Cliente: ${prdClientName || 'Desconhecido'}\n\n` +
      `Deseja cadastrar os referenciais em PRODUÇÃO?`
    );
    if (!confirmar) return;
    setProcessando(true);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      const { montarPayloadContasReferenciais, cadastrarContasReferenciaisPRD } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = referenciaisConsultados.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadContasReferenciais(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      await cadastrarContasReferenciaisPRD(tokenPrd, payloads);
      adicionarLog('Conta Referencial', 'sucesso', `${payloads.length} itens cadastrados com sucesso em PRD!`);
    } catch (e: any) {
      adicionarLog('Conta Referencial', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  // ===== AGLUTINAÇÃO =====
  const consultarAglutinacao = async () => {
    if (processando) return;
    if (!sbxTokenEnc) { alert('Valide o token do SANDBOX primeiro.'); return; }
    if (!selectedEmpresaIds.length) { alert('Consulte e selecione as empresas primeiro.'); return; }
    const subscriptionId = credenciaisSbx.clientId || '';
    if (!subscriptionId) { alert('Client ID/SubscriptionId do SANDBOX não encontrado.'); return; }
    setProcessando(true);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const { listarAglutinacaoSBX } = await import('../utils/taxComplianceApi');
      let todos: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        adicionarLog('Aglutinação', 'processando', `Consultando aglutinação da empresa ${empresa.descricao}...`);
        const itens = await listarAglutinacaoSBX(tokenSbx, empresaId, subscriptionId);
        const anotados = itens.map((i: any) => ({ ...i, empresaId }));
        todos = [...todos, ...anotados];
      }
      setAglutinacaoConsultada(todos);
      adicionarLog('Aglutinação', 'sucesso', `${todos.length} itens consultados.`);
    } catch (e: any) {
      adicionarLog('Aglutinação', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const visualizarJsonAglutinacao = async () => {
    if (processando) return;
    if (!aglutinacaoConsultada.length) { alert('Consulte a aglutinação primeiro.'); return; }
    setProcessando(true);
    try {
      const { montarPayloadAglutinacao } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = aglutinacaoConsultada.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadAglutinacao(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      setJsonParaVisualizar(JSON.stringify(payloads, null, 2));
      setModalJsonOpen(true);
      adicionarLog('Aglutinação', 'sucesso', `Pré-visualização com ${payloads.length} itens.`);
    } catch (e: any) {
      adicionarLog('Aglutinação', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const carregarAglutinacao = async () => {
    if (processando) return;
    if (!prdTokenEnc) { alert('Valide o token de PRODUÇÃO.'); return; }
    if (!aglutinacaoConsultada.length) { alert('Consulte a aglutinação primeiro.'); return; }
    const confirmar = window.confirm(`⚠️ CONFIRMAR CARGA\n\nItens: ${aglutinacaoConsultada.length}\nCliente: ${prdClientName || 'Desconhecido'}\n\nDeseja cadastrar a aglutinação em PRODUÇÃO?`);
    if (!confirmar) return;
    setProcessando(true);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      const { montarPayloadAglutinacao, cadastrarAglutinacaoPRD } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = aglutinacaoConsultada.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadAglutinacao(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      await cadastrarAglutinacaoPRD(tokenPrd, payloads);
      adicionarLog('Aglutinação', 'sucesso', `${payloads.length} itens cadastrados com sucesso em PRD!`);
    } catch (e: any) {
      adicionarLog('Aglutinação', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  // ===== DE/PARA AGLUTINAÇÃO =====
  const consultarDePara = async () => {
    if (processando) return;
    if (!sbxTokenEnc) { alert('Valide o token do SANDBOX primeiro.'); return; }
    if (!selectedEmpresaIds.length) { alert('Consulte e selecione as empresas primeiro.'); return; }
    const subscriptionId = credenciaisSbx.clientId || '';
    if (!subscriptionId) { alert('Client ID/SubscriptionId do SANDBOX não encontrado.'); return; }
    setProcessando(true);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const { listarDeParaAglutinacaoSBX } = await import('../utils/taxComplianceApi');
      let todos: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        adicionarLog('De/Para', 'processando', `Consultando de/para da empresa ${empresa.descricao}...`);
        const itens = await listarDeParaAglutinacaoSBX(tokenSbx, empresaId, subscriptionId);
        const anotados = itens.map((i: any) => ({ ...i, empresaId }));
        todos = [...todos, ...anotados];
      }
      setDeParaConsultado(todos);
      adicionarLog('De/Para', 'sucesso', `${todos.length} itens consultados.`);
    } catch (e: any) {
      adicionarLog('De/Para', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const visualizarJsonDePara = async () => {
    if (processando) return;
    if (!deParaConsultado.length) { alert('Consulte o de/para primeiro.'); return; }
    setProcessando(true);
    try {
      const { montarPayloadDeParaAglutinacao } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = deParaConsultado.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadDeParaAglutinacao(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      setJsonParaVisualizar(JSON.stringify(payloads, null, 2));
      setModalJsonOpen(true);
      adicionarLog('De/Para', 'sucesso', `Pré-visualização com ${payloads.length} itens.`);
    } catch (e: any) {
      adicionarLog('De/Para', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const carregarDePara = async () => {
    if (processando) return;
    if (!prdTokenEnc) { alert('Valide o token de PRODUÇÃO.'); return; }
    if (!deParaConsultado.length) { alert('Consulte o de/para primeiro.'); return; }
    const confirmar = window.confirm(`⚠️ CONFIRMAR CARGA\n\nItens: ${deParaConsultado.length}\nCliente: ${prdClientName || 'Desconhecido'}\n\nDeseja cadastrar o de/para em PRODUÇÃO?`);
    if (!confirmar) return;
    setProcessando(true);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      const { montarPayloadDeParaAglutinacao, cadastrarDeParaAglutinacaoPRD } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = deParaConsultado.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadDeParaAglutinacao(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      await cadastrarDeParaAglutinacaoPRD(tokenPrd, payloads);
      adicionarLog('De/Para', 'sucesso', `${payloads.length} itens cadastrados com sucesso em PRD!`);
    } catch (e: any) {
      adicionarLog('De/Para', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  // ===== CENTRO DE CUSTO =====
  const consultarCentroCusto = async () => {
    if (processando) return;
    if (!sbxTokenEnc) { alert('Valide o token do SANDBOX primeiro.'); return; }
    if (!selectedEmpresaIds.length) { alert('Consulte e selecione as empresas primeiro.'); return; }
    const subscriptionId = credenciaisSbx.clientId || '';
    if (!subscriptionId) { alert('Client ID/SubscriptionId do SANDBOX não encontrado.'); return; }
    setProcessando(true);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const { listarCentroCustoSBX } = await import('../utils/taxComplianceApi');
      let todos: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        adicionarLog('Centro Custo', 'processando', `Consultando centro custo da empresa ${empresa.descricao}...`);
        const itens = await listarCentroCustoSBX(tokenSbx, empresaId, subscriptionId);
        const anotados = itens.map((i: any) => ({ ...i, empresaId }));
        todos = [...todos, ...anotados];
      }
      setCentroCustoConsultado(todos);
      adicionarLog('Centro Custo', 'sucesso', `${todos.length} itens consultados.`);
    } catch (e: any) {
      adicionarLog('Centro Custo', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const visualizarJsonCentroCusto = async () => {
    if (processando) return;
    if (!centroCustoConsultado.length) { alert('Consulte o centro de custo primeiro.'); return; }
    setProcessando(true);
    try {
      const { montarPayloadCentroCusto } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = centroCustoConsultado.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadCentroCusto(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      setJsonParaVisualizar(JSON.stringify(payloads, null, 2));
      setModalJsonOpen(true);
      adicionarLog('Centro Custo', 'sucesso', `Pré-visualização com ${payloads.length} itens.`);
    } catch (e: any) {
      adicionarLog('Centro Custo', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const carregarCentroCusto = async () => {
    if (processando) return;
    if (!prdTokenEnc) { alert('Valide o token de PRODUÇÃO.'); return; }
    if (!centroCustoConsultado.length) { alert('Consulte o centro de custo primeiro.'); return; }
    const confirmar = window.confirm(`⚠️ CONFIRMAR CARGA\n\nItens: ${centroCustoConsultado.length}\nCliente: ${prdClientName || 'Desconhecido'}\n\nDeseja cadastrar o centro de custo em PRODUÇÃO?`);
    if (!confirmar) return;
    setProcessando(true);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      const { montarPayloadCentroCusto, cadastrarCentroCustoPRD } = await import('../utils/taxComplianceApi');
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const itensDaEmpresa = centroCustoConsultado.filter((r: any) => r.empresaId === empresaId);
        const p = montarPayloadCentroCusto(empresa, itensDaEmpresa);
        payloads = [...payloads, ...p];
      }
      await cadastrarCentroCustoPRD(tokenPrd, payloads);
      adicionarLog('Centro Custo', 'sucesso', `${payloads.length} itens cadastrados com sucesso em PRD!`);
    } catch (e: any) {
      adicionarLog('Centro Custo', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const enviarGrupoContabil = async () => {
    if (!prdTokenEnc) {
      alert('Valide o token de PRODUÇÃO.');
      return;
    }
    if (!gruposExtraidos.length) {
      alert('Consulte as contas contábeis primeiro para extrair os grupos.');
      return;
    }

    const confirmar = window.confirm(
      `⚠️ CONFIRMAR ENVIO\n\n` +
      `Grupos a enviar: ${gruposExtraidos.length}\n` +
      `Cliente: ${prdClientName || 'Desconhecido'}\n\n` +
      `Deseja cadastrar os grupos contábeis em PRODUÇÃO?`
    );
    if (!confirmar) return;

    setProcessando(true);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      const { cadastrarGruposContabeisPRD } = await import('../utils/taxComplianceApi');
      
      await cadastrarGruposContabeisPRD(tokenPrd, gruposExtraidos);
      setEtapaAtual('grupos');
      
      adicionarLog('Grupo Contábil', 'sucesso', `${gruposExtraidos.length} grupos cadastrados com sucesso em PRD!`);
    } catch (e: any) {
      adicionarLog('Grupo Contábil', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const visualizarJsonPlanoContas = async () => {
    if (processando) {
      console.warn('Visualização de JSON já em andamento; ignorando chamada duplicada.');
      return;
    }
    if (!contasConsultadas.length) {
      alert('Consulte as contas contábeis primeiro.');
      return;
    }

    setProcessando(true);
    try {
      const { montarPayloadPlanoContas } = await import('../utils/taxComplianceApi');
      
      let todosPayloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        
        const contasDaEmpresa = contasConsultadas; // Todas as contas já estão filtradas
        const payloads = montarPayloadPlanoContas(empresa, contasDaEmpresa);
        todosPayloads = [...todosPayloads, ...payloads];
      }
      
      setJsonParaVisualizar(JSON.stringify(todosPayloads, null, 2));
      setModalJsonOpen(true);
    } catch (e: any) {
      alert('Erro ao gerar JSON: ' + (e.message || String(e)));
    } finally {
      setProcessando(false);
    }
  };

  const carregarPlanoContas = async () => {
    if (processando) {
      console.warn('Carga de plano já em andamento; ignorando chamada duplicada.');
      return;
    }
    if (!prdTokenEnc) {
      alert('Valide o token de PRODUÇÃO.');
      return;
    }
    if (!contasConsultadas.length) {
      alert('Consulte as contas contábeis primeiro.');
      return;
    }

    const confirmar = window.confirm(
      `⚠️ CONFIRMAR CARGA\n\n` +
      `Contas a carregar: ${contasConsultadas.length}\n` +
      `Cliente: ${prdClientName || 'Desconhecido'}\n\n` +
      `Deseja cadastrar o plano de contas em PRODUÇÃO?`
    );
    if (!confirmar) return;

    setProcessando(true);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      const { montarPayloadPlanoContas, cadastrarPlanoContasPRD } = await import('../utils/taxComplianceApi');

      // Montar payload com a função oficial (inclui PlanoContaSuperior e regras corrigidas)
      let payloads: any[] = [];
      for (const empresaId of selectedEmpresaIds) {
        const empresa = empresasSbx.find(e => e.empresaId === empresaId);
        if (!empresa) continue;
        const contasDaEmpresa = contasConsultadas.filter((c: any) => c.empresaId === empresaId);
        const p = montarPayloadPlanoContas(empresa, contasDaEmpresa);
        payloads = [...payloads, ...p];
      }

      // Enviar usando endpoint oficial dentro da função util
      await cadastrarPlanoContasPRD(tokenPrd, payloads);
      
      setEtapaAtual('plano');
      adicionarLog('Plano de Contas', 'sucesso', `${payloads.length} contas cadastradas com sucesso em PRD!`);
    } catch (e: any) {
      adicionarLog('Plano de Contas', 'erro', e.message || String(e));
    } finally {
      setProcessando(false);
    }
  };

  const limparPreview = () => { setPreviewTitulo(''); setPreviewJson(''); };

  const visualizarSbx = async (tipo: { id: string; label: string; endpoint: string }) => {
    if (!sbxTokenEnc) {
      alert('Valide o token do SANDBOX antes de visualizar.');
      return;
    }
    setProcessando(true);
    setLogs(prev => [...prev, { tipo: tipo.label, status: 'processando', mensagem: 'Consultando SBX...', timestamp: new Date() }]);
    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const dados = await exportarDados(tipo.endpoint, tokenSbx, 'SBX');
      setPreviewTitulo(`${tipo.label} (SBX)`);
      setPreviewJson(JSON.stringify(dados, null, 2));
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'sucesso', mensagem: 'Consulta SBX concluída. Exibindo em tela.', timestamp: new Date() }
      ]);
    } catch (e: any) {
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'erro', mensagem: `Falha na consulta SBX: ${e.message || e}`, timestamp: new Date() }
      ]);
    } finally {
      setProcessando(false);
    }
  };

  const importarDados = async (endpoint: string, token: string, dados: any): Promise<boolean> => {
    try {
      const baseUrl = 'https://api-gateway.avalarabrasil.com.br';
      const body = typeof dados === 'string' ? dados : JSON.stringify(dados);
      const response = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body,
      });

      if (!response.ok) {
        const errorText = await response.text();
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorJson = JSON.parse(errorText);
          if (errorJson.message) errorMessage += ` - ${errorJson.message}`;
          else if (errorJson.error) errorMessage += ` - ${errorJson.error}`;
          else if (errorJson.errors) errorMessage += ` - ${JSON.stringify(errorJson.errors)}`;
          else if (errorJson.title) errorMessage += ` - ${errorJson.title}`;
        } catch {
          if (errorText) errorMessage += ` - ${errorText.substring(0, 300)}`;
        }
        throw new Error(errorMessage);
      }

      return true;
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error('Erro ao importar dados:', errorMsg);
      throw new Error(errorMsg);
    }
  };

  const migrarDados = async (tipo: { id: string; label: string; endpoint: string }) => {
    // Se não suporta GET (ex.: Grupo Contábil), abre modal para envio manual de JSON
    // permitindo que o usuário monte o payload necessário.
    // Isso evita o retrabalho entre SBX e PRD quando não há endpoint de leitura.
    // Nesses casos, usaremos apenas o token de PRD para POST.
    //
    // Observação: a exportação SBX permanece disponível nos tipos que suportam GET.
    if ((tipo as any).supportsGet === false) {
      abrirPostPersonalizado(tipo);
      return;
    }
    if (!sbxTokenEnc) {
      alert('Valide o token do SANDBOX antes de migrar.');
      return;
    }

    if (!prdTokenEnc) {
      alert('Valide o token da PRODUÇÃO antes de migrar.');
      return;
    }

    // Confirmação antes de migrar
    const nomeCliente = prdClientName || 'Cliente desconhecido';
    const confirmar = window.confirm(
      `⚠️ CONFIRMAR MIGRAÇÃO\n\n` +
      `Função: ${tipo.label}\n` +
      `Cliente: ${nomeCliente}\n\n` +
      `Você realmente deseja migrar os dados do SANDBOX para PRODUÇÃO?`
    );
    
    if (!confirmar) {
      return;
    }

    setProcessando(true);
    setLogs(prev => [...prev, { tipo: tipo.label, status: 'processando', mensagem: 'Iniciando migração...', timestamp: new Date() }]);

    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);
      const tokenPrd = await decryptToken(prdTokenEnc);

      // 2. Exportar dados do SBX
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'processando', mensagem: `Exportando ${tipo.label} de SBX...`, timestamp: new Date() }
      ]);
      const dados = await exportarDados(tipo.endpoint, tokenSbx, 'SBX');

      if (!dados) {
        throw new Error('Nenhum dado encontrado no SBX');
      }

      // 3. Importar dados para PRD
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'processando', mensagem: `Importando ${Array.isArray(dados) ? dados.length : 1} registros para PRD...`, timestamp: new Date() }
      ]);
      await importarDados(tipo.endpoint, tokenPrd, dados);

      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'sucesso', mensagem: `✓ Migração de ${tipo.label} concluída com sucesso!`, timestamp: new Date() }
      ]);
    } catch (error: any) {
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'erro', mensagem: `✗ Erro na migração: ${error.message}`, timestamp: new Date() }
      ]);
    } finally {
      setProcessando(false);
    }
  };

  const exportarParaJson = async (tipo: { id: string; label: string; endpoint: string }) => {
    if ((tipo as any).supportsGet === false) {
      alert(`${tipo.label}: este tipo não tem endpoint GET. Use o botão "Enviar JSON" para montar e enviar o payload para PRD.`);
      return;
    }
    if (!sbxTokenEnc) {
      alert('Valide o token do SANDBOX antes de exportar.');
      return;
    }

    setProcessando(true);
    setLogs(prev => [...prev, { tipo: tipo.label, status: 'processando', mensagem: 'Exportando para JSON...', timestamp: new Date() }]);

    try {
      const tokenSbx = await decryptToken(sbxTokenEnc);

      const dados = await exportarDados(tipo.endpoint, tokenSbx, 'SBX');

      // Criar arquivo JSON para download
      const blob = new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${tipo.id}-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'sucesso', mensagem: `✓ Exportado para JSON com sucesso!`, timestamp: new Date() }
      ]);
    } catch (error: any) {
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === tipo.label && log.status === 'processando')),
        { tipo: tipo.label, status: 'erro', mensagem: `✗ Erro ao exportar: ${error.message}`, timestamp: new Date() }
      ]);
    } finally {
      setProcessando(false);
    }
  };

  const limparLogs = () => {
    setLogs([]);
  };

  // Modal de POST personalizado (ex.: Grupo Contábil — apenas POST)
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTipo, setPostTipo] = useState<{ id: string; label: string; endpoint: string } | null>(null);
  const [postJson, setPostJson] = useState<string>('{}');
  const [templateKey, setTemplateKey] = useState<string>('auto');
  const [postMode, setPostMode] = useState<'form' | 'json'>('json');
  // Campos do formulário para Grupo Contábil
  const [gcForm, setGcForm] = useState({
    companhiaCodigoCIA: '',
    companhiaDescricao: '',
    codigo: '',
    descricao: '',
    dataDe: '',
    dataAte: '',
  });

  const JSON_TEMPLATES: Record<string, string> = {
    // Modelo genérico em branco
    blank: '{\n\n}',
    // Grupo Contábil: exemplo básico (ajuste conforme o schema real)
    'grupo-contabil': '[\n  {\n    "Companhia": {\n      "CodigoCIA": "",\n      "Descricao": ""\n    },\n    "Codigo": "",\n    "Descricao": "",\n    "DataEfetividadeDe": "",\n    "DataEfetividadeAte": ""\n  }\n]',
    // Plano de Contas: usando o exemplo fornecido
    'plano-contas': '[\n\t{\n\t\t"Companhia": {\n\t\t\t"CodigoCIA": "0028",\n\t\t\t"Descricao": "MAPEAMENTO CIAP"\n\t\t},\n\t\t"Codigo": "PC2025",\n\t\t"Descricao": "PLANO DE CONTAS 2025",\n\t\t"DataEfetividadeDe": "2025-01-01",\n\t\t"DataEfetividadeAte": "2025-12-31"\n\t}\n]'
  };

  const getDefaultTemplateForTipo = (tipoId: string): string => {
    if (JSON_TEMPLATES[tipoId]) return JSON_TEMPLATES[tipoId];
    return JSON_TEMPLATES.blank;
  };

  const abrirPostPersonalizado = (tipo: { id: string; label: string; endpoint: string }) => {
    setPostTipo(tipo);
    // Para Grupo Contábil, abre no modo formulário por padrão
    if (tipo.id === 'grupo-contabil') {
      setPostMode('form');
      setGcForm({
        companhiaCodigoCIA: '',
        companhiaDescricao: '',
        codigo: '',
        descricao: '',
        dataDe: '',
        dataAte: '',
      });
    } else {
      setPostMode('json');
    }
    // Template padrão com base no tipo selecionado (para modo JSON)
    setPostJson(getDefaultTemplateForTipo(tipo.id));
    setTemplateKey('auto');
    setShowPostModal(true);
  };

  const enviarPostPersonalizado = async () => {
    if (!postTipo) return;
    if (!prdTokenEnc) {
      alert('Valide o token da PRODUÇÃO antes de enviar.');
      return;
    }
    let payload: any = null;
    let bodyToSend: string | null = null;

    if (postMode === 'form' && postTipo.id === 'grupo-contabil') {
      // Validação simples
      const obrig = [
        gcForm.companhiaCodigoCIA,
        gcForm.companhiaDescricao,
        gcForm.codigo,
        gcForm.descricao,
        gcForm.dataDe,
        gcForm.dataAte,
      ];
      if (obrig.some((v) => !v || !v.trim())) {
        alert('Preencha todos os campos do formulário.');
        return;
      }
      const arr = [
        {
          Companhia: {
            CodigoCIA: gcForm.companhiaCodigoCIA,
            Descricao: gcForm.companhiaDescricao,
          },
          Codigo: gcForm.codigo,
          Descricao: gcForm.descricao,
          DataEfetividadeDe: gcForm.dataDe,
          DataEfetividadeAte: gcForm.dataAte,
        },
      ];
      bodyToSend = JSON.stringify(arr);
    } else {
      // Modo JSON puro (com fallback RAW em caso de parse inválido)
      try {
        payload = JSON.parse(postJson);
        bodyToSend = JSON.stringify(payload);
      } catch (e) {
        const detalhe = e instanceof Error ? e.message : String(e);
        const prosseguir = confirm(`JSON inválido: ${detalhe}\n\nDeseja enviar o conteúdo como RAW mesmo assim?`);
        if (!prosseguir) return;
        bodyToSend = postJson; // envia como texto bruto
      }
    }

    // Confirmação antes de enviar
    const nomeCliente = prdClientName || 'Cliente desconhecido';
    const confirmar = window.confirm(
      `⚠️ CONFIRMAR ENVIO DE DADOS\n\n` +
      `Função: ${postTipo.label}\n` +
      `Cliente: ${nomeCliente}\n\n` +
      `Você realmente deseja enviar estes dados para PRODUÇÃO?`
    );
    
    if (!confirmar) {
      return;
    }

    setProcessando(true);
    setLogs(prev => [...prev, { tipo: postTipo.label, status: 'processando', mensagem: 'Enviando JSON para PRD...', timestamp: new Date() }]);
    try {
      const tokenPrd = await decryptToken(prdTokenEnc);
      await importarDados(postTipo.endpoint, tokenPrd, bodyToSend ?? payload);
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === postTipo.label && log.status === 'processando')),
        { tipo: postTipo.label, status: 'sucesso', mensagem: '✓ JSON enviado com sucesso para PRD.', timestamp: new Date() }
      ]);
      setShowPostModal(false);
    } catch (e: any) {
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === postTipo.label && log.status === 'processando')),
        { tipo: postTipo.label, status: 'erro', mensagem: `✗ Falha ao enviar JSON: ${e.message || e}`, timestamp: new Date() }
      ]);
    } finally {
      setProcessando(false);
    }
  };

  const validarTokenAmbiente = async (amb: 'SBX' | 'PRD') => {
    const cred = amb === 'SBX' ? credenciaisSbx : credenciaisPrd;
    if (!cred.clientId || !cred.secretId) {
      alert(`Preencha Client ID e Secret do ${amb === 'SBX' ? 'SANDBOX' : 'PRODUÇÃO'}`);
      return;
    }
    
    // Adiciona log de processamento
    const logId = Date.now();
    setLogs(prev => [...prev, { 
      tipo: 'Token', 
      status: 'processando', 
      mensagem: `Validando token ${amb}...`, 
      timestamp: new Date() 
    }]);
    
    try {
      const result = await obterToken(cred.clientId, cred.secretId, amb, enviarComoJson);
      if (!result) throw new Error('Retorno sem token');
      const enc = await encryptToken(result.token);
      
      // Extrair subscriptionId do token SBX
      if (amb === 'SBX') {
        setSbxTokenEnc(enc);
        setSbxClientName(result.clientName);
        
        try {
          const parts = result.token.split('.');
          const payload = JSON.parse(atob(parts[1]));
          const subId = payload.subscriptionId || payload.subId || payload.sub || payload.subscription_id || '';
          if (subId) {
            setSbxSubscriptionId(subId);
            console.log('📌 SubscriptionId extraído do token SBX:', subId);
          }
        } catch (e) {
          console.warn('Não foi possível extrair subscriptionId do token SBX:', e);
        }
      } else {
        setPrdTokenEnc(enc);
        setPrdClientName(result.clientName);
      }
      
      // Remove o log de processamento e adiciona o de sucesso
      const clientInfo = result.clientName ? ` (${result.clientName})` : '';
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === 'Token' && log.status === 'processando')),
        { tipo: 'Token', status: 'sucesso', mensagem: `Token ${amb} validado e criptografado em memória${clientInfo}.`, timestamp: new Date() }
      ]);
    } catch (e: any) {
      // Remove o log de processamento e adiciona o de erro
      setLogs(prev => [
        ...prev.filter(log => !(log.tipo === 'Token' && log.status === 'processando')),
        { tipo: 'Token', status: 'erro', mensagem: `Falha ao validar ${amb}: ${e.message || e}`, timestamp: new Date() }
      ]);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Migração de Dados</h1>
        <p className="text-gray-600">Transferir dados entre ambientes Sandbox e Produção</p>
      </div>

      {/* Credenciais */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        {/* Sandbox */}
        <div className="bg-amber-50 border-2 border-amber-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Database className="w-5 h-5 text-amber-600" />
            <h2 className="text-lg font-semibold text-amber-900">Ambiente SANDBOX</h2>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Key className="w-4 h-4 inline mr-1" />
                Client ID
              </label>
              <input
                type="text"
                value={credenciaisSbx.clientId}
                onChange={(e) => setCredenciaisSbx({ ...credenciaisSbx, clientId: e.target.value })}
                className="w-full px-3 py-2 border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="client_id_sandbox"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Key className="w-4 h-4 inline mr-1" />
                Secret ID
              </label>
              <input
                type="password"
                value={credenciaisSbx.secretId}
                onChange={(e) => setCredenciaisSbx({ ...credenciaisSbx, secretId: e.target.value })}
                className="w-full px-3 py-2 border border-amber-300 rounded-md focus:outline-none focus:ring-2 focus:ring-amber-500"
                placeholder="secret_id_sandbox"
              />
            </div>
          </div>

          {/* Gerenciar credenciais salvas */}
          <div className="mt-4 pt-4 border-t border-amber-200">
            <p className="text-xs text-gray-600 mb-2">💾 Salvar credenciais</p>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={nomeCredencialSbx}
                onChange={(e) => setNomeCredencialSbx(e.target.value)}
                placeholder="Nome (ex: Cliente ABC)"
                className="flex-1 px-2 py-1 text-sm border border-amber-300 rounded focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              <button
                onClick={() => salvarCredenciais('SBX')}
                className="px-3 py-1 bg-amber-500 text-white text-xs rounded-lg hover:bg-amber-600"
              >
                Salvar
              </button>
            </div>
            {Object.keys(credenciaisSalvasSbx).length > 0 && (
              <div>
                <p className="text-xs text-gray-600 mb-2">📂 Credenciais salvas</p>
                <div className="space-y-1">
                  {Object.keys(credenciaisSalvasSbx).map(nome => (
                    <div key={nome} className="flex gap-2 items-center">
                      <button
                        onClick={() => carregarCredenciais('SBX', nome)}
                        className="flex-1 px-2 py-1 text-xs text-left bg-amber-100 hover:bg-amber-200 rounded-lg border border-amber-300"
                      >
                        {nome}
                      </button>
                      <button
                        onClick={() => deletarCredenciais('SBX', nome)}
                        className="px-2 py-1 text-xs bg-red-100 hover:bg-red-200 text-red-700 rounded"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4">
            <button
              onClick={() => validarTokenAmbiente('SBX')}
              disabled={processando}
              className="inline-flex items-center gap-2 px-3 py-2 bg-amber-600 text-white text-sm rounded-lg hover:bg-amber-700 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" /> Validar Token SBX
            </button>
            {sbxTokenEnc && (
              <div className="mt-2 space-y-1">
                <span className="block text-xs text-amber-700">✓ Token válido (armazenado criptografado)</span>
                {sbxClientName && (
                  <span className="block text-sm font-medium text-amber-900">Cliente: {sbxClientName}</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Produção */}
        <div className="bg-emerald-50 border-2 border-emerald-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <Database className="w-5 h-5 text-emerald-600" />
            <h2 className="text-lg font-semibold text-emerald-900">Ambiente PRODUÇÃO</h2>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Key className="w-4 h-4 inline mr-1" />
                Client ID
              </label>
              <input
                type="text"
                value={credenciaisPrd.clientId}
                onChange={(e) => setCredenciaisPrd({ ...credenciaisPrd, clientId: e.target.value })}
                className="w-full px-3 py-2 border border-emerald-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="client_id_producao"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                <Key className="w-4 h-4 inline mr-1" />
                Secret ID
              </label>
              <input
                type="password"
                value={credenciaisPrd.secretId}
                onChange={(e) => setCredenciaisPrd({ ...credenciaisPrd, secretId: e.target.value })}
                className="w-full px-3 py-2 border border-emerald-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="secret_id_producao"
              />
            </div>
          </div>

          {/* Gerenciar credenciais salvas */}
          <div className="mt-4 pt-4 border-t border-emerald-200">
            <p className="text-xs text-gray-600 mb-2">💾 Salvar credenciais</p>
            <div className="flex gap-2 mb-3">
              <input
                type="text"
                value={nomeCredencialPrd}
                onChange={(e) => setNomeCredencialPrd(e.target.value)}
                placeholder="Nome (ex: Cliente XYZ)"
                className="flex-1 px-2 py-1 text-sm border border-emerald-300 rounded focus:outline-none focus:ring-1 focus:ring-emerald-500"
              />
              <button
                onClick={() => salvarCredenciais('PRD')}
                className="px-3 py-1 bg-emerald-500 text-white text-xs rounded-lg hover:bg-emerald-600"
              >
                Salvar
              </button>
            </div>
            {Object.keys(credenciaisSalvasPrd).length > 0 && (
              <div>
                <p className="text-xs text-gray-600 mb-2">📂 Credenciais salvas</p>
                <div className="space-y-1">
                  {Object.keys(credenciaisSalvasPrd).map(nome => (
                    <div key={nome} className="flex gap-2 items-center">
                      <button
                        onClick={() => carregarCredenciais('PRD', nome)}
                        className="flex-1 px-2 py-1 text-xs text-left bg-emerald-100 hover:bg-emerald-200 rounded-lg border border-emerald-300"
                      >
                        {nome}
                      </button>
                      <button
                        onClick={() => deletarCredenciais('PRD', nome)}
                        className="px-2 py-1 text-xs bg-red-100 hover:bg-red-200 text-red-700 rounded"
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="mt-4">
            <button
              onClick={() => validarTokenAmbiente('PRD')}
              disabled={processando}
              className="inline-flex items-center gap-2 px-3 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" /> Validar Token PRD
            </button>
            {prdTokenEnc && (
              <div className="mt-2 space-y-1">
                <span className="block text-xs text-emerald-700">✓ Token válido</span>
                {prdClientName && (
                  <span className="block text-sm font-medium text-emerald-900">Cliente: {prdClientName}</span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Tipos de Dados - Layout Vertical */}
      <div className="bg-white rounded-xl shadow-sm border p-6 mb-6">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Funções Disponíveis</h2>
        
        {/* FLUXO TAX COMPLIANCE - Plano de Contas */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <h3 className="font-medium text-blue-900 mb-3">Tax Compliance - Plano de Contas</h3>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={consultarEmpresas}
              disabled={!sbxTokenEnc || processando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              <Eye className="w-4 h-4" /> 1. Consultar Empresas
            </button>
            
            <button
              onClick={consultarContasContabeis}
              disabled={!selectedEmpresaIds.length || processando || etapaAtual === 'inicial'}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-50"
            >
              <Database className="w-4 h-4" /> 2. Consultar Contas
            </button>
            
            <button
              onClick={enviarGrupoContabil}
              disabled={!gruposExtraidos.length || processando || etapaAtual === 'inicial' || etapaAtual === 'empresas'}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700 disabled:opacity-50"
            >
              <Upload className="w-4 h-4" /> 3. Enviar Grupos
            </button>
            
            <button
              onClick={visualizarJsonPlanoContas}
              disabled={!contasConsultadas.length || processando || etapaAtual !== 'grupos'}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              <Eye className="w-4 h-4" /> 4. Visualizar JSON
            </button>
            
            <button
              onClick={carregarPlanoContas}
              disabled={!contasConsultadas.length || processando || etapaAtual !== 'grupos'}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-green-600 text-white text-sm rounded-md hover:bg-green-700 disabled:opacity-50"
            >
              <ArrowRight className="w-4 h-4" /> 5. Carregar Plano
            </button>
          </div>
          
          {etapaAtual !== 'inicial' && (
            <div className="mt-3 text-sm">
              <span className="font-medium text-blue-900">Status:</span>
              {etapaAtual === 'empresas' && <span className="ml-2 text-blue-700">✓ Empresas selecionadas: {selectedEmpresaIds.length}</span>}
              {etapaAtual === 'contas' && <span className="ml-2 text-indigo-700">✓ Contas consultadas: {contasConsultadas.length} | Grupos extraídos: {gruposExtraidos.length}</span>}
              {etapaAtual === 'grupos' && <span className="ml-2 text-emerald-700">✓ Grupos enviados | Pronto para carregar plano de contas</span>}
              {etapaAtual === 'plano' && <span className="ml-2 text-green-700">✅ Plano de contas carregado com sucesso!</span>}
            </div>
          )}
        </div>

        {/* FLUXO TAX COMPLIANCE - Conta Contábil x Referencial */}
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-4">
          <h3 className="font-medium text-blue-900 mb-3">Tax Compliance - Conta Contábil x Referencial</h3>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={consultarEmpresas}
              disabled={!sbxTokenEnc || processando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              <Eye className="w-4 h-4" /> 1. Consultar Empresas
            </button>
            <button
              onClick={consultarContasReferenciais}
              disabled={!selectedEmpresaIds.length || processando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-50"
            >
              <Database className="w-4 h-4" /> 2. Consultar Referenciais
            </button>
            <button
              onClick={visualizarJsonReferenciais}
              disabled={!referenciaisConsultados.length || processando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
            >
              <Eye className="w-4 h-4" /> 3. Visualizar JSON
            </button>
            <button
              onClick={carregarContasReferenciais}
              disabled={!referenciaisConsultados.length || processando}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-green-600 text-white text-sm rounded-md hover:bg-green-700 disabled:opacity-50"
            >
              <ArrowRight className="w-4 h-4" /> 4. Carregar Referenciais
            </button>
          </div>
          {referenciaisConsultados.length > 0 && (
            <div className="mt-3 text-sm">
              <span className="font-medium text-blue-900">Status:</span>
              <span className="ml-2 text-indigo-700">✓ Itens referenciais consultados: {referenciaisConsultados.length}</span>
            </div>
          )}
        </div>
        {/* OUTRAS FUNÇÕES - Formato padronizado */}
        <div className="space-y-4">
          {tiposDados.map((tipo) => {
            // Determina qual conjunto de dados consultar e qual handler usar
            let consultarHandler: () => void = () => {};
            let visualizarHandler: () => void = () => {};
            let carregarHandler: () => void = () => {};
            let dadosConsultados: any[] = [];

            switch (tipo.id) {
              case 'aglutinacao':
                consultarHandler = consultarAglutinacao;
                visualizarHandler = visualizarJsonAglutinacao;
                carregarHandler = carregarAglutinacao;
                dadosConsultados = aglutinacaoConsultada;
                break;
              case 'de-para-aglutinacao':
                consultarHandler = consultarDePara;
                visualizarHandler = visualizarJsonDePara;
                carregarHandler = carregarDePara;
                dadosConsultados = deParaConsultado;
                break;
              case 'centro-custo':
                consultarHandler = consultarCentroCusto;
                visualizarHandler = visualizarJsonCentroCusto;
                carregarHandler = carregarCentroCusto;
                dadosConsultados = centroCustoConsultado;
                break;
            }

            return (
              <div key={tipo.id} className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <h3 className="font-medium text-blue-900 mb-3">Tax Compliance - {tipo.label}</h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={consultarEmpresas}
                    disabled={!sbxTokenEnc || processando}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Eye className="w-4 h-4" /> 1. Consultar Empresas
                  </button>
                  <button
                    onClick={consultarHandler}
                    disabled={!selectedEmpresaIds.length || processando}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-indigo-600 text-white text-sm rounded-md hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Database className="w-4 h-4" /> 2. Consultar Dados
                  </button>
                  <button
                    onClick={visualizarHandler}
                    disabled={!dadosConsultados.length || processando}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-blue-600 text-white text-sm rounded-md hover:bg-blue-700 disabled:opacity-50"
                  >
                    <Eye className="w-4 h-4" /> 3. Visualizar JSON
                  </button>
                  <button
                    onClick={carregarHandler}
                    disabled={!dadosConsultados.length || processando}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 min-w-[200px] bg-green-600 text-white text-sm rounded-md hover:bg-green-700 disabled:opacity-50"
                  >
                    <ArrowRight className="w-4 h-4" /> 4. Carregar Dados
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Logs - Seção Expansível */}
      <div className="bg-white rounded-xl shadow-sm border overflow-hidden">
        <button
          onClick={() => setLogsExpanded(!logsExpanded)}
          className="w-full flex items-center justify-between p-4 hover:bg-gray-50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-semibold text-gray-900">Logs de Migração</h2>
            {logs.length > 0 && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                {logs.length} {logs.length === 1 ? 'registro' : 'registros'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            {logs.length > 0 && logsExpanded && (
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  limparLogs();
                }}
                className="text-sm text-red-600 hover:text-red-800 underline"
              >
                Limpar logs
              </button>
            )}
            {logsExpanded ? (
              <ChevronUp className="w-5 h-5 text-gray-500" />
            ) : (
              <ChevronDown className="w-5 h-5 text-gray-500" />
            )}
          </div>
        </button>
        
        {logsExpanded && (
          <div className="border-t p-4">
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {logs.length === 0 ? (
                <div className="text-center py-8 text-gray-400">
                  Nenhuma operação realizada ainda
                </div>
              ) : (
                logs.map((log, idx) => (
                  <div
                    key={idx}
                    className={`flex items-start gap-3 p-3 rounded-lg border ${
                      log.status === 'sucesso' ? 'bg-green-50 border-green-200' :
                      log.status === 'erro' ? 'bg-red-50 border-red-200' :
                      'bg-blue-50 border-blue-200'
                    }`}
                  >
                    {log.status === 'sucesso' && <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />}
                    {log.status === 'erro' && <XCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />}
                    {log.status === 'processando' && <Loader2 className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5 animate-spin" />}
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium text-gray-900">{log.tipo}</span>
                        <span className="text-xs text-gray-500">
                          {log.timestamp.toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="text-sm text-gray-700">{log.mensagem}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Pré-visualização */}
      {previewJson && (
        <div className="bg-white rounded-xl shadow-sm border p-6 mt-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-semibold text-gray-900">Pré-visualização — {previewTitulo}</h2>
            <button onClick={limparPreview} className="text-sm text-gray-600 hover:text-gray-900 underline">Fechar</button>
          </div>
          <pre className="bg-gray-900 text-green-200 text-xs rounded-md p-4 overflow-auto max-h-96">
{previewJson}
          </pre>
        </div>
      )}
      {/* Modal de envio de JSON */}
      {showPostModal && postTipo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={() => setShowPostModal(false)}></div>
          <div className="relative bg-white w-full max-w-2xl mx-4 rounded-lg shadow-lg border">
            <div className="px-5 py-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Enviar JSON — {postTipo.label} (PRD)</h3>
              <button className="text-gray-500 hover:text-gray-800" onClick={() => setShowPostModal(false)}>Fechar</button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex items-center gap-3">
                <label className="text-sm text-gray-700">Modo:</label>
                <div className="flex items-center gap-4 text-sm">
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      name="postMode"
                      checked={postMode === 'form'}
                      onChange={() => setPostMode('form')}
                    />
                    Formulário
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="radio"
                      name="postMode"
                      checked={postMode === 'json'}
                      onChange={() => setPostMode('json')}
                    />
                    JSON
                  </label>
                </div>
              </div>

              {postMode === 'form' && postTipo?.id === 'grupo-contabil' ? (
                <div className="space-y-3">
                  <p className="text-sm text-gray-600">Preencha os campos e enviaremos o JSON no formato esperado.</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">Companhia — CódigoCIA</label>
                      <input
                        className="w-full border rounded-md px-2 py-1 text-sm"
                        value={gcForm.companhiaCodigoCIA}
                        onChange={(e) => setGcForm({ ...gcForm, companhiaCodigoCIA: e.target.value })}
                        placeholder="0028"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">Companhia — Descrição</label>
                      <input
                        className="w-full border rounded-md px-2 py-1 text-sm"
                        value={gcForm.companhiaDescricao}
                        onChange={(e) => setGcForm({ ...gcForm, companhiaDescricao: e.target.value })}
                        placeholder="MAPEAMENTO CIAP"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">Código</label>
                      <input
                        className="w-full border rounded-md px-2 py-1 text-sm"
                        value={gcForm.codigo}
                        onChange={(e) => setGcForm({ ...gcForm, codigo: e.target.value })}
                        placeholder="PC2025"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">Descrição</label>
                      <input
                        className="w-full border rounded-md px-2 py-1 text-sm"
                        value={gcForm.descricao}
                        onChange={(e) => setGcForm({ ...gcForm, descricao: e.target.value })}
                        placeholder="PLANO DE CONTAS 2025"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">DataEfetividadeDe</label>
                      <input
                        type="date"
                        className="w-full border rounded-md px-2 py-1 text-sm"
                        value={gcForm.dataDe}
                        onChange={(e) => setGcForm({ ...gcForm, dataDe: e.target.value })}
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-600 mb-1">DataEfetividadeAte</label>
                      <input
                        type="date"
                        className="w-full border rounded-md px-2 py-1 text-sm"
                        value={gcForm.dataAte}
                        onChange={(e) => setGcForm({ ...gcForm, dataAte: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <p className="text-sm text-gray-600">Cole ou edite abaixo o payload JSON exigido pela API.</p>
                  <div className="flex items-center gap-2">
                <label className="text-sm text-gray-700">Template:</label>
                <select
                  className="text-sm border rounded-md px-2 py-1"
                  value={templateKey}
                  onChange={(e) => {
                    const key = e.target.value;
                    setTemplateKey(key);
                    if (key === 'auto' && postTipo) {
                      setPostJson(getDefaultTemplateForTipo(postTipo.id));
                    } else if (JSON_TEMPLATES[key]) {
                      setPostJson(JSON_TEMPLATES[key]);
                    }
                  }}
                >
                  <option value="auto">Padrão do tipo</option>
                  <option value="blank">Em branco</option>
                  <option value="grupo-contabil">Grupo Contábil (exemplo)</option>
                  <option value="plano-contas">Plano de Contas (exemplo)</option>
                </select>
              </div>
              <textarea
                className="w-full h-64 font-mono text-sm border rounded-md p-3 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                value={postJson}
                onChange={(e) => setPostJson(e.target.value)}
                spellCheck={false}
              />
                </>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  className="px-3 py-2 text-sm border rounded-md hover:bg-gray-50"
                  onClick={() => setShowPostModal(false)}
                >Cancelar</button>
                <button
                  className="px-3 py-2 text-sm rounded-md bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                  onClick={enviarPostPersonalizado}
                  disabled={processando}
                >Enviar</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Seleção de Empresas */}
      {modalEmpresasOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full mx-4 max-h-[80vh] flex flex-col">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">Selecionar Empresas</h3>
              <button
                onClick={() => setModalEmpresasOpen(false)}
                className="text-gray-500 hover:text-gray-700"
              >
                ✕
              </button>
            </div>
            
            <div className="p-4 border-b flex items-center gap-3">
              <button
                onClick={() => salvarSelecaoLocal(empresasSbx.map(e => e.empresaId))}
                className="px-3 py-1 bg-blue-100 text-blue-700 text-sm rounded hover:bg-blue-200"
              >
                Selecionar todas
              </button>
              <button
                onClick={() => salvarSelecaoLocal([])}
                className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded hover:bg-gray-200"
              >
                Limpar seleção
              </button>
              <span className="text-sm text-gray-600 ml-auto">
                {selectedEmpresaIds.length} de {empresasSbx.length} selecionadas
              </span>
            </div>
            
            <div className="flex-1 overflow-auto p-4">
              {empresasLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                  <span className="ml-2 text-gray-600">Carregando empresas...</span>
                </div>
              ) : empresasError ? (
                <div className="text-red-700 text-sm">{empresasError}</div>
              ) : (
                <div className="space-y-2">
                  {empresasSbx.map((e) => {
                    const checked = selectedEmpresaIds.includes(e.empresaId);
                    return (
                      <label
                        key={e.empresaId}
                        className="flex items-center gap-3 p-3 border rounded hover:bg-gray-50 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(ev) => {
                            const novo = ev.target.checked
                              ? Array.from(new Set([...selectedEmpresaIds, e.empresaId]))
                              : selectedEmpresaIds.filter(id => id !== e.empresaId);
                            salvarSelecaoLocal(novo);
                          }}
                          className="w-4 h-4"
                        />
                        <div className="flex-1">
                          <div className="font-medium text-gray-900">{e.descricao}</div>
                          <div className="text-xs text-gray-500">CIA: {e.codigoCIA} | ID: {e.empresaId}</div>
                        </div>
                        {checked && <CheckCircle className="w-5 h-5 text-blue-600" />}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
            
            <div className="p-4 border-t flex justify-end gap-3">
              <button
                onClick={() => setModalEmpresasOpen(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                Cancelar
              </button>
              <button
                onClick={confirmarSelecaoEmpresas}
                disabled={!selectedEmpresaIds.length}
                className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
              >
                Confirmar ({selectedEmpresaIds.length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Visualização de JSON */}
      {modalJsonOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-4xl w-full mx-4 max-h-[90vh] flex flex-col">
            <div className="p-4 border-b flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900">JSON do Plano de Contas</h3>
              <button
                onClick={() => setModalJsonOpen(false)}
                className="text-gray-500 hover:text-gray-700 text-2xl"
              >
                ✕
              </button>
            </div>
            
            <div className="p-4 border-b flex items-center gap-3">
              <button
                onClick={() => {
                  navigator.clipboard.writeText(jsonParaVisualizar);
                  alert('JSON copiado para área de transferência!');
                }}
                className="px-3 py-2 bg-blue-600 text-white text-sm rounded hover:bg-blue-700"
              >
                📋 Copiar JSON
              </button>
              <button
                onClick={() => {
                  const blob = new Blob([jsonParaVisualizar], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `plano-contas-${new Date().getTime()}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                className="px-3 py-2 bg-green-600 text-white text-sm rounded hover:bg-green-700"
              >
                💾 Download JSON
              </button>
              <span className="text-sm text-gray-600 ml-auto">
                {JSON.parse(jsonParaVisualizar).length} registros
              </span>
            </div>
            
            <div className="flex-1 overflow-auto p-4 bg-gray-50">
              <pre className="text-xs font-mono text-gray-800 whitespace-pre-wrap">
                {jsonParaVisualizar}
              </pre>
            </div>
            
            <div className="p-4 border-t flex justify-end gap-3">
              <button
                onClick={() => setModalJsonOpen(false)}
                className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
