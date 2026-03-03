"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cte57MappingV1_0_0 = exports.nfe55MappingV1_0_0 = void 0;
// Mapeamento padrão para NFe Modelo 55 - será expandido conforme necessário
exports.nfe55MappingV1_0_0 = {
    version: '1.0.0',
    modelo: '55',
    fields: {
        // Raiz
        ide: {
            cUF: { xpath: '/NFe/infNFe/ide/cUF', type: 'string' },
            natOp: { xpath: '/NFe/infNFe/ide/natOp', type: 'string' },
            mod: { xpath: '/NFe/infNFe/ide/mod', type: 'string' },
            serie: { xpath: '/NFe/infNFe/ide/serie', type: 'string' },
            nNF: { xpath: '/NFe/infNFe/ide/nNF', type: 'string' },
            dEmi: { xpath: '/NFe/infNFe/ide/dEmi', type: 'string' },
            dSaiEnt: { xpath: '/NFe/infNFe/ide/dSaiEnt', type: 'string' }
        },
        emit: {
            CNPJ: { xpath: '/NFe/infNFe/emit/CNPJ', type: 'string' },
            xNome: { xpath: '/NFe/infNFe/emit/xNome', type: 'string' }
        },
        dest: {
            CNPJ: { xpath: '/NFe/infNFe/dest/CNPJ', type: 'string' },
            xNome: { xpath: '/NFe/infNFe/dest/xNome', type: 'string' }
        }
    }
};
// Mapeamento padrão para NFe Modelo 57 / CTe
exports.cte57MappingV1_0_0 = {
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
//# sourceMappingURL=index.js.map