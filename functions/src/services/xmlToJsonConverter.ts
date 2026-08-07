// Utilitário para converter XML para JSON conforme mapeamentos e JSON modelo Oracle/Avalara

import { parseStringPromise } from 'xml2js';
import { applyEleraMapping } from './eleraMapping';
import { converterCfop } from '../utils/cfopConverter';

type Environment = 'sandbox' | 'production';

interface TaxCodeOverride {
  codigoEmpresa?: string;
  codigoContribuinte?: string;
}

export interface CnpjTaxMapping {
  cnpj: string;
  sandbox: { codigoEmpresa: string; codigoContribuinte: string };
  production: { codigoEmpresa: string; codigoContribuinte: string };
}

export interface AvalaraDocumento {
  codigoEmpresa: string;
  codigoContribuinte: string;
  modelo: number;
  serie: string;
  numeroDocumento: number;
  tipoPagamento: string | number;
  parceiro: {
    codigo: string;
    nome: string;
    endereco: string;
    numero: string;
    bairro: string;
    cep: string;
    paisCodigoIBGE: string | number;
    municipioCodigoIBGE: string | number | null;
    inscricaoEstadual?: string;
    ddd?: string;
    telefone?: string;
    email: string;
  };
  dataEmissao: string;
  dataEntradaSaida: string;
  periodoEscrituracao: string;
  operacao: number;
  emitidaContribuinte?: number;
  finalidadeNotaFiscal: string | number;
  subserie: string;
  situacao: number;
  chaveNFe: string;
  operacaoConsumidorFinal?: number;
  presencaComprador?: number;
  indIntermediario?: number;
  informacoesAdicionais?: {
    informacaoComplementar?: {
      codigo: string;
      descricao: string;
    };
  };
  totais: {
    valorMercadorias: string | number;
    valorServicos: number;
    valorDocumento: string | number;
    icms: {
      valorBaseICMS: string | number;
      valorICMS: string | number;
      valorBaseICMSReduzido?: number;
      valorFCPUFDestino?: number;
      valorICMSUFDestino?: number;
      valorICMSUFRemetente?: number;
    };
    icmsst: {
      valorBaseICMSST: string | number;
      valorICMSST: string | number;
      valorICMSSTNaoTributado?: number;
      valorFCPST?: number;
      valorFCPSTRetido?: number;
    };
    ipi: {
      valorIPI: string | number;
      valorIPIDevolvido: string | number;
      valorIPINaoTributado?: number;
    };
    pis: {
      valorPIS: string | number;
      valorPISSTRetido?: number;
    };
    cofins: {
      valorCOFINS: string | number;
      valorCOFINSSTRetido?: number;
    };
    issqn?: {
      valorISSQN: number;
    };
    descontoDespesaOutros?: {
      valorDescontoLivreComercio: number;
      valorDescontoZonaFranca: number;
      valorTotalDesconto: string | number;
      valorOutrasDespesas: string | number;
      valorFrete: string | number;
      valorSeguro: string | number;
      valorDeducoes: number;
    };
  };
  transporte: {
    tipoFrete: number;
    chaveCTe: string;
    tipoCTe: null | string;
    exportacao?: {
      paisEmbarqueCodigoIBGE?: number;
      estadoEmbarque?: number;
      localEmbarque?: string;
      localDespacho?: string;
    };
  };
  itens: Array<{
    item: {
      codigo: string;
      descricao: string;
      unidadeMedida: {
        codigo: string;
        descricao: string;
      };
      tipoItem: number;
      classificacaoFiscal: {
        codigo: string;
      };
      cest: string;
    };
    unidadeMedida?: {
      codigo: string;
      descricao: string;
    };
    numeroSequencia: string | number;
    importacoes?: Array<{
      numeroSequencia?: string | number;
      numeroDI?: string;
      dataDI?: string;
      dataDesembaraco?: string;
      ufDesembaraco?: number;
      localDesembarque?: string;
      viaTransporte?: string | number;
      tipoIntermediario?: string | number;
      exportador?: {
        codigo?: string;
        nome?: string;
        endereco?: string;
      };
      adicao?: {
        numeroAdicao?: string;
        numeroSequencia?: string | number;
        fabricante?: {
          codigo?: string;
          nome?: string;
          endereco?: string;
        };
      };
    }>;
    quantidade: string | number;
    valorUnidade: string | number;
    cfop: string | number;
    cfopEmitente?: string | number;
    valorFrete: number;
    valorSeguro: number;
    valorDescontoComercial: number;
    valorOutrasDespesas: number;
    movimentacaoFisica: number;
    origemCredito: number;
    controleMovimentacaoFiscal: number;
    descricaoComplementar?: string;
    codigoContaContabilAnalitica: string;
    tipoDocumentoImportacao?: number | null;
    valorDescontoZonaFranca?: number;
    valorDespesaAduaneira?: number;
    valorDeducao?: number;
    valorMaterialTerceiro?: number;
    rateioProporcionalCredito?: number;
    naturezaFrete?: number;
    tipoFrete?: number;
    linhaPedidoCliente?: number;
    valorTotal: string | number;
    valorContabil: string | number;
    imposto: {
      pis: {
        situacaoTributariaPIS: string | number;
        aliquotaPIS: string | number;
        baseCalculoPIS: string | number;
        valorPIS: string | number;
        quantidadeBaseCalculoPIS: number;
        valorPautadoPIS: number;
        valorImportacaoPIS: number;
      };
      cofins: {
        situacaoTributariaCOFINS: string | number;
        aliquotaCOFINS: string | number;
        baseCalculoCOFINS: string | number;
        valorCOFINS: string | number;
        quantidadeBaseCalculoCOFINS: number;
        valorPautadoCOFINS: number;
        valorImportacaoCOFINS: number;
      };
      ipi: {
        situacaoTributariaIPI: string;
        aliquotaIPI: number;
        baseCalculoIPI: number;
        valorIPI: number;
        valorNaoTributadoIPI: number;
        valorIPIDevolvido: number;
      };
      icms: {
        situacaoTributariaICMSTabA: string;
        situacaoTributariaICMSTabB: string;
        // Campos legados mantidos como opcionais para compatibilidade retroativa
        situacaoTributariaTabA?: string;
        situacaoTributariaTabB?: string;
        aliquotaICMS: string | number;
        valorICMS: string | number;
        valorBaseICMS: string | number;
        aliquotaReducaoICMS: number;
        valorBaseTributadoICMS: string | number;
        valorReduzidoICMS: number;
        valorBaseIsentoICMS: number;
        valorBaseOutrosICMS: number;
        difal: {
          valorBaseICMSDIFAL: number;
          aliquotaDestinoICMS: number;
          aliquotaICMSDIFAL: number;
          valorICMSDIFAL: number;
          percentualPartilha: number;
          valorDestinoICMS: number;
          valorOrigemICMS: number;
          percentualFCP: number;
          valorICMSFCP: number;
        };
        ativoPermanente: {
          itemAtivo: number;
          valorAtivoICMS: number;
          valorAtivoICMSST: number;
          valorAtivoICMSDIFAL: number;
          valorAtivoICMSFrete: number;
        };
      };
      icmsst: {
        aliquotaICMSST: number;
        valorICMSST: string | number;
        baseCalculoICMSST: string | number;
      };
      inss: {
        baseCalculoINSS: number;
        aliquotaINSS: number;
        valorINSS: number;
      };
    };
  }>;
}

export class XMLToJsonConverter {
  /**
   * Converte NFe modelo 55 para JSON no formato Avalara/Oracle
   */
  async convertNFe55(
    xmlContent: string,
    options: {
      clientName?: string;
      clientId?: string;
      environment?: Environment;
      taxCodeOverride?: TaxCodeOverride;
      cnpjMappings?: CnpjTaxMapping[];
    } = {}
  ): Promise<AvalaraDocumento> {
    const parsed = await parseStringPromise(xmlContent, {
      explicitArray: false,
      mergeAttrs: true
    });

    let documento = this.buildAvalaraDocumentFromNFe(parsed, {
      cnpjMappings: options.cnpjMappings,
      environment: options.environment,
    });

    // Aplicar mapeamento Elera se for o cliente
    documento = applyEleraMapping(documento, options.clientName, options.clientId);

    // Parametrizacao explicita por cliente/ambiente tem prioridade sobre CNPJ/mapeamentos.
    documento = this.applyTaxCodeOverride(documento, options.taxCodeOverride);
    
    return documento;
  }

  async convertCTe57(
    xmlContent: string,
    options: {
      operacao?: 0 | 1;
      clientName?: string;
      clientId?: string;
      environment?: Environment;
      taxCodeOverride?: TaxCodeOverride;
      cnpjMappings?: CnpjTaxMapping[];
    } = {}
  ): Promise<Record<string, unknown>> {
    const parsed = await parseStringPromise(xmlContent, {
      explicitArray: false,
      mergeAttrs: true
    });

    let documento = this.buildAvalaraDocumentFromCTe(parsed, {
      operacao: options.operacao,
      clientName: options.clientName,
      clientId: options.clientId,
      cnpjMappings: options.cnpjMappings,
      environment: options.environment,
    });

    documento = this.applyTaxCodeOverride(documento, options.taxCodeOverride);
    
    // ✅ Mapeamento já foi aplicado dentro de buildAvalaraDocumentFromCTe
    // Não precisa mais chamar applyEleraMapping aqui
    
    return documento;
  }

  /**
   * Extrai valor de forma segura, suportando múltiplos caminhos possíveis
   */
  private extractValue(obj: any, path: string): string {
    if (!obj) return '';
    
    const parts = path.split('/').filter(p => p);
    let current = obj;
    
    for (const part of parts) {
      if (!current) return '';
      current = current[part];
    }
    
    return current ? String(current).trim() : '';
  }

  /**
   * Gera período de escrituração no formato AAAA-MM a partir da data de emissão
   */
  private generatePeriodoEscrituracao(dhEmi: string): string {
    if (!dhEmi) return '';
    
    // dhEmi pode vir como 2024-01-15T10:30:00-03:00 ou 2024-01-15
    const dateStr = dhEmi.split('T')[0]; // Pega apenas a parte da data
    const [year, month] = dateStr.split('-');
    
    return `${year}-${month}`;
  }

  /**
   * Resolve codigoEmpresa/codigoEstabelecimento a partir de uma lista de CNPJs candidatos,
   * priorizando o mapeamento configurado no Firestore (taxComplianceCompanies) e caindo
   * para o mapeamento do Excel (Elera) quando não houver configuração explícita.
   */
  private resolveCodigoEmpresa(
    candidatos: (string | undefined)[],
    cnpjMappings: CnpjTaxMapping[] | undefined,
    environment: Environment = 'sandbox'
  ): { codigoEmpresa: string; codigoEstabelecimento: string } | null {
    const lookupFirestore = (cnpj: string): { codigoEmpresa: string; codigoEstabelecimento: string } | null => {
      if (!cnpjMappings || cnpjMappings.length === 0) return null;
      const clean = cnpj.replace(/\D/g, '');
      const found = cnpjMappings.find(m => m.cnpj.replace(/\D/g, '') === clean);
      if (!found) return null;
      const codes = found[environment];
      if (!codes?.codigoEmpresa && !codes?.codigoContribuinte) return null;
      return { codigoEmpresa: codes.codigoEmpresa || '', codigoEstabelecimento: codes.codigoContribuinte || '' };
    };

    for (const cnpj of candidatos.filter((c): c is string => Boolean(c))) {
      const fromFirestore = lookupFirestore(cnpj);
      if (fromFirestore) {
        console.log(`✅ Mapeamento Firestore (${cnpj}): empresa=${fromFirestore.codigoEmpresa}, estab=${fromFirestore.codigoEstabelecimento}`);
        return fromFirestore;
      }

      const { getEleraCNPJMapping } = require('./eleraMapping');
      const fromExcel = getEleraCNPJMapping(cnpj);
      if (fromExcel) {
        console.log(`✅ Mapeamento Excel (${cnpj}): empresa=${fromExcel.codigoEmpresa}, estab=${fromExcel.codigoEstabelecimento}`);
        return { codigoEmpresa: fromExcel.codigoEmpresa, codigoEstabelecimento: fromExcel.codigoEstabelecimento };
      }
    }
    return null;
  }

  /**
   * Constrói o documento Avalara a partir do XML parseado da NFe
   */
  private buildAvalaraDocumentFromNFe(
    parsed: any,
    options: { cnpjMappings?: CnpjTaxMapping[]; environment?: Environment } = {}
  ): AvalaraDocumento {
    const nfe = parsed.nfeProc?.NFe || parsed.NFe;
    const infNFe = nfe?.infNFe;
    const protNFe = parsed.nfeProc?.protNFe?.infProt;
    
    if (!infNFe) {
      throw new Error('Estrutura NFe inválida: infNFe não encontrado');
    }

    const ide = infNFe.ide || {};
    const emit = infNFe.emit || {};
    const dest = infNFe.dest || {};
    const exporta = infNFe.exporta || {};
    const pag = infNFe.pag || {};
    const detPagGroup = pag.detPag || {};
    const detPag = Array.isArray(detPagGroup) ? detPagGroup[0] : detPagGroup;
    const enderDest = dest.enderDest || {};
    const total = infNFe.total?.ICMSTot || {};
    const detalhes = infNFe.det ? (Array.isArray(infNFe.det) ? infNFe.det : [infNFe.det]) : [];

    // CNPJ do emitente (empresa)
    const cnpjEmpresa = this.extractValue(emit, 'CNPJ');
    
    // CNPJ ou CPF do destinatário (parceiro/tomador)
    const cnpjParceiro = this.extractValue(dest, 'CNPJ') || this.extractValue(dest, 'CPF');
    const idEstrangeiro = this.extractValue(dest, 'idEstrangeiro') || this.extractValue(dest, 'idestrangeiro');
    const isParceiroEstrangeiro = Boolean(idEstrangeiro);
    const nomeDestinatario = this.extractValue(dest, 'xNome');
    const hasItemWithDI = detalhes.some((det: any) => {
      const prod = det?.prod || {};
      return Boolean(this.extractValue(prod, 'DI/nDI'));
    });
    const hasImportacaoCFOP = detalhes.some((det: any) => {
      const prod = det?.prod || {};
      const cfop = this.extractValue(prod, 'CFOP');
      return cfop.startsWith('3');
    });
    // Regras de importacao: considerar apenas evidencias fiscais de importacao.
    // Nao usamos destinatario estrangeiro como gatilho para evitar classificar exportacoes como importacao.
    const isImportacao = hasItemWithDI || hasImportacaoCFOP;
    const operacao = this.determineOperacaoFromDetalhesCFOP(detalhes);

    // Código do parceiro: prioriza CNPJ/CPF; se não houver, usa exatamente o idEstrangeiro do XML.
    const codigoParceiro = cnpjParceiro || idEstrangeiro || '';

    // **MAPEAMENTO DE CNPJ → codigoEmpresa/codigoEstabelecimento**
    // Prioridade: mapeamento configurado (Firestore/Excel); fallback: CNPJ direto.
    const codigoEmpresaResolvido = this.resolveCodigoEmpresa(
      [cnpjEmpresa, cnpjParceiro],
      options.cnpjMappings,
      options.environment || 'sandbox'
    );
    const codigoEmpresa = codigoEmpresaResolvido?.codigoEmpresa || cnpjEmpresa || cnpjParceiro || '';
    const codigoContribuinte = codigoEmpresaResolvido?.codigoEstabelecimento || cnpjEmpresa || cnpjParceiro || '';

    // Período de escrituração (AAAA-MM da data de emissão)
    const dhEmi = this.extractValue(ide, 'dhEmi') || this.extractValue(ide, 'dEmi');
    const periodoEscrituracao = this.generatePeriodoEscrituracao(dhEmi);
    const descricaoInformacaoComplementar = this.extractValue(infNFe, 'infAdic/infCpl');
    const rawTipoPagamento = this.extractValue(detPag, 'tPag') || this.extractValue(ide, 'indPag') || '0';
    const tipoPagamento = this.mapTipoPagamentoNFeToTco(rawTipoPagamento);
    const estadoEmbarque = this.mapEstadoToCodigoIBGE(this.extractValue(exporta, 'UFSaidaPais'));
    const localEmbarque = this.extractValue(exporta, 'xLocExporta');
    const localDespacho = this.extractValue(exporta, 'xLocDespacho');

    // Parceiro simplificado (apenas campos necessários)
    const inscricaoEstadual = this.extractValue(dest, 'IE') || undefined;
    const parceiro = {
      codigo: codigoParceiro,
      nome: nomeDestinatario,
      endereco: this.extractValue(enderDest, 'xLgr'),
      numero: this.extractValue(enderDest, 'nro') || '0',
      bairro: isParceiroEstrangeiro ? (this.extractValue(enderDest, 'xBairro') || 'Exterior') : this.extractValue(enderDest, 'xBairro'),
      cep: this.extractValue(enderDest, 'CEP'),
      paisCodigoIBGE: isParceiroEstrangeiro ? (Number(this.extractValue(enderDest, 'cPais')) || 1058) : (Number(this.extractValue(enderDest, 'cPais')) || this.extractValue(enderDest, 'cPais')),
      municipioCodigoIBGE: isParceiroEstrangeiro ? 9999999 : this.extractValue(enderDest, 'cMun') || '0',
      ...(inscricaoEstadual ? { inscricaoEstadual } : {}),
      ddd: this.extractValue(dest, 'fone')?.substring(0, 2) || '00',
      telefone: this.extractValue(dest, 'fone')?.substring(2) || '',
      email: this.extractValue(dest, 'email') || ''
    };
    const paisEmbarqueCodigoIBGE = this.safeToNumber(
      this.extractValue(enderDest, 'cPais') || String(parceiro.paisCodigoIBGE || ''),
      0
    );

    // Construir documento - EXATAMENTE conforme template do usuário
    const documento: AvalaraDocumento = {
      codigoEmpresa,
      codigoContribuinte,
      // Parceiro = Destinatário (bloco dest) - Estrutura FLAT
      parceiro,
      
      modelo: Number(this.extractValue(ide, 'mod') || '55'),
      serie: this.extractValue(ide, 'serie'),
      numeroDocumento: Number(this.extractValue(ide, 'nNF') || '0'),
      tipoPagamento,
      
      dataEmissao: dhEmi,
      dataEntradaSaida: this.extractValue(ide, 'dhSaiEnt') || this.extractValue(ide, 'dSaiEnt') || dhEmi,
      periodoEscrituracao: dhEmi,
      
      operacao,
      emitidaContribuinte: operacao,
      finalidadeNotaFiscal: Number(this.extractValue(ide, 'finNFe') || '1'),
      subserie: this.extractValue(ide, 'subserie') || '',
      situacao: this.determinaSituacao(ide),
      chaveNFe: protNFe?.chNFe || this.extractValue(infNFe, 'Id')?.replace('NFe', '') || '',
      operacaoConsumidorFinal: this.safeToNumber(this.extractValue(ide, 'indFinal'), 0),
      presencaComprador: this.safeToNumber(this.extractValue(ide, 'indPres'), 0),
      informacoesAdicionais: descricaoInformacaoComplementar
        ? {
            informacaoComplementar: {
              codigo: 'Branco',
              descricao: descricaoInformacaoComplementar
            }
          }
        : undefined,
      
      // Totais = bloco total/ICMSTot
      totais: {
        valorMercadorias: this.extractValue(total, 'vProd') || '0',
        valorServicos: 0,
        valorDocumento: this.extractValue(total, 'vNF') || this.extractValue(total, 'vProd') || '0',
        icms: {
          valorBaseICMS: this.extractValue(total, 'vBC') || '0',
          valorICMS: this.extractValue(total, 'vICMS') || '0',
          valorBaseICMSReduzido: 0,
          valorFCPUFDestino: this.safeToNumber(this.extractValue(total, 'vFCPUFDest'), 0),
          valorICMSUFDestino: this.safeToNumber(this.extractValue(total, 'vICMSUFDest'), 0),
          valorICMSUFRemetente: this.safeToNumber(this.extractValue(total, 'vICMSUFRemet'), 0),
        },
        icmsst: {
          valorBaseICMSST: this.extractValue(total, 'vBCST') || '0',
          valorICMSST: this.extractValue(total, 'vST') || '0',
          valorICMSSTNaoTributado: 0,
          valorFCPST: 0,
          valorFCPSTRetido: 0
        },
        ipi: {
          valorIPI: this.extractValue(total, 'vIPI') || '0',
          valorIPINaoTributado: 0,
          valorIPIDevolvido: this.extractValue(total, 'vIPIDevol') || '0'
        },
        pis: {
          valorPIS: this.extractValue(total, 'vPIS') || '0',
          valorPISSTRetido: 0
        },
        cofins: {
          valorCOFINS: this.extractValue(total, 'vCOFINS') || '0',
          valorCOFINSSTRetido: 0
        },
        issqn: {
          valorISSQN: 0
        },
        descontoDespesaOutros: {
          valorDescontoLivreComercio: 0,
          valorDescontoZonaFranca: 0,
          valorTotalDesconto: this.extractValue(total, 'vDesc') || '0',
          valorOutrasDespesas: this.extractValue(total, 'vOutro') || '0',
          valorFrete: this.extractValue(total, 'vFrete') || '0',
          valorSeguro: this.extractValue(total, 'vSeg') || '0',
          valorDeducoes: 0
        }
      },
      
      transporte: {
        tipoFrete: 0,
        chaveCTe: '',
        tipoCTe: null,
        ...(
          estadoEmbarque !== undefined ||
          localEmbarque ||
          localDespacho ||
          isParceiroEstrangeiro
            ? {
                exportacao: {
                  ...(paisEmbarqueCodigoIBGE > 0 ? { paisEmbarqueCodigoIBGE } : {}),
                  ...(estadoEmbarque !== undefined ? { estadoEmbarque } : {}),
                  ...(localEmbarque ? { localEmbarque } : {}),
                  ...(localDespacho ? { localDespacho } : {})
                }
              }
            : {}
        )
      },
      
      // Itens da nota
      itens: detalhes.map((det: any) => this.buildItemFromDet(det, parceiro, isParceiroEstrangeiro, isImportacao)),
      indIntermediario: this.safeToNumber(this.extractValue(ide, 'indIntermed'), 0)
    };

    // Regra de consistencia: base tributada de ICMS acompanha o valorBaseICMS do item
    documento.itens = documento.itens.map((item) => {
      const valorBaseICMS = item.imposto?.icms?.valorBaseICMS;
      if (valorBaseICMS !== undefined) {
        item.imposto.icms.valorBaseTributadoICMS = valorBaseICMS;
      }
      return item;
    });

    return documento;
  }

  private applyTaxCodeOverride<T extends { codigoEmpresa?: unknown; codigoContribuinte?: unknown }>(
    documento: T,
    override?: TaxCodeOverride
  ): T {
    if (!override) return documento;

    const codigoEmpresa = String(override.codigoEmpresa || '').trim();
    const codigoContribuinte = String(override.codigoContribuinte || '').trim();

    if (!codigoEmpresa && !codigoContribuinte) return documento;

    return {
      ...documento,
      ...(codigoEmpresa ? { codigoEmpresa } : {}),
      ...(codigoContribuinte ? { codigoContribuinte } : {}),
    };
  }

  /**
   * Constrói o documento Avalara a partir do XML parseado do CTe
   */
  private buildAvalaraDocumentFromCTe(
    parsed: any,
    options: {
      operacao?: 0 | 1;
      clientName?: string;
      clientId?: string;
      cnpjMappings?: CnpjTaxMapping[];
      environment?: Environment;
    }
  ): Record<string, unknown> {
    const cte = parsed.cteProc?.CTe || parsed.CTe;
    const infCte = cte?.infCte;
    const protCTe = parsed.cteProc?.protCTe?.infProt;

    if (!infCte) {
      throw new Error('Estrutura CTe inválida: infCte não encontrado');
    }

    const ide = infCte.ide || {};
    const emit = infCte.emit || {};
    const enderEmit = emit.enderEmit || {};
    const rem = infCte.rem || {};
    const enderReme = rem.enderReme || {};
    const dest = infCte.dest || {};
    const vPrest = infCte.vPrest || {};
    const imp = infCte.imp || {};
    const icms = this.getCTeICMSGroup(infCte);

    // **ANTES de extrair valores, aplicar mapeamento Elera se necessário**
    let numeroDocumentoOriginal = this.extractValue(ide, 'nCT');
    let eleraMapping: { numeroNF?: string; dataEntrada?: string; cfop?: string | number } | null = null;
    
    if (options.clientName || options.clientId) {
      const { isEleraClient, getEleraNFMapping } = require('./eleraMapping');
      if (isEleraClient(options.clientName, options.clientId)) {
        console.log(`🔍 Cliente ELERA detectado no buildAvalaraDocumentFromCTe. Buscando mapeamento para NF: ${numeroDocumentoOriginal}`);
        eleraMapping = getEleraNFMapping(numeroDocumentoOriginal);
        if (eleraMapping) {
          console.log(`✅ Mapeamento Elera encontrado:`, eleraMapping);
        }
      }
    }

    const cnpjEmitente = this.extractValue(emit, 'CNPJ');
    const cnpjRemetente = this.extractValue(rem, 'CNPJ');
    const cnpjDestinatario = this.extractValue(dest, 'CNPJ');
    // toma4 = tomador "Outros" (não é emit/rem/dest), bloco com CNPJ explícito dentro de ide
    const toma4 = ide.toma4 || {};
    const cnpjTomador = this.extractValue(toma4, 'CNPJ');
    let dataEmissao = this.extractValue(ide, 'dhEmi') || this.extractValue(ide, 'dEmi');
    let periodoEscrituracao = this.generatePeriodoEscrituracao(dataEmissao);
    
    // **APLICAR VALORES MAPEADOS DO ELERA se encontrado**
    if (eleraMapping?.dataEntrada) {
      console.log(`🔄 Substituindo dataEmissao de "${dataEmissao}" para "${eleraMapping.dataEntrada}"`);
      dataEmissao = eleraMapping.dataEntrada;
      periodoEscrituracao = eleraMapping.dataEntrada.substring(0, 7);
    }

    const valorTPrest = this.extractValue(vPrest, 'vTPrest') || '0';
    const cfopFromXml = this.extractValue(ide, 'CFOP');
    const cfopBase = eleraMapping?.cfop ? String(eleraMapping.cfop) : cfopFromXml;
    // Seleção explícita do usuário tem prioridade; CFOP é fallback quando não informado
    const operacao: 0 | 1 = options.operacao !== undefined
      ? options.operacao
      : (cfopBase ? this.determineOperacaoFromCfop(cfopBase) : 1);
    
    // **MAPEAMENTO DE CNPJ → codigoEmpresa/codigoEstabelecimento**
    // Para entrada: CNPJ do remetente é o parametrizado em taxComplianceCompanies
    // Para saída:  tomador (toma4) primeiro, depois emitente
    let cnpjParaMapeamento: string;
    if (operacao === 0) {
      cnpjParaMapeamento = cnpjRemetente || '';
      console.log(`📥 CTe Entrada - CNPJ remetente: ${cnpjRemetente}`);
    } else {
      cnpjParaMapeamento = cnpjTomador || cnpjEmitente;
      console.log(`📤 CTe Saída - CNPJ tomador: ${cnpjTomador}, emitente: ${cnpjEmitente}`);
    }

    // Entrada → somente remetente; Saída → tomador (toma4) primeiro, depois emitente/remetente/destinatário
    const candidatos = operacao === 0
      ? [cnpjRemetente]
      : [cnpjTomador, cnpjEmitente, cnpjRemetente, cnpjDestinatario];

    const resolved = this.resolveCodigoEmpresa(candidatos, options.cnpjMappings, options.environment || 'sandbox');

    let codigoEmpresa: string;
    let codigoEstabelecimento: string;
    if (resolved) {
      codigoEmpresa = resolved.codigoEmpresa;
      codigoEstabelecimento = resolved.codigoEstabelecimento;
    } else {
      codigoEmpresa = cnpjParaMapeamento;
      codigoEstabelecimento = cnpjParaMapeamento;
      console.log(`⚠️ Nenhum mapeamento para REM (${cnpjRemetente}) / DEST (${cnpjDestinatario}) / EMIT (${cnpjEmitente}) — usando CNPJ direto`);
    }

    const cfop = this.normalizeCTeCfop(cfopBase, operacao);
    const natOp = this.extractValue(ide, 'natOp') || 'Prestacao de servico de transporte';
    const vBCOutraUF = this.extractValue(icms, 'vBCOutraUF') || '0';

    return {
      codigoEmpresa: codigoEmpresa,
      codigoContribuinte: codigoEstabelecimento,
      parceiro: {
        codigo: cnpjEmitente,
        nome: this.extractValue(emit, 'xFant') || this.extractValue(emit, 'xNome'),
        nomeFantasia: this.extractValue(emit, 'xFant') || this.extractValue(emit, 'xNome'),
        cnpj: cnpjEmitente,
        endereco: this.extractValue(enderEmit, 'xLgr'),
        numero: this.extractValue(enderEmit, 'nro'),
        complemento: this.extractValue(enderEmit, 'xCpl') || '',
        bairro: this.extractValue(enderEmit, 'xBairro'),
        cep: this.extractValue(enderEmit, 'CEP'),
        paisCodigoIBGE: this.extractValue(enderReme, 'cPais') || this.extractValue(enderEmit, 'cPais') || '1058',
        municipioCodigoIBGE: this.extractValue(enderEmit, 'cMun') || '0'
      },
      operacao: operacao,
      finalidadeNotaFiscal: 1,
      serie: this.extractValue(ide, 'serie'),
      subserie: '',
      modelo: 57,
      numeroDocumento: this.extractValue(ide, 'nCT'),
      chaveNFe: protCTe?.chCTe || this.extractValue(infCte, 'Id')?.replace('CTe', '') || '',
      dataEmissao: dataEmissao,
      dataEntradaSaida: dataEmissao,
      periodoEscrituracao: periodoEscrituracao,
      situacao: this.safeToNumber(this.extractValue(ide, 'tpCTe'), 0),
      tipoPagamento: 0,
      totais: {
        valorMercadorias: '0.00',
        valorServicos: valorTPrest,
        valorDocumento: valorTPrest,
        icms: {
          valorBaseICMS: this.extractValue(icms, 'vBC') || '0',
          valorICMS: this.extractValue(icms, 'vICMS') || '0',
          valorBaseICMSReduzido: 0,
          valorFCPUFDestino: 0,
          valorICMSUFDestino: 0,
          valorICMSUFRemetente: 0
        }
      },
      itens: [
        {
          numeroSequencia: 1,
          item: {
            codigo: 'SERV_FRETE_CTE',
            descricao: natOp,
            unidadeMedida: {
              codigo: 'SV',
              descricao: 'Serviço'
            },
            tipoItem: '09'
          },
          cfop: cfop,
          cfopEmitente: this.safeToNumber(cfop, 0),
          quantidade: 1,
          unidadeMedida: {
            codigo: 'SV',
            descricao: 'Serviço'
          },
          valorUnidade: valorTPrest,
          valorTotal: valorTPrest,
          valorDescontoComercial: 0,
          valorDescontoZonaFranca: 0,
          valorDespesaAduaneira: 0,
          valorFrete: 0,
          valorSeguro: 0,
          valorOutrasDespesas: 0,
          valorContabil: valorTPrest,
          movimentacaoFisica: 0,
          origemCredito: 0,
          controleMovimentacaoFiscal: 1,
          codigoEspecificoBeneficioFiscal: null,
          tipoDocumentoImportacao: null,
          atoConcessionarioDrawback: null,
          categoriaDocumentoFiscal: null,
          codigoContaContabilAnalitica: '',
          imposto: {
            icms: {
              situacaoTributariaICMSTabA: 0,
              situacaoTributariaICMSTabB: this.extractValue(icms, 'CST') || '00',
              valorBaseICMS: this.extractValue(icms, 'vBC') || '0',
              aliquotaICMS: this.extractValue(icms, 'pICMS') || '0',
              valorICMS: this.extractValue(icms, 'vICMS') || '0',
              aliquotaReducaoICMS: 0,
              valorReduzidoICMS: 0,
              valorBaseTributadoICMS: this.extractValue(icms, 'vBC') || '0',
              valorBaseIsentoICMS: 0,
              valorBaseOutrosICMS: this.safeToNumber(vBCOutraUF, 0),
              ativoPermanente: {
                itemAtivo: 0,
                valorAtivoICMS: 0,
                valorAtivoICMSST: 0,
                valorAtivoICMSDIFAL: 0,
                valorAtivoICMSFrete: 0
              }
            },
            ipi: {
              periodoApuracaoIPI: 0,
              situacaoTributariaIPI: 49,
              baseCalculoIPI: 0,
              aliquotaIPI: 0,
              quantidadePautadaIPI: 0,
              valorPautadoIPI: 0,
              valorIPI: 0,
              valorNaoTributadoIPI: 0,
              valorDevolvidoIPI: 0,
              valorBaseTributadoIPI: 0,
              valorBaseIsentoIPI: 0,
              valorBaseOutrosIPI: 0
            },
            pis: {
              situacaoTributariaPIS: 70,
              baseCalculoPIS: 0,
              aliquotaPIS: 0,
              quantidadeBaseCalculoPIS: 0,
              valorPautadoPIS: 0,
              valorPIS: 0,
              valorImportacaoPIS: 0
            },
            cofins: {
              situacaoTributariaCOFINS: 70,
              baseCalculoCOFINS: 0,
              aliquotaCOFINS: 0,
              quantidadeBaseCalculoCOFINS: 0,
              valorPautadoCOFINS: 0,
              valorCOFINS: 0,
              valorImportacaoCOFINS: 0
            }
          }
        }
      ],
      complementosConhecimentoTransporte: [
        {
          municipioOrigemCodigoIBGE: this.safeToNumber(this.extractValue(ide, 'cMunIni'), 0),
          municipioDestinoCodigoIBGE: this.safeToNumber(this.extractValue(ide, 'cMunFim'), 0),
          tipoFreteRedespacho: 0
        }
      ]
    };
  }

  private getCTeICMSGroup(infCte: any): any {
    const icms = infCte?.imp?.ICMS || {};
    const icmsKey = Object.keys(icms).find(key => key.startsWith('ICMS'));
    return icmsKey ? icms[icmsKey] : {};
  }

  private determineOperacaoFromDetalhesCFOP(detalhes: any[]): 0 | 1 {
    const cfops = detalhes
      .map((det: any) => this.extractValue(det?.prod || {}, 'CFOP').trim())
      .filter(Boolean);

    if (cfops.length === 0) {
      return 1;
    }

    return cfops.some((cfop) => this.determineOperacaoFromCfop(cfop) === 0) ? 0 : 1;
  }

  private determineOperacaoFromCfop(cfop: string): 0 | 1 {
    const normalized = (cfop || '').trim();
    return /^[123]/.test(normalized) ? 0 : 1;
  }

  private normalizeCTeCfop(cfop: string, operacao: 0 | 1): string {
    if (operacao !== 0) return cfop;
    const normalized = cfop.trim();
    // Tabela explícita tem prioridade
    const fromTable = converterCfop(normalized);
    if (fromTable) return fromTable;
    // Padrão geral: 5xxx→1xxx, 6xxx→2xxx, 7xxx→3xxx
    if (/^5\d{3}$/.test(normalized)) return '1' + normalized.slice(1);
    if (/^6\d{3}$/.test(normalized)) return '2' + normalized.slice(1);
    if (/^7\d{3}$/.test(normalized)) return '3' + normalized.slice(1);
    return normalized;
  }

  private safeToNumber(value: string | undefined, fallback: number): number {
    if (!value) return fallback;
    const numeric = Number(value);
    return Number.isNaN(numeric) ? fallback : numeric;
  }

  private mapTipoPagamentoNFeToTco(tipoPagamento: string): string {
    const normalized = (tipoPagamento || '').trim();

    // TCO usa 9 para "sem pagamento"; no XML podemos receber 90 (sem pagamento)
    // e casos legados com 15 que tambem devem ser tratados como sem pagamento.
    if (normalized === '90' || normalized === '15') {
      return '9';
    }

    return normalized || '0';
  }

  private mapUfToCodigoIBGE(uf: string | undefined): number | undefined {
    if (!uf) return undefined;

    const ufMap: Record<string, number> = {
      AC: 12,
      AL: 27,
      AP: 16,
      AM: 13,
      BA: 29,
      CE: 23,
      DF: 53,
      ES: 32,
      GO: 52,
      MA: 21,
      MT: 51,
      MS: 50,
      MG: 31,
      PA: 15,
      PB: 25,
      PR: 41,
      PE: 26,
      PI: 22,
      RJ: 33,
      RN: 24,
      RS: 43,
      RO: 11,
      RR: 14,
      SC: 42,
      SP: 35,
      SE: 28,
      TO: 17
    };

    return ufMap[uf.toUpperCase()];
  }

  private mapEstadoToCodigoIBGE(value: string | undefined): number | undefined {
    if (!value) return undefined;

    const normalized = value.trim();
    const asNumber = Number(normalized);
    if (!Number.isNaN(asNumber) && asNumber > 0) {
      return asNumber;
    }

    return this.mapUfToCodigoIBGE(normalized);
  }

  /**
   * Constrói um item a partir do bloco <det> do XML
   */
  private buildItemFromDet(
    det: any,
    parceiro: AvalaraDocumento['parceiro'],
    isParceiroEstrangeiro: boolean,
    isNotaImportacao: boolean
  ): AvalaraDocumento['itens'][0] {
    const prod = det.prod || {};
    const imposto = det.imposto || {};
    
    // ICMS pode estar em ICMS00, ICMS10, ICMS20, etc
    const icmsGroup = imposto.ICMS || {};
    const icmsKey = Object.keys(icmsGroup).find(k => k.startsWith('ICMS')) || '';
    const icms = icmsKey ? icmsGroup[icmsKey] : {};
    
    // IPI: pega o primeiro valor que seja objeto dentro do grupo (IPITrib, IPINT ou qualquer variante futura)
    const ipiGroup = imposto.IPI || {};
    const ipiKey = Object.keys(ipiGroup).find(k => ipiGroup[k] !== null && typeof ipiGroup[k] === 'object') || '';
    const ipi = ipiKey ? ipiGroup[ipiKey] : {};
    
    // PIS pode estar em PISAliq, PISQtde, etc
    const pisGroup = imposto.PIS || {};
    const pisKey = Object.keys(pisGroup).find(k => k.startsWith('PIS')) || '';
    const pis = pisKey ? pisGroup[pisKey] : {};
    
    // COFINS similar ao PIS
    const cofinsGroup = imposto.COFINS || {};
    const cofinsKey = Object.keys(cofinsGroup).find(k => k.startsWith('COFINS')) || '';
    const cofins = cofinsKey ? cofinsGroup[cofinsKey] : {};

    // DIFAL — bloco ICMSUFDest presente em operações interestaduais (NF-e)
    const icmsUFDest = imposto.ICMSUFDest || {};

    const diGroup = prod.DI || {};
    const di = Array.isArray(diGroup) ? diGroup[0] : diGroup;
    const adicaoGroup = di?.adi || {};
    const adicao = Array.isArray(adicaoGroup) ? adicaoGroup[0] : adicaoGroup;
    const numeroDI = this.extractValue(di, 'nDI');
    const exportadorCodigoFromDI = this.extractValue(di, 'cExportador');
    const exportadorCodigo = isParceiroEstrangeiro
      ? (parceiro.codigo || exportadorCodigoFromDI)
      : exportadorCodigoFromDI;
    const exportadorNome = parceiro.nome || exportadorCodigoFromDI;
    const exportadorEndereco = parceiro.endereco || this.extractValue(di, 'xLocDesemb') || 'EXTERIOR';
    const fabricanteCodigo = this.extractValue(adicao, 'cFabricante') || exportadorCodigo;
    const fabricanteNome = parceiro.nome || fabricanteCodigo;
    const fabricanteEndereco = parceiro.endereco || exportadorEndereco;
    const baseCalculoICMS = this.extractValue(icms, 'vBC') || '0';
    const cfop = this.extractValue(prod, 'CFOP') || '5102';
    const numeroSequenciaItem = this.extractValue(det, 'nItem') || '1';
    const numeroSequenciaAdicao = this.extractValue(adicao, 'nSeqAdic') || '1';
    const numeroAdicao = this.extractValue(adicao, 'nAdicao');
    const ufDesembaraco = this.mapUfToCodigoIBGE(this.extractValue(di, 'UFDesemb'));
    const viaTransporte = this.extractValue(di, 'tpViaTransp');
    const tipoIntermediario = this.extractValue(di, 'tpIntermedio');
    const unidadeTrib = this.extractValue(prod, 'uTrib') || this.extractValue(prod, 'uCom') || '';
    const valorFreteItem = this.safeToNumber(this.extractValue(prod, 'vFrete'), 0);
    const valorSeguroItem = this.safeToNumber(this.extractValue(prod, 'vSeg'), 0);

    const item: AvalaraDocumento['itens'][0] = {
      item: {
        codigo: this.extractValue(prod, 'cProd'),
        descricao: this.extractValue(prod, 'xProd'),
        unidadeMedida: {
          codigo: unidadeTrib,
          descricao: unidadeTrib
        },
        tipoItem: 99,
        classificacaoFiscal: {
          codigo: this.extractValue(prod, 'NCM')
        },
        cest: this.normalizeCEST(this.extractValue(prod, 'CEST'))
      },

      unidadeMedida: {
        codigo: unidadeTrib,
        descricao: unidadeTrib
      },

      numeroSequencia: numeroSequenciaItem,
      descricaoComplementar: this.extractValue(prod, 'xProd') || '',
      quantidade: this.extractValue(prod, 'qTrib') || '0',
      valorUnidade: this.extractValue(prod, 'vUnTrib') || '0',
      cfop,
      cfopEmitente: this.safeToNumber(cfop, Number.NaN) || cfop,

      valorFrete: valorFreteItem,
      valorSeguro: valorSeguroItem,
      valorDescontoComercial: 0,
      valorDescontoZonaFranca: 0,
      valorDespesaAduaneira: 0,
      valorOutrasDespesas: 0,

      movimentacaoFisica: 0,
      origemCredito: 0,
      controleMovimentacaoFiscal: 1,
      rateioProporcionalCredito: 0,
      naturezaFrete: 0,
      tipoFrete: 0,
      linhaPedidoCliente: 0,

      codigoContaContabilAnalitica: '',

      valorTotal: this.extractValue(prod, 'vProd') || '0',
      valorContabil: this.extractValue(prod, 'vProd') || '0',
      valorDeducao: 0,
      valorMaterialTerceiro: 0,

      imposto: {
        pis: {
          situacaoTributariaPIS: this.extractValue(pis, 'CST') || '99',
          aliquotaPIS: this.extractValue(pis, 'pPIS') || '0',
          baseCalculoPIS: this.extractValue(pis, 'vBC') || '0',
          valorPIS: this.extractValue(pis, 'vPIS') || '0',
          quantidadeBaseCalculoPIS: 0,
          valorPautadoPIS: 0,
          valorImportacaoPIS: 0
        },
        cofins: {
          situacaoTributariaCOFINS: this.extractValue(cofins, 'CST') || '99',
          aliquotaCOFINS: this.extractValue(cofins, 'pCOFINS') || '0',
          baseCalculoCOFINS: this.extractValue(cofins, 'vBC') || '0',
          valorCOFINS: this.extractValue(cofins, 'vCOFINS') || '0',
          quantidadeBaseCalculoCOFINS: 0,
          valorPautadoCOFINS: 0,
          valorImportacaoCOFINS: 0
        },
        ipi: {
          situacaoTributariaIPI: this.extractValue(ipi, 'CST') || '03',
          aliquotaIPI: 0,
          baseCalculoIPI: 0,
          valorIPI: 0,
          valorNaoTributadoIPI: 0,
          valorIPIDevolvido: 0
        },
        icms: {
          situacaoTributariaICMSTabA: this.extractValue(icms, 'orig') || '0',
          situacaoTributariaICMSTabB: this.extractValue(icms, 'CST') || this.extractValue(icms, 'CSOSN') || '10',
          aliquotaICMS: this.extractValue(icms, 'pICMS') || '0',
          valorICMS: this.extractValue(icms, 'vICMS') || '0',
          valorBaseICMS: baseCalculoICMS,
          aliquotaReducaoICMS: 0,
          // Regra: base tributada deve refletir o valorBaseICMS do item
          valorBaseTributadoICMS: baseCalculoICMS,
          valorReduzidoICMS: 0,
          valorBaseIsentoICMS: 0,
          valorBaseOutrosICMS: 0,
          difal: {
            valorBaseICMSDIFAL: this.safeToNumber(this.extractValue(icmsUFDest, 'vBCUFDest'), 0),
            aliquotaDestinoICMS: this.safeToNumber(this.extractValue(icmsUFDest, 'pICMSUFDest'), 0),
            aliquotaICMSDIFAL: this.safeToNumber(this.extractValue(icmsUFDest, 'pICMSInter'), 0),
            valorICMSDIFAL: this.safeToNumber(this.extractValue(icmsUFDest, 'vICMSUFDest'), 0),
            percentualPartilha: this.safeToNumber(this.extractValue(icmsUFDest, 'pICMSInterPart'), 0),
            valorDestinoICMS: this.safeToNumber(this.extractValue(icmsUFDest, 'vICMSUFDest'), 0),
            valorOrigemICMS: this.safeToNumber(this.extractValue(icmsUFDest, 'vICMSUFRemet'), 0),
            percentualFCP: this.safeToNumber(this.extractValue(icmsUFDest, 'pFCPUFDest'), 0),
            valorICMSFCP: this.safeToNumber(this.extractValue(icmsUFDest, 'vFCPUFDest'), 0),
          },
          ativoPermanente: {
            itemAtivo: 0,
            valorAtivoICMS: 0,
            valorAtivoICMSST: 0,
            valorAtivoICMSDIFAL: 0,
            valorAtivoICMSFrete: 0
          }
        },
        icmsst: {
          aliquotaICMSST: 0,
          valorICMSST: this.extractValue(icms, 'vICMSST') || this.extractValue(icms, 'vST') || '0',
          baseCalculoICMSST: this.extractValue(icms, 'vBCST') || '0'
        },
        inss: {
          baseCalculoINSS: 0,
          aliquotaINSS: 0,
          valorINSS: 0
        }
      }
    };

    if (isNotaImportacao && numeroDI) {
      const importacao: NonNullable<AvalaraDocumento['itens'][0]['importacoes']>[0] = {
        numeroSequencia: numeroSequenciaItem,
        numeroDI,
        ...(this.extractValue(di, 'dDI') ? { dataDI: this.extractValue(di, 'dDI') } : {}),
        ...(this.extractValue(di, 'dDesemb') ? { dataDesembaraco: this.extractValue(di, 'dDesemb') } : {}),
        ...(ufDesembaraco !== undefined ? { ufDesembaraco } : {}),
        ...(this.extractValue(di, 'xLocDesemb') ? { localDesembarque: this.extractValue(di, 'xLocDesemb') } : {}),
        ...(viaTransporte ? { viaTransporte } : {}),
        ...(tipoIntermediario ? { tipoIntermediario } : {}),
        ...(exportadorCodigo
          ? {
              exportador: {
                codigo: exportadorCodigo,
                nome: exportadorNome,
                endereco: exportadorEndereco
              }
            }
          : {}),
        ...(numeroAdicao || fabricanteCodigo
          ? {
              adicao: {
                ...(numeroAdicao ? { numeroAdicao } : {}),
                numeroSequencia: numeroSequenciaAdicao,
                ...(fabricanteCodigo
                  ? {
                      fabricante: {
                        codigo: fabricanteCodigo,
                        nome: fabricanteNome,
                        endereco: fabricanteEndereco
                      }
                    }
                  : {})
              }
            }
          : {})
      };

      item.importacoes = [importacao];
      item.tipoDocumentoImportacao = 0;
    }

    return item;
  }

  private applyMapping(
    parsedXml: Record<string, unknown>,
    mapping: { version: string; modelo: string; fields: Record<string, unknown> }
  ): Record<string, unknown> {
    // Estrutura base - os campos _mappingVersion e _modelo não vão para o JSON final
    const result: Record<string, unknown> = {};

    // Processar o mapeamento campo-a-campo
    this.processMapping(result, parsedXml, mapping.fields);

    return result;
  }

  /**
   * Processa recursivamente o mapeamento de campos do XML para o formato esperado
   */
  private processMapping(
    target: Record<string, unknown>,
    source: Record<string, unknown>,
    mapping: Record<string, unknown>,
    sourcePath: string[] = []
  ): void {
    for (const [key, fieldConfig] of Object.entries(mapping)) {
      if (!fieldConfig || typeof fieldConfig !== 'object') {
        continue;
      }

      const config = fieldConfig as Record<string, unknown>;

      // Se temos xpath, extrair valor do XML
      if (config.xpath && typeof config.xpath === 'string') {
        const value = this.extractValueByXPath(source, config.xpath);
        if (value !== undefined && value !== null && value !== '') {
          target[key] = config.type === 'number' ? Number(value) : String(value);
        }
      } else if (config.type === 'object' || Object.keys(config).some(k => typeof (config as Record<string, unknown>)[k] === 'object')) {
        // Se é um objeto aninhado, processar recursivamente
        target[key] = {};
        this.processMapping(
          target[key] as Record<string, unknown>,
          source,
          config,
          [...sourcePath, key]
        );
      }
    }
  }

  /**
   * Extrai valor do XML parseado usando caminho simplificado
   * Suporta: /CTe/infCte/ide/mod
   */
  private extractValueByXPath(obj: any, xpath: string): string | undefined {
    if (!xpath) return undefined;

    // Remove leading/trailing /
    const cleanPath = xpath.replace(/^\/*/, '').replace(/\/*$/, '');
    const parts = cleanPath.split('/').filter(p => p && !p.startsWith('@'));

    let current = obj;
    for (const part of parts) {
      if (!current || typeof current !== 'object') {
        return undefined;
      }

      // Se é um array, pegar primeiro elemento
      if (Array.isArray(current)) {
        current = current[0];
      }

      // Navegar para próximo nível
      current = current[part];
    }

    // Se for array, pegar primeiro elemento
    if (Array.isArray(current)) {
      current = current[0];
    }

    return current ? String(current).trim() : undefined;
  }

  async validateXML(xmlContent: string): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    try {
      if (!xmlContent || xmlContent.trim().length === 0) {
        errors.push('Arquivo XML vazio');
        return { valid: false, errors };
      }

      const parsed = await parseStringPromise(xmlContent);

      // Validar estrutura básica
      if (!parsed.NFe && !parsed.CTe && !parsed.nfeProc && !parsed.cteProc) {
        errors.push('Arquivo não é uma NFe/CTe válida (raiz deve ser <NFe>, <CTe>, <nfeProc> ou <cteProc>)');
      }

      return { valid: errors.length === 0, errors };
    } catch (error) {
      errors.push(`Erro ao parsear XML: ${error instanceof Error ? error.message : String(error)}`);
      return { valid: false, errors };
    }
  }

  private normalizeCEST(cest: string | undefined): string {
    // Para Avalara, CEST deve estar vazio
    // Retorna sempre string vazia para evitar erros de validação
    return '';
  }

  /**
   * Determina o código de situação baseado na natureza da operação
   * Regra: Se natOp contém "Nota complementar de imposto", situacao = 6
   * Caso contrário, situacao = 0 (padrão)
   */
  private determinaSituacao(ide: any): number {
    const natOp = this.extractValue(ide, 'natOp');
    
    if (natOp && typeof natOp === 'string') {
      const natOpLower = natOp.toLowerCase();
      if (natOpLower.includes('nota complementar de imposto') || 
          natOpLower.includes('complementar de imposto')) {
        return 6;
      }
    }
    
    return 0; // Situação padrão
  }
}