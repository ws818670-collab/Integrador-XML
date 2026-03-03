import React from 'react';
import { EmptyState } from './EmptyState';

interface OnboardingProps {
  onCredentialsClick: () => void;
  onClientsClick: () => void;
}

export function Onboarding({ onCredentialsClick, onClientsClick }: OnboardingProps) {
  return (
    <div
      style={{
        background: 'linear-gradient(135deg, #f0f9ff 0%, #f8fafc 100%)',
        borderRadius: '12px',
        padding: '40px 24px',
        marginBottom: '32px',
        border: '2px solid #dbeafe'
      }}
    >
      <div style={{ textAlign: 'center', maxWidth: '600px', margin: '0 auto' }}>
        <div style={{ fontSize: '48px', marginBottom: '16px' }}>👋</div>
        <h2 style={{ fontSize: '24px', fontWeight: '700', color: '#0f172a', margin: '0 0 8px 0' }}>
          Bem-vindo ao Sistema de Integração Fiscal!
        </h2>
        <p style={{ color: '#64748b', fontSize: '15px', margin: '0 0 24px 0', lineHeight: '1.6' }}>
          Para começar a processar seus documentos fiscais (NF-e e CT-e) com a plataforma Avalara Tax Compliance, siga os passos abaixo:
        </p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '16px',
          marginBottom: '24px'
        }}>
          {/* Step 1 */}
          <div style={{
            background: 'white',
            padding: '16px',
            borderRadius: '8px',
            border: '2px solid #3b82f6',
            textAlign: 'left'
          }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              backgroundColor: '#3b82f6',
              color: 'white',
              borderRadius: '50%',
              fontWeight: '700',
              marginBottom: '8px'
            }}>
              1
            </div>
            <h3 style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', margin: '0 0 4px 0' }}>
              Selecione um Cliente
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
              Use o seletor na barra lateral ou clique abaixo
            </p>
          </div>

          {/* Step 2 */}
          <div style={{
            background: 'white',
            padding: '16px',
            borderRadius: '8px',
            border: '2px solid #8b5cf6',
            textAlign: 'left'
          }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              backgroundColor: '#8b5cf6',
              color: 'white',
              borderRadius: '50%',
              fontWeight: '700',
              marginBottom: '8px'
            }}>
              2
            </div>
            <h3 style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', margin: '0 0 4px 0' }}>
              Configure Credenciais
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
              Insira Client ID e Secret Avalara
            </p>
          </div>

          {/* Step 3 */}
          <div style={{
            background: 'white',
            padding: '16px',
            borderRadius: '8px',
            border: '2px solid #ec4899',
            textAlign: 'left'
          }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              backgroundColor: '#ec4899',
              color: 'white',
              borderRadius: '50%',
              fontWeight: '700',
              marginBottom: '8px'
            }}>
              3
            </div>
            <h3 style={{ fontSize: '14px', fontWeight: '600', color: '#0f172a', margin: '0 0 4px 0' }}>
              Upload e Processe
            </h3>
            <p style={{ fontSize: '13px', color: '#64748b', margin: 0 }}>
              Selecione XMLs e execute
            </p>
          </div>
        </div>

        <div style={{
          display: 'flex',
          gap: '12px',
          justifyContent: 'center',
          flexWrap: 'wrap'
        }}>
          <button
            onClick={onClientsClick}
            style={{
              padding: '12px 24px',
              background: 'linear-gradient(135deg, #3b82f6 0%, #2563eb 100%)',
              color: 'white',
              border: 'none',
              borderRadius: '6px',
              fontWeight: '600',
              cursor: 'pointer',
              fontSize: '14px',
              transition: 'all 0.3s ease',
              boxShadow: '0 4px 12px rgba(59, 130, 246, 0.3)'
            }}
          >
            👥 Selecionar Cliente
          </button>
          <button
            onClick={onCredentialsClick}
            style={{
              padding: '12px 24px',
              background: 'white',
              color: '#3b82f6',
              border: '2px solid #3b82f6',
              borderRadius: '6px',
              fontWeight: '600',
              cursor: 'pointer',
              fontSize: '14px',
              transition: 'all 0.3s ease'
            }}
          >
            🔐 Configurar Credenciais
          </button>
        </div>

        <div style={{
          marginTop: '24px',
          padding: '12px 16px',
          backgroundColor: '#fef3c7',
          border: '1px solid #fcd34d',
          borderRadius: '6px'
        }}>
          <p style={{ fontSize: '13px', color: '#92400e', margin: 0 }}>
            💡 <strong>Dica:</strong> Você precisa selecionar um cliente e configurar suas credenciais antes de poder fazer upload de arquivos.
          </p>
        </div>
      </div>
    </div>
  );
}
