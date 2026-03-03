import { useState } from "react";
import { LogIn, KeyRound, Mail, Copy, Check } from "lucide-react";
import { useAuth } from "../contexts/AuthContext";

interface Props {
  onLoginSuccess: () => void;
}

export default function Login({ onLoginSuccess }: Props) {
  const { login, initiatePasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [loading, setLoading] = useState(false);
  const [resetInfo, setResetInfo] = useState<string>("");
  const [resetToken, setResetToken] = useState<string>("");
  const [copiado, setCopiado] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    setLoading(true);

    try {
      await login(email, senha);
      onLoginSuccess();
    } catch (err: any) {
      console.error("Erro no login:", err);
      
      // Mensagens de erro amigáveis
      const msg = err?.message;
      if (msg === "user-not-found") setErro("Usuário não encontrado. Contate o administrador.");
      else if (msg === "invalid-password") setErro("Email ou senha incorretos.");
      else setErro("Ocorreu um erro. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 via-indigo-900 to-blue-900 px-4">
      <div className="max-w-md w-full bg-white/10 backdrop-blur rounded-2xl shadow-2xl p-8 border border-white/20">
        {/* Logo/Header */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-indigo-500 to-blue-600 rounded-2xl shadow-lg mb-4">
            <LogIn className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">Painel de Projetos</h1>
          <p className="text-indigo-100 mt-2">Acesse com segurança</p>
        </div>



        {/* Formulário */}
        <form onSubmit={handleSubmit} className="space-y-6">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-white mb-2">
              Email
            </label>
            <input
              id="email"
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 border border-indigo-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors bg-white"
              placeholder="adm.projetos"
              required
              autoFocus
              readOnly={false}
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
            />
          </div>

          <div>
            <label htmlFor="senha" className="block text-sm font-medium text-white mb-2">
              Senha
            </label>
            <input
              id="senha"
              type="password"
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              className="w-full px-4 py-3 border border-indigo-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-colors bg-white"
              placeholder="••••••••"
              required
              readOnly={false}
              style={{ userSelect: 'text', WebkitUserSelect: 'text' }}
            />
          </div>

          {erro && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="text-sm text-red-600">{erro}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium py-3 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {loading ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                <span>Entrando...</span>
              </>
            ) : (
              <>
                <LogIn className="w-5 h-5" />
                <span>Entrar</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              setErro("");
              setResetInfo("");
              setResetToken("");
              try {
                const normalizedEmail = (email || "").toLowerCase().trim();
                const token = await initiatePasswordReset(normalizedEmail);
                // Armazenar email para validação posterior no reset
                localStorage.setItem("resetUserEmail", normalizedEmail);
                setResetToken(token);
                setResetInfo(`✅ Link de reset gerado! Clique no botão abaixo para resetar ou copie o link.`);
                console.log(`🔗 Link de reset: https://painel-projeto-tco.web.app/reset/${token}`);
              } catch (err: any) {
                const msg = err?.message;
                if (msg === "user-not-found") setErro("Usuário não encontrado.");
                else setErro("Não foi possível iniciar o reset.");
              }
            }}
            className="mt-3 w-full bg-amber-500 hover:bg-amber-600 text-white font-medium py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
          >
            <Mail className="w-4 h-4" />
            Esqueci minha senha
          </button>

          {resetInfo && resetToken && (
            <div className="mt-3 bg-green-50 border border-green-200 rounded-lg p-4 space-y-3">
              <p className="text-sm text-green-700 font-medium">{resetInfo}</p>
              
              {/* Link clicável */}
              <a
                href={`/reset/${resetToken}`}
                className="block w-full bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 px-4 rounded-lg transition-colors text-center text-sm"
              >
                🔗 Ir para Resetar Senha
              </a>
              
              {/* Botão copiar link */}
              <button
                type="button"
                onClick={() => {
                  const link = `https://painel-projeto-tco.web.app/reset/${resetToken}`;
                  navigator.clipboard.writeText(link);
                  setCopiado(true);
                  setTimeout(() => setCopiado(false), 2000);
                }}
                className="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2 text-sm"
              >
                {copiado ? (
                  <>
                    <Check className="w-4 h-4" />
                    Copiado!
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    Copiar Link
                  </>
                )}
              </button>
            </div>
          )}

          {resetInfo && !resetToken && (
            <div className="mt-3 bg-green-50 border border-green-200 rounded-lg p-3">
              <p className="text-sm text-green-700">{resetInfo}</p>
            </div>
          )}
        </form>

        {/* Rodapé */}
        <div className="mt-6 text-center text-sm text-indigo-100">
          <p>Contate o administrador para obter acesso</p>
        </div>
      </div>
    </div>
  );
}
