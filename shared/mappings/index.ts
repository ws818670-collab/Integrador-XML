// Mapeamento completo para NFe Modelo 55
// Respeita blocos XML: emit (emitente), dest (destinatário/parceiro), totais, itens
export const nfe55MappingV1_0_0 = {
  version: '1.0.0',
  modelo: '55',
  fields: {
    // Identificação do documento
    ide: {
      mod: { xpath: '/nfeProc/NFe/infNFe/ide/mod', type: 'string' },
      nNF: { xpath: '/nfeProc/NFe/infNFe/ide/nNF', type: 'string' },
      serie: { xpath: '/nfeProc/NFe/infNFe/ide/serie', type: 'string' },
      dhEmi: { xpath: '/nfeProc/NFe/infNFe/ide/dhEmi', type: 'string' },
      dhSaiEnt: { xpath: '/nfeProc/NFe/infNFe/ide/dhSaiEnt', type: 'string' },
      finNFe: { xpath: '/nfeProc/NFe/infNFe/ide/finNFe', type: 'string' },
      indPag: { xpath: '/nfeProc/NFe/infNFe/ide/indPag', type: 'string' }
    },
    
    // Emitente (empresa) - codigoEmpresa e codigoContribuinte
    emit: {
      CNPJ: { xpath: '/nfeProc/NFe/infNFe/emit/CNPJ', type: 'string' },
      xNome: { xpath: '/nfeProc/NFe/infNFe/emit/xNome', type: 'string' },
      IE: { xpath: '/nfeProc/NFe/infNFe/emit/IE', type: 'string' }
    },
    
    // Destinatário (parceiro/tomador)
    dest: {
      CNPJ: { xpath: '/nfeProc/NFe/infNFe/dest/CNPJ', type: 'string' },
      CPF: { xpath: '/nfeProc/NFe/infNFe/dest/CPF', type: 'string' },
      xNome: { xpath: '/nfeProc/NFe/infNFe/dest/xNome', type: 'string' },
      IE: { xpath: '/nfeProc/NFe/infNFe/dest/IE', type: 'string' },
      enderDest: {
        xLgr: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/xLgr', type: 'string' },
        nro: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/nro', type: 'string' },
        xCpl: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/xCpl', type: 'string' },
        xBairro: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/xBairro', type: 'string' },
        cMun: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/cMun', type: 'string' },
        CEP: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/CEP', type: 'string' },
        cPais: { xpath: '/nfeProc/NFe/infNFe/dest/enderDest/cPais', type: 'string' }
      }
    },
    
    // Totais da nota
    total: {
      ICMSTot: {
        vBC: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vBC', type: 'string' },
        vICMS: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vICMS', type: 'string' },
        vBCST: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vBCST', type: 'string' },
        vST: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vST', type: 'string' },
        vProd: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vProd', type: 'string' },
        vIPI: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vIPI', type: 'string' },
        vIPIDevol: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vIPIDevol', type: 'string' },
        vPIS: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vPIS', type: 'string' },
        vCOFINS: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vCOFINS', type: 'string' },
        vNF: { xpath: '/nfeProc/NFe/infNFe/total/ICMSTot/vNF', type: 'string' }
      }
    },
    
    // Chave de acesso
    protNFe: {
      chNFe: { xpath: '/nfeProc/protNFe/infProt/chNFe', type: 'string' }
    },
    
    // Itens da nota (array)
    det: {
      nItem: { xpath: '@nItem', type: 'string' },
      prod: {
        cProd: { xpath: 'prod/cProd', type: 'string' },
        xProd: { xpath: 'prod/xProd', type: 'string' },
        NCM: { xpath: 'prod/NCM', type: 'string' },
        CFOP: { xpath: 'prod/CFOP', type: 'string' },
        uTrib: { xpath: 'prod/uTrib', type: 'string' },
        qTrib: { xpath: 'prod/qTrib', type: 'string' },
        vUnTrib: { xpath: 'prod/vUnTrib', type: 'string' },
        vProd: { xpath: 'prod/vProd', type: 'string' }
      },
      imposto: {
        ICMS: {
          orig: { xpath: 'imposto/ICMS/*/orig', type: 'string' },
          CST: { xpath: 'imposto/ICMS/*/CST', type: 'string' },
          CSOSN: { xpath: 'imposto/ICMS/*/CSOSN', type: 'string' },
          vBC: { xpath: 'imposto/ICMS/*/vBC', type: 'string' },
          pICMS: { xpath: 'imposto/ICMS/*/pICMS', type: 'string' },
          vICMS: { xpath: 'imposto/ICMS/*/vICMS', type: 'string' },
          vBCST: { xpath: 'imposto/ICMS/*/vBCST', type: 'string' },
          vST: { xpath: 'imposto/ICMS/*/vICMSST', type: 'string' }
        },
        IPI: {
          CST: { xpath: 'imposto/IPI/*/CST', type: 'string' },
          vBC: { xpath: 'imposto/IPI/*/vBC', type: 'string' },
          pIPI: { xpath: 'imposto/IPI/*/pIPI', type: 'string' },
          vIPI: { xpath: 'imposto/IPI/*/vIPI', type: 'string' }
        },
        PIS: {
          CST: { xpath: 'imposto/PIS/*/CST', type: 'string' },
          vAliqProd: { xpath: 'imposto/PIS/*/vAliqProd', type: 'string' },
          qBCProd: { xpath: 'imposto/PIS/*/qBCProd', type: 'string' },
          vPIS: { xpath: 'imposto/PIS/*/vPIS', type: 'string' }
        },
        COFINS: {
          CST: { xpath: 'imposto/COFINS/*/CST', type: 'string' },
          vAliqProd: { xpath: 'imposto/COFINS/*/vAliqProd', type: 'string' },
          qBCProd: { xpath: 'imposto/COFINS/*/qBCProd', type: 'string' },
          vCOFINS: { xpath: 'imposto/COFINS/*/vCOFINS', type: 'string' }
        }
      }
    }
  }
};

// Mapeamento padrão para NFe Modelo 57 / CTe
export const cte57MappingV1_0_0 = {
  version: '1.0.0',
  modelo: '57',
  fields: {
    ide: {
      cUF: { xpath: '/CTe/infCte/ide/cUF', type: 'string' },
      mod: { xpath: '/CTe/infCte/ide/mod', type: 'string' },
      serie: { xpath: '/CTe/infCte/ide/serie', type: 'string' },
      nCT: { xpath: '/CTe/infCte/ide/nCT', type: 'string' },
      dEmi: { xpath: '/CTe/infCte/ide/dEmi', type: 'string' }
    },
    emit: {
      CNPJ: { xpath: '/CTe/infCte/emit/CNPJ', type: 'string' },
      xNome: { xpath: '/CTe/infCte/emit/xNome', type: 'string' }
    }
  }
};
