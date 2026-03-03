import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Search, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';
import { collection, query, getDocs } from 'firebase/firestore';
import { db } from '../firebase';

interface Cliente {
  id: string;
  nome: string;
  empresa?: string;
}

interface Grupo {
  id: string;
  clientes?: string[];
  [key: string]: any;
}

export const ClientDropdown: React.FC = () => {
  const { user, isAdmin, clienteSelecionado, setClienteSelecionado } = useAuth();
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [filteredClientes, setFilteredClientes] = useState<Cliente[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    carregarClientes();
  }, [user, isAdmin]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const carregarClientes = async () => {
    try {
      setLoading(true);
      const clientesCollection = collection(db, 'clientes');
      const gruposCollection = collection(db, 'grupos');
      
      const [clientesSnapshot, gruposSnapshot] = await Promise.all([
        getDocs(query(clientesCollection)),
        getDocs(query(gruposCollection))
      ]);
      
      let clientesList: Cliente[] = [];
      
      if (isAdmin) {
        // Admin vê todos os clientes
        clientesList = clientesSnapshot.docs.map(doc => ({
          id: doc.id,
          nome: doc.data().nome || 'Sem nome',
          empresa: doc.data().empresa
        }));
        
        console.log('🔵 ClientDropdown (Admin) - Total clientes:', clientesList.length);
      } else if (user?.grupos && user.grupos.length > 0) {
        // Usuário comum: pegar clientes dos seus grupos
        const gruposDoUsuario = gruposSnapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as Grupo))
          .filter(grupo => user.grupos.includes(grupo.id));
        
        // Consolidar IDs de clientes de todos os grupos do usuário
        const clientesPermitidosIds = new Set<string>();
        gruposDoUsuario.forEach(grupo => {
          const clientesDoGrupo = grupo.clientes || [];
          clientesDoGrupo.forEach((clienteId: string) => {
            clientesPermitidosIds.add(clienteId);
          });
        });
        
        // Filtrar apenas os clientes que estão nos grupos do usuário
        clientesList = clientesSnapshot.docs
          .map(doc => ({
            id: doc.id,
            nome: doc.data().nome || 'Sem nome',
            empresa: doc.data().empresa
          }))
          .filter(cliente => clientesPermitidosIds.has(cliente.id));
        
        console.log('🟢 ClientDropdown (Usuário) - Grupos do usuário:', user.grupos);
        console.log('🟢 ClientDropdown (Usuário) - Clientes permitidos:', Array.from(clientesPermitidosIds));
        console.log('🟢 ClientDropdown (Usuário) - Total clientes acessíveis:', clientesList.length);
      }
      
      setClientes(clientesList);
      setFilteredClientes(clientesList);
    } catch (error) {
      console.error('Erro ao carregar clientes:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (term: string) => {
    setSearchTerm(term);
    const filtered = clientes.filter(cliente =>
      cliente.nome.toLowerCase().includes(term.toLowerCase())
    );
    setFilteredClientes(filtered);
  };

  const handleSelectCliente = (clienteId: string) => {
    setClienteSelecionado(clienteId);
    setIsOpen(false);
    setSearchTerm('');
  };

  const handleClearSelection = () => {
    setClienteSelecionado(null);
    setIsOpen(false);
    setSearchTerm('');
  };

  const clienteSelecionadoNome = clientes.find(c => c.id === clienteSelecionado)?.nome;

  return (
    <div ref={dropdownRef} className="relative w-full max-w-xs">
      <div className="mb-2">
        <label className="text-xs font-bold text-gray-600 uppercase tracking-wide">Selecione um Cliente</label>
      </div>
      <AnimatePresence>
        {!clienteSelecionado && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            className="mb-4 px-6 py-4 bg-gradient-to-r from-yellow-50 to-orange-50 border-2 border-yellow-400 rounded-xl shadow-lg"
          >
            <div className="flex items-center gap-3">
              <AlertCircle className="w-6 h-6 text-yellow-600 flex-shrink-0 animate-pulse" />
              <div>
                <p className="text-base font-bold text-yellow-900">Selecione um cliente!</p>
                <p className="text-sm text-yellow-700 mt-1">Você precisa escolher um cliente para continuar.</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <div className="pt-2">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-5 py-4 bg-gradient-to-r from-blue-50 to-indigo-50 border-2 border-blue-400 rounded-xl hover:from-blue-100 hover:to-indigo-100 hover:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:border-transparent transition-all text-left shadow-md hover:shadow-lg group"
      >
        <span className="text-base font-semibold text-gray-800 truncate flex items-center gap-3">
          {clienteSelecionadoNome ? (
            <>
              <span className="inline-flex items-center justify-center w-3 h-3 bg-gradient-to-r from-blue-600 to-indigo-600 rounded-full animate-pulse"></span>
              <span className="text-blue-700 font-bold">{clienteSelecionadoNome}</span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center justify-center w-3 h-3 bg-gray-400 rounded-full"></span>
              <span className="text-gray-600">Selecionar cliente</span>
            </>
          )}
        </span>
        <ChevronDown 
          className={`w-5 h-5 text-blue-600 transition-transform flex-shrink-0 group-hover:text-blue-700 ${isOpen ? 'rotate-180' : ''}`}
        />
      </button>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-3 bg-white border-2 border-blue-400 rounded-xl shadow-2xl z-50">
          <div className="p-4 border-b-2 border-blue-100 bg-gradient-to-r from-blue-50 to-indigo-50">
            <div className="relative">
              <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 w-5 h-5 text-blue-400" />
              <input
                type="text"
                placeholder="Buscar cliente..."
                value={searchTerm}
                onChange={(e) => handleSearch(e.target.value)}
                className="w-full pl-12 pr-4 py-3 border-2 border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm font-medium focus:outline-none transition-all"
                autoFocus
              />
            </div>
          </div>

          <div className="max-h-72 overflow-auto">
            {loading ? (
              <div className="text-center text-gray-500 py-6 text-sm">Carregando...</div>
            ) : filteredClientes.length === 0 ? (
              <div className="text-center text-gray-500 py-6 text-sm">Nenhum cliente encontrado</div>
            ) : (
              <div className="py-2">
                {filteredClientes.map((cliente, index) => (
                  <button
                    key={cliente.id}
                    onClick={() => handleSelectCliente(cliente.id)}
                    className={`w-full text-left px-4 py-3 text-base transition-all border-l-4 font-medium ${
                      clienteSelecionado === cliente.id
                        ? 'bg-gradient-to-r from-blue-100 to-indigo-100 text-blue-900 font-bold border-l-blue-600 shadow-inner'
                        : 'text-gray-700 hover:bg-gray-50 border-l-transparent hover:border-l-blue-300'
                    } ${index > 0 ? 'border-t border-gray-100' : ''}`}
                  >
                    <div className="font-bold text-base">{cliente.nome}</div>
                    {cliente.empresa && (
                      <div className="text-xs text-gray-600 mt-1 font-medium">{cliente.empresa}</div>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {clienteSelecionado && (
            <div className="border-t-2 border-blue-100 p-3 bg-gradient-to-r from-blue-50 to-indigo-50">
              <button
                onClick={handleClearSelection}
                className="w-full text-center text-sm font-bold text-blue-600 hover:text-blue-800 hover:bg-white py-2 rounded-lg transition-all border-2 border-blue-200 hover:border-blue-400"
              >
                ✕ Limpar seleção
              </button>
            </div>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
