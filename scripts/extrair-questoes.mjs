// Separa as provas do ENADE em questões, com o gabarito oficial e o padrão de resposta, e
// grava docs-enade/dados/questoes.json. É a base da ingestão (uma questão por trecho, com os
// metadados) e do módulo de avaliação (as edições de teste).
//
//   npm run extrair-questoes
//
// Lê de docs-enade/ (fora do git):
//   provas/        o texto vem do ".txt" ao lado do PDF, gerado por scripts/extrair-texto-pdf.py
//                  (colunas na ordem certa e fontes de 2014 e 2017 decodificadas). Sem ele, do PDF.
//   gabaritos/     a letra correta de cada objetiva, ou ANULADA
//   padrao-respostas-discursivas/
//
// Os arquivos de cada edição são achados pelo ano no nome. O resultado também fica fora do
// git: é texto das provas do INEP, publicado sob CC BY-ND 3.0 (ver README).
//
// No fim, um relatório: quantas questões por edição, quantas objetivas têm as 5 alternativas e
// o gabarito, e a lista do que precisa de revisão à mão.
import fs from 'node:fs';
import path from 'node:path';
import { extractText } from 'unpdf';

const PASTA = process.argv[2] || './docs-enade';
const SAIDA = path.join(PASTA, 'dados', 'questoes.json');

// Edições que ficam fora do índice e servem só para a avaliação (README, "Fontes"): medem se o
// assistente generaliza para questões que nunca viu.
const EDICOES_DE_TESTE = [2017, 2021];

// ---------------------------------------------------------------- leitura

function acharArquivo(subpasta, ano) {
    const dir = path.join(PASTA, subpasta);
    if (!fs.existsSync(dir)) return null;
    const pdf = fs.readdirSync(dir).find((f) => f.toLowerCase().endsWith('.pdf') && f.includes(String(ano)));
    return pdf ? path.join(dir, pdf) : null;
}

// Páginas do arquivo: do ".txt" acompanhante, se houver, ou do PDF.
async function paginasDe(arquivoPdf) {
    const txt = arquivoPdf.replace(/\.pdf$/i, '.txt');
    if (fs.existsSync(txt)) return fs.readFileSync(txt, 'utf-8').replace(/^﻿/, '').split('\f');
    const { text } = await extractText(new Uint8Array(fs.readFileSync(arquivoPdf)));
    return (Array.isArray(text) ? text : [text]).map(String);
}

const LIGADURAS = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl' };

function normalizar(texto) {
    return texto
        .replace(/\r\n?/g, '\n')
        .normalize('NFC')
        .replace(/[ﬀ-ﬄ]/g, (c) => LIGADURAS[c])
        .replace(/­/g, '-') // hífen invisível que algumas fontes usam no lugar do hífen
        .replace(/[‐‑]/g, '-')
        .replace(/ /g, ' ')
        .replace(/[ \t]+$/gm, '')
        // Espaços repetidos no meio da linha (texto justificado); o recuo do começo fica, por causa
        // do código e do pseudocódigo.
        .replace(/(\S)[ \t]{2,}(?=\S)/g, '$1 ');
}

// Linhas que são da página, não da questão.
const RUIDO = [
    /^\*(\d{1,2}\*\*)?[A-Z]?\d{6,}\*$/, // código de barras: *R41201710*, *4**R2820214* (2021)
    /^\*\d{1,2}\*$/, // número da página no código de barras
    /^\d{1,2}$/, // número da página, linhas do rascunho
    /^(TECNOLOGIA EM )?AN[ÁA]LISE E DESENVOLVIMENTO DE SISTEMAS$/i,
    /^TECNOLOGIA EM$/i,
    /^CST em An[áa]lise e$/i,
    /^Desenvolvimento de Sistemas$/i,
    /^[ÁA]REA LIVRE$/i,
    /^RASCUNHO( [–-] QUEST[ÃA]O [\d-A-Z]+)?$/i,
    /^ENADE\s*\d{4}$/i,
    /^enade\d{4}/i,
    /^\[texto da página \d+ reconhecido por OCR\]$/,
];
const ehRuido = (linha) => RUIDO.some((r) => r.test(linha.trim()));

// ---------------------------------------------------------------- provas

// "QUESTÃO 12", "QUESTÃO DISCURSIVA 3", "QUESTÃO 9 – DISCURSIVA" (2008), no começo da linha.
const CABECALHO = /^[ \t]*QUEST[ÃA]O[ \t]+(DISCURSIVA[ \t]+)?(\d{1,2})\b([ \t]*[–-][ \t]*DISCURSIVA)?[ \t]*/gm;

const MARCA_DE_OCR = /^\[texto da página \d+ reconhecido por OCR\]/;

function separarQuestoes(paginas) {
    // No OCR, a página vem numa linha só: o cabeçalho da questão passa a começar uma linha.
    const ajustadas = paginas.map((p) => (MARCA_DE_OCR.test(p) ? p.replace(/\s(QUEST[ÃA]O (?:DISCURSIVA )?\d{1,2}\b)/g, '\n$1') : p));
    const paginasDeOcr = new Set(paginas.map((p, i) => (MARCA_DE_OCR.test(p) ? i + 1 : 0)).filter(Boolean));

    // Quebra de linha junto da quebra de página: o "^" das expressões só vale depois de "\n", e
    // um cabeçalho no topo da página vinha logo depois do "\f".
    const texto = normalizar(ajustadas.join('\n\f\n'));
    // O questionário de percepção, no fim, também numera "QUESTÃO 1" a "9": a prova acaba no
    // título dele ("da prova" ou, em 2008, "sobre a prova"). O último, porque a capa também o cita.
    const titulos = [...texto.matchAll(/QUESTION[ÁA]RIO DE PERCEP[ÇC][ÃA]O (DA|SOBRE A) PROVA/gi)];
    const fimDaProva = titulos.length ? titulos[titulos.length - 1].index : -1;
    const prova = fimDaProva > texto.length / 2 ? texto.slice(0, fimDaProva) : texto;

    const paginaDe = (pos) => prova.slice(0, pos).split('\f').length;
    const achados = [...prova.matchAll(CABECALHO)];
    return achados.map((m, i) => {
        const inicio = m.index + m[0].length;
        const fim = i + 1 < achados.length ? achados[i + 1].index : prova.length;
        const bruto = prova.slice(inicio, fim);
        const primeira = paginaDe(m.index);
        // Texto de OCR na questão: ela começa numa página de OCR, ou continua numa com conteúdo
        // (não só o cabeçalho da página, que cai no fim da questão anterior).
        const marca = bruto.search(/\[texto da página \d+ reconhecido por OCR\]/);
        const continuaNoOcr = marca >= 0 && bruto.slice(marca).split('\n').slice(1).some((l) => l.trim() && !ehRuido(l));
        const ocr = paginasDeOcr.has(primeira) || continuaNoOcr;
        return {
            numero: Number(m[2]),
            discursiva: Boolean(m[1] || m[3]),
            pagina: primeira,
            ocr,
            linhas: bruto.replace(/\f/g, '\n').split('\n').filter((l) => !ehRuido(l)),
        };
    });
}

// Alternativas: a última sequência A, B, C, D, E no começo de linha. Procurar de trás para
// frente evita confundir o artigo "A" do enunciado com a alternativa A.
const MARCADOR = /^[ \t]*([A-E])(?:[ \t]+|\)[ \t]*)(?=\S)/;

function separarAlternativas(linhas) {
    const marcas = linhas.map((l, i) => ({ i, letra: l.match(MARCADOR)?.[1] })).filter((m) => m.letra);
    const posicao = {};
    let limite = linhas.length;
    for (const letra of ['E', 'D', 'C', 'B', 'A']) {
        const m = [...marcas].reverse().find((x) => x.letra === letra && x.i < limite);
        if (!m) return null;
        posicao[letra] = m.i;
        limite = m.i;
    }
    const alternativas = {};
    const letras = ['A', 'B', 'C', 'D', 'E'];
    letras.forEach((letra, k) => {
        const de = posicao[letra];
        const ate = k < 4 ? posicao[letras[k + 1]] : linhas.length;
        const bloco = linhas.slice(de, ate);
        bloco[0] = bloco[0].replace(MARCADOR, '');
        alternativas[letra] = juntar(bloco);
    });
    return { enunciado: juntar(linhas.slice(0, posicao.A)), alternativas };
}

// Junta as linhas: quebra no meio da frase vira espaço; código (linha recuada) fica como está.
function juntar(linhas) {
    const saida = [];
    for (const linha of linhas) {
        const recuada = /^[ \t]{2,}/.test(linha);
        const anterior = saida[saida.length - 1];
        if (!linha.trim()) {
            if (anterior !== '') saida.push('');
        } else if (anterior && !recuada && !/^[ \t]{2,}/.test(anterior) && !/[.:;?!]$/.test(anterior)) {
            saida[saida.length - 1] = `${anterior} ${linha.trim()}`.replace(/(\w)- (\w)/g, '$1$2');
        } else {
            saida.push(recuada ? linha : linha.trim());
        }
    }
    return saida.join('\n').trim();
}

// ---------------------------------------------------------------- gabaritos e padrões

function lerGabarito(paginas) {
    const gabarito = new Map();
    const LINHA = /^\s*(?:QUEST[ÃA]O\s+)?(DISCURSIVA\s+)?(\d{1,2})\s*-?\s*(A|B|C|D|E|ANULADA|Discursiva|\*\*\*)\s*$/gim;
    for (const m of normalizar(paginas.join('\n')).matchAll(LINHA)) {
        if (m[1] || m[3] === '***' || /discursiva/i.test(m[3])) continue;
        gabarito.set(Number(m[2]), m[3].toUpperCase());
    }
    return gabarito;
}

// Padrão de resposta de cada discursiva, pelo número. Cada ano organiza o documento de um jeito:
// com "QUESTÃO DISCURSIVA N" (2011, 2021), "Questão 38" e "Discursiva 39" (2008) ou só
// "PADRÃO DE RESPOSTA" na ordem das discursivas (2014, 2017). `discursivas` são os números das
// discursivas da prova, na ordem: pela ordem, só se o número de blocos bater com elas.
function lerPadroes(paginas, discursivas) {
    const texto = normalizar(paginas.join('\n'));
    const padroes = new Map();
    const cabecalhos = [...texto.matchAll(/^\s*(?:QUEST[ÃA]O\s+(?:DISCURSIVA\s+)?|DISCURSIVA\s+)(\d{1,2})\b.*$/gim)];
    if (cabecalhos.length) {
        cabecalhos.forEach((m, i) => {
            const bloco = texto.slice(m.index + m[0].length, cabecalhos[i + 1]?.index ?? texto.length);
            const corte = bloco.search(/PADR[ÃA]O DE RESPOSTA/i);
            const resposta = corte >= 0 ? bloco.slice(corte).replace(/^PADR[ÃA]O DE RESPOSTA\s*/i, '') : bloco;
            padroes.set(Number(m[1]), { texto: juntar(resposta.split('\n').filter((l) => !ehRuido(l))), anulada: /anulada/i.test(m[0]) });
        });
        return padroes;
    }
    // "P" separado do resto: em 2014, o título usa uma letra capitular.
    const blocos = texto.split(/^\s*P\s*\n?\s*ADR[ÃA]O DE RESPOSTA\s*$/gim).slice(1);
    if (blocos.length !== discursivas.length) {
        console.warn(`   ⚠️ ${blocos.length} padrões de resposta para ${discursivas.length} discursivas: nenhum foi associado, para não trocar um pelo outro.`);
        return padroes;
    }
    blocos.forEach((b, i) => padroes.set(discursivas[i], { texto: juntar(b.split('\n').filter((l) => !ehRuido(l))), anulada: false }));
    return padroes;
}

// ---------------------------------------------------------------- montagem

// Formação geral: as 8 primeiras objetivas e as 2 primeiras discursivas. Em 2008 a numeração é
// única (1 a 40, discursivas no meio), e a formação geral vai até a questão 10.
const formacaoGeral = (ano, q) => (ano === 2008 ? q.numero <= 10 : q.discursiva ? q.numero <= 2 : q.numero <= 8);

const REFERE_FIGURA = /\b(figura|imagem|diagrama|gr[áa]fico|ilustra[çc][ãa]o|esquema|mapa|charge|tirinha)\b/i;

async function montarEdicao(ano) {
    const arquivos = {
        prova: acharArquivo('provas', ano),
        gabarito: acharArquivo('gabaritos', ano),
        padrao: acharArquivo('padrao-respostas-discursivas', ano),
    };
    if (!arquivos.prova) return null;

    const questoesBrutas = separarQuestoes(await paginasDe(arquivos.prova));
    const gabarito = arquivos.gabarito ? lerGabarito(await paginasDe(arquivos.gabarito)) : new Map();
    const numerosDasDiscursivas = [...new Set(questoesBrutas.filter((q) => q.discursiva).map((q) => q.numero))];
    const padroes = arquivos.padrao ? lerPadroes(await paginasDe(arquivos.padrao), numerosDasDiscursivas) : new Map();
    const conjunto = EDICOES_DE_TESTE.includes(ano) ? 'teste' : 'indice';

    const vistas = new Set();
    const questoes = [];
    for (const q of questoesBrutas) {
        const id = `${ano}-${q.discursiva ? 'D' : 'Q'}${String(q.numero).padStart(2, '0')}`;
        if (vistas.has(id)) continue; // cabeçalho repetido (questão que continua na página seguinte)
        vistas.add(id);

        const base = {
            id,
            ano,
            numero: q.numero,
            tipo: q.discursiva ? 'discursiva' : 'objetiva',
            componente: formacaoGeral(ano, q) ? 'formacao-geral' : 'especifico',
            conjunto,
            fonte: path.basename(arquivos.prova),
            pagina: q.pagina,
        };
        const revisar = [];
        if (q.ocr) revisar.push('texto reconhecido por OCR: conferir com o PDF');

        if (q.discursiva) {
            const padrao = padroes.get(q.numero);
            if (!padrao) revisar.push('sem padrão de resposta');
            const enunciado = juntar(q.linhas);
            if (REFERE_FIGURA.test(enunciado)) revisar.push('cita figura ou diagrama, que não vem no texto');
            questoes.push({ ...base, enunciado, padraoDeResposta: padrao?.texto ?? null, anulada: padrao?.anulada ?? false, revisar });
            continue;
        }

        const partes = separarAlternativas(q.linhas);
        const gab = gabarito.get(q.numero) ?? null;
        // Quase sempre alternativas que são figuras (obras de arte, diagramas) ou código com as
        // letras numa coluna à parte: o gabarito vale, mas a questão não se apresenta só em texto.
        if (!partes) revisar.push('alternativas não separadas (figura ou código?): ver no PDF');
        if (!gab) revisar.push('sem gabarito');
        const enunciado = partes?.enunciado ?? juntar(q.linhas);
        if (REFERE_FIGURA.test(enunciado)) revisar.push('cita figura ou diagrama, que não vem no texto');
        questoes.push({
            ...base,
            enunciado,
            alternativas: partes?.alternativas ?? null,
            gabarito: gab === 'ANULADA' ? null : gab,
            anulada: gab === 'ANULADA',
            revisar,
        });
    }
    return { ano, conjunto, arquivos: Object.fromEntries(Object.entries(arquivos).map(([k, v]) => [k, v && path.basename(v)])), questoes };
}

// ---------------------------------------------------------------- principal

const anos = [...new Set(
    fs.readdirSync(path.join(PASTA, 'provas')).map((f) => f.match(/(20\d\d)/)?.[1]).filter(Boolean).map(Number),
)].sort();

const edicoes = [];
for (const ano of anos) {
    const e = await montarEdicao(ano);
    if (e) edicoes.push(e);
}
const questoes = edicoes.flatMap((e) => e.questoes);

fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, JSON.stringify({
    geradoEm: new Date().toISOString(),
    edicoesDeTeste: EDICOES_DE_TESTE,
    edicoes: edicoes.map(({ questoes: qs, ...e }) => ({ ...e, total: qs.length })),
    questoes,
}, null, 2));

// Relatório
console.log(`\n${questoes.length} questões em ${SAIDA}\n`);
console.log('ano   conjunto  objetivas  c/ 5 alternativas  c/ gabarito  anuladas  discursivas  c/ padrão  revisar');
for (const e of edicoes) {
    const obj = e.questoes.filter((q) => q.tipo === 'objetiva');
    const disc = e.questoes.filter((q) => q.tipo === 'discursiva');
    console.log([
        String(e.ano).padEnd(5), e.conjunto.padEnd(9),
        String(obj.length).padStart(9),
        String(obj.filter((q) => q.alternativas).length).padStart(18),
        String(obj.filter((q) => q.gabarito).length).padStart(12),
        String(obj.filter((q) => q.anulada).length).padStart(9),
        String(disc.length).padStart(12),
        String(disc.filter((q) => q.padraoDeResposta).length).padStart(10),
        String(e.questoes.filter((q) => q.revisar.length).length).padStart(8),
    ].join(' '));
}
const problemas = questoes.filter((q) => q.revisar.some((r) => !r.startsWith('cita figura')));
if (problemas.length) {
    console.log('\nPrecisam de revisão (além das que citam figura):');
    for (const q of problemas) console.log(`  ${q.id} (p. ${q.pagina}): ${q.revisar.join('; ')}`);
}
