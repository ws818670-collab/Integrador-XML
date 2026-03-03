#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Script para gerar apresentação PowerPoint do projeto Integrador Fiscal NFe/CTe
Usando python-pptx para criar PPTX profissional
"""

from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.enum.text import PP_ALIGN
from pptx.dml.color import RGBColor

# Cores do tema
COR_PRIMARIA = RGBColor(0, 102, 204)      # Azul
COR_SECUNDARIA = RGBColor(34, 139, 34)    # Verde
COR_FUNDO = RGBColor(245, 245, 245)       # Cinza claro
COR_TEXTO = RGBColor(51, 51, 51)          # Cinza escuro
COR_DESTAQUE = RGBColor(220, 20, 60)      # Vermelho/Coral

def criar_apresentacao():
    """Cria a apresentação PowerPoint"""
    
    prs = Presentation()
    prs.slide_width = Inches(10)
    prs.slide_height = Inches(7.5)
    
    # Slide 1 - Capa
    slide = prs.slides.add_slide(prs.slide_layouts[6])  # Blank layout
    background = slide.background
    fill = background.fill
    fill.solid()
    fill.fore_color.rgb = COR_PRIMARIA
    
    # Título
    txBox = slide.shapes.add_textbox(Inches(0.5), Inches(2.5), Inches(9), Inches(1.5))
    tf = txBox.text_frame
    tf.text = "Integrador Fiscal NFe/CTe"
    p = tf.paragraphs[0]
    p.font.size = Pt(60)
    p.font.bold = True
    p.font.color.rgb = RGBColor(255, 255, 255)
    p.alignment = PP_ALIGN.CENTER
    
    # Subtítulo
    txBox = slide.shapes.add_textbox(Inches(0.5), Inches(4), Inches(9), Inches(1))
    tf = txBox.text_frame
    tf.text = "Sistema de Integração com Avalara Tax Compliance"
    p = tf.paragraphs[0]
    p.font.size = Pt(28)
    p.font.color.rgb = RGBColor(255, 255, 255)
    p.alignment = PP_ALIGN.CENTER
    
    # Status
    txBox = slide.shapes.add_textbox(Inches(0.5), Inches(5.3), Inches(9), Inches(0.8))
    tf = txBox.text_frame
    tf.text = "✅ MVP Completo - Pronto para Deploy"
    p = tf.paragraphs[0]
    p.font.size = Pt(20)
    p.font.color.rgb = COR_SECUNDARIA
    p.alignment = PP_ALIGN.CENTER
    
    # Data
    txBox = slide.shapes.add_textbox(Inches(0.5), Inches(6.8), Inches(9), Inches(0.5))
    tf = txBox.text_frame
    tf.text = "Janeiro 2026"
    p = tf.paragraphs[0]
    p.font.size = Pt(14)
    p.font.color.rgb = RGBColor(200, 200, 200)
    p.alignment = PP_ALIGN.CENTER
    
    # Slide 2 - Visão Geral
    add_titulo_conteudo(prs, "O Que É o Integrador Fiscal?", [
        ("Solução de integração automática", "de documentos fiscais eletrônicos"),
        ("Conecta", "XML de NFe/CTe com a plataforma Avalara"),
        ("Processa", "automaticamente ou sob demanda"),
        ("Monitora", "e registra todas as integrações"),
    ])
    
    # Slide 3 - Benefícios
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Benefícios Principais")
    
    beneficios = [
        "✅ Redução de tempo manual",
        "✅ Rastreabilidade completa",
        "✅ Conformidade fiscal automatizada",
        "✅ Interface amigável",
        "✅ Escalabilidade",
    ]
    
    y = 1.5
    for beneficio in beneficios:
        txBox = slide.shapes.add_textbox(Inches(1), Inches(y), Inches(8), Inches(0.6))
        tf = txBox.text_frame
        tf.text = beneficio
        p = tf.paragraphs[0]
        p.font.size = Pt(24)
        p.font.color.rgb = COR_PRIMARIA
        y += 0.9
    
    # Slide 4 - Escopo
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Escopo de Atendimento")
    
    # Documentos suportados
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(1.4), Inches(9), Inches(0.5))
    tf = txBox.text_frame
    tf.text = "Documentos Suportados:"
    p = tf.paragraphs[0]
    p.font.size = Pt(20)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    docs = ["📄 NFe Modelo 55 - Nota Fiscal de Produto",
            "📄 NFe Modelo 57 - Conhecimento de Transporte (CTe)"]
    y = 1.95
    for doc in docs:
        txBox = slide.shapes.add_textbox(Inches(1.5), Inches(y), Inches(8), Inches(0.5))
        tf = txBox.text_frame
        tf.text = doc
        p = tf.paragraphs[0]
        p.font.size = Pt(18)
        p.font.color.rgb = COR_TEXTO
        y += 0.6
    
    # Funcionalidades
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(3.3), Inches(9), Inches(0.5))
    tf = txBox.text_frame
    tf.text = "Funcionalidades Incluídas:"
    p = tf.paragraphs[0]
    p.font.size = Pt(20)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    funcs = [
        "🔄 Processamento Manual via Interface",
        "⏰ Processamento Automático (1h)",
        "🔗 Integração com Avalara (OAuth 2.0)",
        "📊 Monitoramento em Tempo Real"
    ]
    y = 3.95
    for func in funcs:
        txBox = slide.shapes.add_textbox(Inches(1.5), Inches(y), Inches(8), Inches(0.5))
        tf = txBox.text_frame
        tf.text = func
        p = tf.paragraphs[0]
        p.font.size = Pt(17)
        p.font.color.rgb = COR_TEXTO
        y += 0.6
    
    # Slide 5 - Arquitetura
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Arquitetura da Solução")
    
    arch_text = [
        "Interface Web React",
        "↓",
        "Firebase Cloud Functions",
        "↓ ↓",
        "Cloud Storage | Firestore",
        "↓",
        "Avalara Tax Compliance API"
    ]
    
    y = 1.5
    for line in arch_text:
        txBox = slide.shapes.add_textbox(Inches(2), Inches(y), Inches(6), Inches(0.5))
        tf = txBox.text_frame
        tf.text = line
        p = tf.paragraphs[0]
        p.font.size = Pt(16)
        p.alignment = PP_ALIGN.CENTER
        if "Interface" in line or "Functions" in line or "Storage" in line or "Avalara" in line:
            p.font.bold = True
            p.font.color.rgb = COR_PRIMARIA
        else:
            p.font.color.rgb = RGBColor(150, 150, 150)
        y += 0.5
    
    # Slide 6 - Interface do Usuário
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Interface do Usuário - 3 Painéis")
    
    paineis = [
        ("1️⃣ Painel de Credenciais", "Client ID/Secret + Ambiente"),
        ("2️⃣ Painel de Execução", "Modelo + Botão Manual"),
        ("3️⃣ Painel de Logs", "Histórico + Status + Ações"),
    ]
    
    y = 1.6
    for titulo, descricao in paineis:
        txBox = slide.shapes.add_textbox(Inches(1), Inches(y), Inches(8), Inches(0.4))
        tf = txBox.text_frame
        tf.text = titulo
        p = tf.paragraphs[0]
        p.font.size = Pt(18)
        p.font.bold = True
        p.font.color.rgb = COR_PRIMARIA
        
        txBox = slide.shapes.add_textbox(Inches(1.5), Inches(y+0.45), Inches(7.5), Inches(0.4))
        tf = txBox.text_frame
        tf.text = descricao
        p = tf.paragraphs[0]
        p.font.size = Pt(16)
        p.font.color.rgb = COR_TEXTO
        
        y += 1.3
    
    # Slide 7 - Fluxo de Processamento
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Fluxo de Processamento de XML")
    
    passos = [
        "1. Upload/Detecção",
        "2. Validação",
        "3. Conversão (XML → JSON)",
        "4. Integração com Avalara",
        "5. Polling de Status",
        "6. Registro em Firestore"
    ]
    
    y = 1.5
    for i, passo in enumerate(passos):
        cor = COR_PRIMARIA if i % 2 == 0 else COR_SECUNDARIA
        txBox = slide.shapes.add_textbox(Inches(2), Inches(y), Inches(6), Inches(0.5))
        tf = txBox.text_frame
        tf.text = passo
        p = tf.paragraphs[0]
        p.font.size = Pt(18)
        p.font.color.rgb = cor
        p.alignment = PP_ALIGN.LEFT
        y += 0.8
    
    # Slide 8 - Stack Técnico
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Stack Tecnológico")
    
    # Frontend
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(1.4), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "Frontend:"
    p = tf.paragraphs[0]
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    frontend = ["React 18", "TypeScript", "Vite", "TailwindCSS"]
    y = 1.95
    for tech in frontend:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(3.5), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "• " + tech
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        y += 0.5
    
    # Backend
    txBox = slide.shapes.add_textbox(Inches(5.2), Inches(1.4), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "Backend:"
    p = tf.paragraphs[0]
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    backend = ["Node.js 18+", "TypeScript", "Firebase Functions", "Firestore"]
    y = 1.95
    for tech in backend:
        txBox = slide.shapes.add_textbox(Inches(5.6), Inches(y), Inches(3.8), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "• " + tech
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        y += 0.5
    
    # Infraestrutura
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(4.3), Inches(8), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "Infraestrutura & Integrações:"
    p = tf.paragraphs[0]
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    infra = ["☁️ Firebase (Storage + Hosting)", "🔐 OAuth 2.0 (Avalara)", "📊 Firestore (NoSQL)", "🔒 Security Rules"]
    y = 4.85
    for tech in infra:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(7.8), Inches(0.35))
        tf = txBox.text_frame
        tf.text = tech
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        y += 0.45
    
    # Slide 9 - Métricas
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Métricas do MVP")
    
    metricas = [
        ("Linhas de Código", "~2.500"),
        ("Documentação", "~2.000 linhas"),
        ("Cloud Functions", "6 funções"),
        ("Componentes React", "4 componentes"),
        ("Tempo de Build", "< 2 segundos"),
    ]
    
    y = 1.6
    for metrica, valor in metricas:
        txBox = slide.shapes.add_textbox(Inches(1.5), Inches(y), Inches(4.5), Inches(0.4))
        tf = txBox.text_frame
        tf.text = metrica + ":"
        p = tf.paragraphs[0]
        p.font.size = Pt(16)
        p.font.bold = True
        p.font.color.rgb = COR_PRIMARIA
        
        txBox = slide.shapes.add_textbox(Inches(6), Inches(y), Inches(3), Inches(0.4))
        tf = txBox.text_frame
        tf.text = valor
        p = tf.paragraphs[0]
        p.font.size = Pt(16)
        p.font.color.rgb = COR_SECUNDARIA
        
        y += 0.95
    
    # Status final
    txBox = slide.shapes.add_textbox(Inches(1), Inches(6.5), Inches(8), Inches(0.6))
    tf = txBox.text_frame
    tf.text = "✅ MVP Completo e Pronto para Deploy"
    p = tf.paragraphs[0]
    p.font.size = Pt(20)
    p.font.bold = True
    p.font.color.rgb = COR_SECUNDARIA
    p.alignment = PP_ALIGN.CENTER
    
    # Slide 10 - Segurança
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Segurança & Performance")
    
    # Segurança
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(1.4), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "🔒 Segurança:"
    p = tf.paragraphs[0]
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = RGBColor(220, 20, 60)
    
    seg = ["Firestore Rules", "Storage Rules", "Token em Memória", "Autenticação OAuth"]
    y = 1.95
    for s in seg:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(3.5), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "✓ " + s
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        y += 0.5
    
    # Performance
    txBox = slide.shapes.add_textbox(Inches(5.2), Inches(1.4), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "⚡ Performance:"
    p = tf.paragraphs[0]
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    perf = ["Build < 2s", "Token Cache 24h", "Polling Otimizado", "Índices Firestore"]
    y = 1.95
    for p_item in perf:
        txBox = slide.shapes.add_textbox(Inches(5.6), Inches(y), Inches(3.8), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "⚡ " + p_item
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        y += 0.5
    
    # Confiabilidade
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(4.3), Inches(8), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "✅ Confiabilidade:"
    p = tf.paragraphs[0]
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = COR_SECUNDARIA
    
    conf = ["Retry Automático (30x)", "Logging Completo", "Validação de XMLs", "Error Handling Robusto"]
    y = 4.85
    for c in conf:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(7.8), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "✓ " + c
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        y += 0.45
    
    # Slide 11 - Limitações (O que NÃO está incluído)
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Limitações - Fora do Escopo MVP")
    
    limitacoes = [
        "❌ Multi-tenant (múltiplos usuários simultâneos)",
        "❌ Dashboard com gráficos e métricas",
        "❌ Notificações por email",
        "❌ Processamento em lote (batch)",
        "❌ API pública para terceiros",
        "❌ Suporte a outros modelos de NFe",
    ]
    
    y = 1.6
    for limitacao in limitacoes:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(8), Inches(0.5))
        tf = txBox.text_frame
        tf.text = limitacao
        p = tf.paragraphs[0]
        p.font.size = Pt(18)
        p.font.color.rgb = RGBColor(150, 150, 150)
        y += 0.75
    
    # Nota
    txBox = slide.shapes.add_textbox(Inches(1), Inches(6.3), Inches(8), Inches(0.8))
    tf = txBox.text_frame
    tf.word_wrap = True
    tf.text = "💡 Nota: Itens acima são planejados para fases futuras (Phase 2, 3, 4, 5)"
    p = tf.paragraphs[0]
    p.font.size = Pt(14)
    p.font.italic = True
    p.font.color.rgb = COR_PRIMARIA
    
    # Slide 12 - Roadmap
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Roadmap - Próximas Fases")
    
    fases = [
        ("Phase 2 - Automação", "2 semanas", "Scheduler ativo + Email + Relatórios"),
        ("Phase 3 - Robustez", "2 semanas", "Testes + Validações + Error handling"),
        ("Phase 4 - Scale", "2 semanas", "Dashboard + Multi-tenant + Performance"),
        ("Phase 5 - Produção", "1+ semana", "Compliance + Backup + Monitoramento 24/7"),
    ]
    
    y = 1.5
    for fase, tempo, descricao in fases:
        # Fase
        txBox = slide.shapes.add_textbox(Inches(0.8), Inches(y), Inches(9), Inches(0.35))
        tf = txBox.text_frame
        tf.text = fase + " (" + tempo + ")"
        p = tf.paragraphs[0]
        p.font.size = Pt(16)
        p.font.bold = True
        p.font.color.rgb = COR_PRIMARIA
        
        # Descrição
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y+0.35), Inches(8.3), Inches(0.35))
        tf = txBox.text_frame
        tf.text = descricao
        p = tf.paragraphs[0]
        p.font.size = Pt(14)
        p.font.color.rgb = COR_TEXTO
        
        y += 1.3
    
    # Slide 13 - Entregáveis
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Entregáveis do Projeto")
    
    # Código
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(1.3), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "💻 Código:"
    p = tf.paragraphs[0]
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    codigo = ["✅ Backend (Firebase)", "✅ Frontend (React)", "✅ Shared (Types)", "✅ Configurações"]
    y = 1.85
    for c in codigo:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(3.3), Inches(0.35))
        tf = txBox.text_frame
        tf.text = c
        p = tf.paragraphs[0]
        p.font.size = Pt(13)
        p.font.color.rgb = COR_TEXTO
        y += 0.45
    
    # Documentação
    txBox = slide.shapes.add_textbox(Inches(5.2), Inches(1.3), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "📄 Documentação:"
    p = tf.paragraphs[0]
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    docs = ["✅ README", "✅ QUICKSTART", "✅ TECHNICAL", "✅ DATA-STRUCTURE", "✅ EXAMPLE-TEST"]
    y = 1.85
    for d in docs:
        txBox = slide.shapes.add_textbox(Inches(5.6), Inches(y), Inches(3.9), Inches(0.35))
        tf = txBox.text_frame
        tf.text = d
        p = tf.paragraphs[0]
        p.font.size = Pt(13)
        p.font.color.rgb = COR_TEXTO
        y += 0.45
    
    # Infraestrutura
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(4.5), Inches(8.7), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "🏗️ Infraestrutura:"
    p = tf.paragraphs[0]
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    infra = [
        "✅ Firebase Configurado",
        "✅ Security Rules (Firestore + Storage)",
        "✅ Índices Firestore Otimizados",
        "✅ Collections & Schema"
    ]
    y = 5.05
    for i in infra:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(8), Inches(0.35))
        tf = txBox.text_frame
        tf.text = i
        p = tf.paragraphs[0]
        p.font.size = Pt(13)
        p.font.color.rgb = COR_TEXTO
        y += 0.45
    
    # Slide 14 - Requisitos para Deploy
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, "Requisitos para Deploy")
    
    # Contas
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(1.3), Inches(4.5), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "🔑 Contas Necessárias:"
    p = tf.paragraphs[0]
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    contas = ["Conta Google Cloud", "Conta Avalara", "Credenciais Sandbox/Prod"]
    y = 1.85
    for conta in contas:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(3.8), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "✓ " + conta
        p = tf.paragraphs[0]
        p.font.size = Pt(13)
        y += 0.45
    
    # Configuração
    txBox = slide.shapes.add_textbox(Inches(5.3), Inches(1.3), Inches(4), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "⚙️ Configuração:"
    p = tf.paragraphs[0]
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    config = ["Node.js 18+", "Firebase CLI", ".env file"]
    y = 1.85
    for cfg in config:
        txBox = slide.shapes.add_textbox(Inches(5.6), Inches(y), Inches(3.7), Inches(0.35))
        tf = txBox.text_frame
        tf.text = "✓ " + cfg
        p = tf.paragraphs[0]
        p.font.size = Pt(13)
        y += 0.45
    
    # Tempo e custo
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(4.2), Inches(9), Inches(0.4))
    tf = txBox.text_frame
    tf.text = "⏱️ Tempo até Produção: ~25 minutos"
    p = tf.paragraphs[0]
    p.font.size = Pt(16)
    p.font.bold = True
    p.font.color.rgb = COR_SECUNDARIA
    
    detalhes = [
        "npm install (2 min) | Firebase init (5 min) | .env setup (2 min)",
        "Dev local (1 min) | Teste (10 min) | Deploy (5 min)"
    ]
    y = 4.8
    for detalhe in detalhes:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(8.3), Inches(0.45))
        tf = txBox.text_frame
        tf.word_wrap = True
        tf.text = detalhe
        p = tf.paragraphs[0]
        p.font.size = Pt(13)
        p.font.color.rgb = COR_TEXTO
        y += 0.6
    
    # Custos
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(6.2), Inches(9), Inches(0.5))
    tf = txBox.text_frame
    tf.word_wrap = True
    tf.text = "💰 Custos: Firebase pay-as-you-go (grátis até limite) + Avalara (contrato)"
    p = tf.paragraphs[0]
    p.font.size = Pt(14)
    p.font.color.rgb = COR_PRIMARIA
    
    # Slide 15 - Conclusão
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    background = slide.background
    fill = background.fill
    fill.solid()
    fill.fore_color.rgb = COR_PRIMARIA
    
    # Título
    txBox = slide.shapes.add_textbox(Inches(0.5), Inches(2), Inches(9), Inches(1.5))
    tf = txBox.text_frame
    tf.text = "Sistema Pronto para Usar"
    p = tf.paragraphs[0]
    p.font.size = Pt(54)
    p.font.bold = True
    p.font.color.rgb = RGBColor(255, 255, 255)
    p.alignment = PP_ALIGN.CENTER
    
    # Resumo
    resumo = [
        "✅ MVP Completo e Funcional",
        "✅ Interface Intuitiva",
        "✅ Backend Robusto e Escalável",
        "✅ Documentação Completa",
        "✅ Pronto para Deploy"
    ]
    
    y = 3.8
    for item in resumo:
        txBox = slide.shapes.add_textbox(Inches(1.5), Inches(y), Inches(7), Inches(0.45))
        tf = txBox.text_frame
        tf.text = item
        p = tf.paragraphs[0]
        p.font.size = Pt(18)
        p.font.color.rgb = RGBColor(255, 255, 255)
        y += 0.55
    
    # Status final
    txBox = slide.shapes.add_textbox(Inches(0.5), Inches(6.5), Inches(9), Inches(0.8))
    tf = txBox.text_frame
    tf.text = "🚀 Pronto para Entregar Valor desde o Dia 1!"
    p = tf.paragraphs[0]
    p.font.size = Pt(28)
    p.font.bold = True
    p.font.color.rgb = COR_SECUNDARIA
    p.alignment = PP_ALIGN.CENTER
    
    # Salvar
    output_file = "APRESENTACAO-ESCOPO.pptx"
    prs.save(output_file)
    print(f"✅ Apresentação criada com sucesso: {output_file}")
    print(f"📊 Total de {len(prs.slides)} slides gerados")


def add_titulo_conteudo(prs, titulo, itens):
    """Função auxiliar para adicionar slides de título + conteúdo"""
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    add_fundo_branco(slide)
    add_titulo(slide, titulo)
    
    y = 1.5
    for principal, secundario in itens:
        txBox = slide.shapes.add_textbox(Inches(1.2), Inches(y), Inches(8), Inches(0.5))
        tf = txBox.text_frame
        tf.text = "• " + principal
        p = tf.paragraphs[0]
        p.font.size = Pt(20)
        p.font.bold = True
        p.font.color.rgb = COR_PRIMARIA
        
        txBox = slide.shapes.add_textbox(Inches(1.5), Inches(y+0.45), Inches(7.7), Inches(0.4))
        tf = txBox.text_frame
        tf.text = secundario
        p = tf.paragraphs[0]
        p.font.size = Pt(16)
        p.font.color.rgb = COR_TEXTO
        
        y += 1.2


def add_fundo_branco(slide):
    """Adiciona fundo branco ao slide"""
    background = slide.background
    fill = background.fill
    fill.solid()
    fill.fore_color.rgb = RGBColor(255, 255, 255)


def add_titulo(slide, texto):
    """Adiciona título formatado ao slide"""
    txBox = slide.shapes.add_textbox(Inches(0.8), Inches(0.5), Inches(8.4), Inches(0.8))
    tf = txBox.text_frame
    tf.text = texto
    p = tf.paragraphs[0]
    p.font.size = Pt(40)
    p.font.bold = True
    p.font.color.rgb = COR_PRIMARIA
    
    # Linha decorativa
    shape = slide.shapes.add_shape(1, Inches(0.8), Inches(1.35), Inches(8.4), Inches(0))
    shape.line.color.rgb = COR_PRIMARIA
    shape.line.width = Pt(2)


if __name__ == "__main__":
    criar_apresentacao()
