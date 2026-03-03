import { useState, useEffect } from 'react';
import { db } from '../firebase';
import { collection, getDocs, addDoc, doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../contexts/AuthContext';

interface Grupo {
  id: string;
  nome: string;
  cnpjs: string[];
}

interface Col {
  id: string;
  label: string;
}

export default function ImportarCargaJDMS() {
  const { user, isAdmin } = useAuth();
  const [processando, setProcessando] = useState(false);
  const [resultado, setResultado] = useState<{ sucesso: number; erro: number; mensagens: string[] } | null>(null);
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [grupoSelecionado, setGrupoSelecionado] = useState<string>('');
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [colunas, setColunas] = useState<Col[]>([]);

  useEffect(() => {
    carregarGrupos();
    carregarColunas();
  }, []);

  async function carregarGrupos() {
    const gruposSnapshot = await getDocs(collection(db, 'grupos'));
    const todosGrupos = gruposSnapshot.docs.map(d => ({ 
      id: d.id, 
      ...(d.data() as any) 
    })) as Grupo[];
    
    // Admin vê todos; usuário normal vê apenas os seus
    const gruposFiltrados = isAdmin 
      ? todosGrupos 
      : todosGrupos.filter(g => user?.grupos.includes(g.id));
    
    setGrupos(gruposFiltrados);
    
    // Seleciona primeiro grupo por padrão
    if (gruposFiltrados.length > 0) {
      setGrupoSelecionado(gruposFiltrados[0].id);
    }
  }

  async function carregarColunas() {
    // Carregar configuração de colunas
    const cfgRef = doc(db, "acessos_config", "config");
    const cfgSnap = await getDoc(cfgRef);
    
    if (cfgSnap.exists()) {
      const columns = (cfgSnap.data() as any).columns as Col[];
      setColunas(columns || []);
    }
  }

  function encontrarColunaId(labelCSV: string): string | null {
    // Mapear labels do CSV para IDs de coluna configurados
    const mapeamento: Record<string, string[]> = {
      'Cliente': ['cliente', 'Cliente', 'Nome Cliente'],
      'User Implementador': ['user implementador', 'User Implementador', 'Implementador'],
      'Fase': ['fase', 'Fase'],
      'ERP': ['erp', 'ERP', 'Sistema ERP'],
      'User Portal': ['user portal', 'User Portal', 'Usuário Portal'],
      'Senha Portal': ['senha portal', 'Senha Portal', 'Password Portal'],
      'User ERP': ['user erp', 'User ERP', 'Usuário ERP'],
      'Senha ERP': ['senha erp', 'Senha ERP', 'Password ERP'],
      'Parceiro': ['parceiro', 'Parceiro']
    };
    
    // Procurar coluna que corresponda ao label do CSV
    for (const [csvLabel, possiveisLabels] of Object.entries(mapeamento)) {
      if (labelCSV === csvLabel || possiveisLabels.includes(labelCSV)) {
        // Encontrar coluna configurada com label similar
        const coluna = colunas.find(c => 
          possiveisLabels.some(pl => 
            c.label.toLowerCase() === pl.toLowerCase()
          )
        );
        if (coluna) return coluna.id;
      }
    }
    
    // Se não encontrar mapeamento, tentar match direto
    const coluna = colunas.find(c => 
      c.label.toLowerCase() === labelCSV.toLowerCase()
    );
    return coluna ? coluna.id : null;
  }

  function handleArquivoChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      setArquivo(file);
      setResultado(null);
      
      // Ler arquivo para preview
      const reader = new FileReader();
      reader.onload = (event) => {
        const texto = event.target?.result as string;
        setPreview(texto);
      };
      reader.readAsText(file, 'UTF-8');
    }
  }

  function parseCSV(csv: string) {
    const linhas = csv.split('\n').filter(l => l.trim());
    
    if (linhas.length === 0) {
      throw new Error('Arquivo CSV vazio');
    }
    
    const cabecalhos = linhas[0].split(';').map(h => h.trim());
    
    const registros = [];
    
    for (let i = 1; i < linhas.length; i++) {
      const valores = linhas[i].split(';');
      
      // Pular linhas vazias
      if (!valores[0] || !valores[0].trim()) {
        continue;
      }
      
      const registro: Record<string, string> = {};
      cabecalhos.forEach((cabecalho, idx) => {
        registro[cabecalho] = valores[idx] ? valores[idx].trim() : '';
      });
      
      registros.push(registro);
    }
    
    return registros;
  }

  async function importar() {
    if (!arquivo) {
      alert('Selecione um arquivo CSV primeiro');
      return;
    }
    
    if (!grupoSelecionado) {
      alert('Selecione um grupo de destino');
      return;
    }

    if (colunas.length === 0) {
      alert('Nenhuma coluna configurada. Configure as colunas primeiro em Acessos de Clientes.');
      return;
    }

    setProcessando(true);
    setResultado(null);
    
    const mensagens: string[] = [];
    let sucesso = 0;
    let erro = 0;
    
    try {
      // 1. Buscar grupo selecionado
      mensagens.push(`🔍 Grupo selecionado: ${grupos.find(g => g.id === grupoSelecionado)?.nome}`);
      mensagens.push(`📋 Colunas configuradas: ${colunas.length}`);
      
      // 2. Parsear CSV
      const registros = parseCSV(preview);
      mensagens.push(`✓ ${registros.length} registros encontrados no CSV`);
      mensagens.push('');
      mensagens.push('Importando...');
      
      // 3. Importar cada registro
      for (const registro of registros) {
        try {
          // Criar objeto de dados mapeando para IDs de coluna
          const dados: any = {
            grupoId: grupoSelecionado,
            cnpj: '',
            criadoEm: new Date()
          };
          
          // Mapear cada campo do CSV para o ID de coluna correto
          for (const [csvLabel, valor] of Object.entries(registro)) {
            const colunaId = encontrarColunaId(csvLabel);
            if (colunaId) {
              dados[colunaId] = valor || '';
            } else {
              // Se não encontrar coluna, tentar usar o label diretamente
              dados[csvLabel] = valor || '';
            }
          }
          
          await addDoc(collection(db, 'acessos_clientes'), dados);
          mensagens.push(`✓ ${registro.Cliente || registro.cliente || 'Cliente sem nome'}`);
          sucesso++;
          
        } catch (err: any) {
          mensagens.push(`✗ Erro ao importar ${registro.Cliente || 'registro'}: ${err.message}`);
          erro++;
        }
      }
      
      mensagens.push('');
      mensagens.push('===================================');
      mensagens.push(`Importação concluída!`);
      mensagens.push(`✓ Sucesso: ${sucesso}`);
      mensagens.push(`✗ Erros: ${erro}`);
      mensagens.push('===================================');
      
      setResultado({ sucesso, erro, mensagens });
      
    } catch (err: any) {
      mensagens.push('');
      mensagens.push(`✗ Erro: ${err.message}`);
      setResultado({ sucesso, erro, mensagens });
    } finally {
      setProcessando(false);
    }
  }

  return (
    <div className="w-full min-h-screen bg-gray-50 p-6">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white rounded-lg shadow p-6">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">
            Importar Acessos de Clientes
          </h1>
          
          <div className="mb-6">
            <p className="text-gray-600 mb-2">
              Faça upload de um arquivo <strong>CSV</strong> com os acessos dos clientes.
            </p>
            <p className="text-sm text-blue-600 mb-4">
              ℹ️ Formato esperado: <code className="bg-gray-100 px-2 py-1 rounded text-xs">Cliente;User Implementador;Fase;ERP;User Portal;Senha Portal;User ERP;Senha ERP;Parceiro</code>
            </p>
            
            {/* Seleção de Grupo */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Grupo de Destino:
              </label>
              <select
                value={grupoSelecionado}
                onChange={(e) => setGrupoSelecionado(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="">Selecione um grupo...</option>
                {grupos.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.nome} ({g.cnpjs.length} CNPJs)
                  </option>
                ))}
              </select>
            </div>
            
            {/* Upload de Arquivo */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Selecione o arquivo CSV:
              </label>
              <input
                type="file"
                accept=".csv"
                onChange={handleArquivoChange}
                className="w-full border border-gray-300 rounded-lg px-4 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
            </div>
            
            {arquivo && (
              <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                <p className="text-sm text-green-800">
                  ✓ Arquivo carregado: <strong>{arquivo.name}</strong> ({Math.round(arquivo.size / 1024)} KB)
                </p>
              </div>
            )}
          </div>
          
          <button
            onClick={importar}
            disabled={processando || !arquivo || !grupoSelecionado}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed font-medium"
          >
            {processando ? 'Importando...' : 'Iniciar Importação'}
          </button>
          
          {resultado && (
            <div className="mt-6">
              <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
                <h3 className="font-semibold text-gray-900 mb-3">Resultado da Importação</h3>
                <div className="space-y-1 max-h-96 overflow-y-auto">
                  {resultado.mensagens.map((msg, idx) => (
                    <div 
                      key={idx} 
                      className={`text-sm font-mono ${
                        msg.startsWith('✓') ? 'text-green-600' :
                        msg.startsWith('✗') ? 'text-red-600' :
                        msg.startsWith('🔍') || msg.startsWith('ℹ️') ? 'text-blue-600' :
                        'text-gray-700'
                      }`}
                    >
                      {msg}
                    </div>
                  ))}
                </div>
                
                {resultado.sucesso > 0 && (
                  <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-green-800 font-medium">
                      ✓ {resultado.sucesso} clientes importados com sucesso!
                    </p>
                    <a 
                      href="/#/acessos" 
                      className="text-sm text-blue-600 hover:text-blue-800 underline mt-2 inline-block"
                    >
                      ← Voltar para Acessos de Clientes
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
