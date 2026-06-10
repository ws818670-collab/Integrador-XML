/**
 * Página de Login
 * Arquivo: hosting/src/components/Login.tsx
 */

import { useState } from 'react';
import { loginUser } from '../services/authService';
import type { UserProfile } from '../types/auth';
import '../styles/login.css';

interface LoginProps {
  onLoginSuccess: (user: { email: string; profile: UserProfile }) => void;
}

export function Login({ onLoginSuccess }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const { user, profile } = await loginUser(email, password);
      onLoginSuccess({ email: user.email || email, profile });
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Erro ao fazer login';
      setError(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-ambient" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
      </div>

      <div className="login-box">
        <div className="login-header">
          <span className="login-eyebrow">Integrador Fiscal</span>
          <h1>Sistema de Gestão NFe/CTe</h1>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="seu.email@exemplo.com"
              required
              disabled={isLoading}
              className="form-input"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Senha</label>
            <div className="password-input-group">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                required
                disabled={isLoading}
                className="form-input"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="show-password-btn"
                disabled={isLoading}
                title={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
              >
                {showPassword ? '👁️' : '👁️‍🗨️'}
              </button>
            </div>
          </div>

          {error && (
            <div className="error-message">
              <span>⚠️</span>
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading || !email || !password}
            className="login-button"
          >
            {isLoading ? 'Carregando...' : 'Entrar'}
          </button>
        </form>

        <div className="login-trust-points" aria-hidden="true">
          <span>Processamento orientado por status</span>
          <span>Validação XML e modelo em tempo real</span>
          <span>Rastreabilidade completa por cliente</span>
        </div>
      </div>
    </div>
  );
}
