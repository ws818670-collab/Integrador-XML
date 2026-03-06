const fs = require('fs');
const xml2js = require('xml2js');

const xmlPath = 'c:\\Users\\William.Santos\\Downloads\\35260244737358000258550020000001001513182993-procNFe.xml';
const xmlContent = fs.readFileSync(xmlPath, 'utf8');

const parser = new xml2js.Parser({ 
  explicitArray: false,
  mergeAttrs: true 
});

parser.parseString(xmlContent, (err, result) => {
  if (err) {
    console.error('❌ Erro ao parsear XML:', err);
    process.exit(1);
  }

  // Extrair dados principais
  const nfeProc = result.nfeProc;
  const nfe = nfeProc.NFe;
  const infNFe = nfe.infNFe;
  
  const ide = infNFe.ide;
  const emit = infNFe.emit;
  const dest = infNFe.dest;
  const total = infNFe.total;
  const pag = infNFe.pag;
  const det = infNFe.det;
  
  // Construir JSON estruturado
  const jsonOutput = {
    tipo: 'NF-e',
    modelo: ide.mod,
    serie: ide.serie,
    numeroDocumento: ide.nNF,
    chaveNFe: infNFe.Id,
    dataEmissao: ide.dhEmi,
    naturezaOperacao: ide.natOp,
    
    emitente: {
      razaoSocial: emit.xNome,
      cnpj: emit.CNPJ,
      inscricaoEstadual: emit.IE,
      endereco: {
        endereco: emit.enderEmit.xLgr,
        numero: emit.enderEmit.nro,
        complemento: emit.enderEmit.xCpl || '',
        bairro: emit.enderEmit.xBairro,
        municipio: emit.enderEmit.xMun,
        uf: emit.enderEmit.UF,
        cep: emit.enderEmit.CEP,
        pais: emit.enderEmit.xPais,
        codigoIBGEMunicipio: emit.enderEmit.cMun
      }
    },
    
    destinatario: {
      razaoSocial: dest?.xNome || '',
      cnpj: dest?.CNPJ || '',
      inscricaoEstadual: dest?.IE || '',
      endereco: {
        endereco: dest?.enderDest?.xLgr || '',
        numero: dest?.enderDest?.nro || '',
        complemento: dest?.enderDest?.xCpl || '',
        bairro: dest?.enderDest?.xBairro || '',
        municipio: dest?.enderDest?.xMun || '',
        uf: dest?.enderDest?.UF || '',
        cep: dest?.enderDest?.CEP || '',
        codigoIBGEMunicipio: dest?.enderDest?.cMun || ''
      }
    },
    
    totalizadores: {
      valorMercadorias: total?.ICMSTot?.vItem02 || '0',
      valorServicos: total?.ICMSTot?.vServ || '0',
      valorDocumento: total?.ICMSTot?.vNF || '0',
      baseICMS: total?.ICMSTot?.vBC || '0',
      icms: total?.ICMSTot?.vICMS || '0',
      icmsST: total?.ICMSTot?.vST || '0',
      ipi: total?.ICMSTot?.vIPI || '0',
      pis: total?.ICMSTot?.vPIS || '0',
      cofins: total?.ICMSTot?.vCOFINS || '0'
    },
    
    pagamento: {
      tipoPagamento: pag?.detPag?.tPag || '',
      valorPago: pag?.detPag?.vPag || '0'
    },
    
    itens: Array.isArray(det) ? det.map((item, idx) => ({
      numeroSequencia: idx + 1,
      codigo: item.prod.code,
      descricao: item.prod.xProd,
      ncm: item.prod.NCM,
      unidadeMedida: item.prod.uMed,
      quantidade: item.prod.qCom,
      valorUnidade: item.prod.vUnCom,
      valorTotal: item.prod.vItem,
      cfop: item.prod.CFOP,
      imposto: {
        icms: {
          situacaoTributaria: item.imposto?.ICMS?.[Object.keys(item.imposto.ICMS)[0]]?.orig || '',
          aliquota: item.imposto?.ICMS?.[Object.keys(item.imposto.ICMS)[0]]?.pICMS || '0',
          baseCalculo: item.imposto?.ICMS?.[Object.keys(item.imposto.ICMS)[0]]?.vBC || '0',
          valor: item.imposto?.ICMS?.[Object.keys(item.imposto.ICMS)[0]]?.vICMS || '0'
        }
      }
    })) : []
  };
  
  console.log('✅ XML CONVERTIDO PARA JSON COM SUCESSO!\n');
  console.log(JSON.stringify(jsonOutput, null, 2));
  
  // Salvar em arquivo
  fs.writeFileSync(
    'c:\\Users\\William.Santos\\Downloads\\35260244737358000258550020000001001513182993-convertido.json',
    JSON.stringify(jsonOutput, null, 2)
  );
  console.log('\n💾 JSON salvo em: c:\\Users\\William.Santos\\Downloads\\35260244737358000258550020000001001513182993-convertido.json');
});
