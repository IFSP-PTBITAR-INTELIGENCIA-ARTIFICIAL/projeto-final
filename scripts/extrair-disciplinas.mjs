// Separa os planos de ensino do PPC do curso (2023) em disciplinas e grava
// docs-enade/dados/disciplinas.json. Serve para o assistente ligar cada questão do ENADE às
// disciplinas do curso ("isso se estuda em Estrutura de Dados, no 3º semestre").
//
//   npm run extrair-disciplinas
//
// Lê o texto do PPC de docs-enade/ppc/, do ".txt" ao lado do PDF. O PDF é digitalizado (imagem),
// então o texto vem do OCR: gere-o antes com scripts/ocr-pdf.ps1 (Windows).
//
// Nome, código, semestre e aulas por semana vêm da estrutura curricular (Figuras 1 e 2 do PPC), copiada abaixo: no
// OCR, a tabela sai coluna por coluna e com erros ("ADMIN19RAÇÃO"). Do texto saem as seções de
// cada plano de ensino: conhecimentos essenciais, ementa, objetivos, conteúdo programático e
// bibliografias. O relatório no fim aponta o que não foi achado.
import fs from 'node:fs';
import path from 'node:path';

const PASTA = process.argv[2] || './docs-enade';
const SAIDA = path.join(PASTA, 'dados', 'disciplinas.json');

// Estrutura curricular do PPC (semestre, código, nome, aulas por semana), na ordem em que os
// planos de ensino aparecem. As optativas (Pesquisa Operacional I e Libras I) não têm plano de
// ensino no PPC.
const MATRIZ = [
    [1, 'PTBALPR', 'Algoritmos e Programação', 4],
    [1, 'PTBARQC', 'Arquitetura de Computadores', 2],
    [1, 'PTBEMPD', 'Empreendedorismo e Inovação', 2],
    [1, 'PTBFMCA', 'Fundamentos Matemáticos para Computação', 4],
    [1, 'PTBAIOT', 'Internet das Coisas', 2],
    [1, 'PTBLPTX', 'Leitura e Produção Textual', 2],
    [1, 'PTBPEX1', 'Projeto de Extensão I', 4],
    [2, 'PTBEGSW', 'Engenharia de Software', 4],
    [2, 'PTBGPJS', 'Gestão de Projetos', 2],
    [2, 'PTBIADM', 'Introdução à Administração', 2],
    [2, 'PTBIBDA', 'Introdução a Banco de Dados', 4],
    [2, 'PTBPOAO', 'Programação Orientada a Objetos', 4],
    [2, 'PTBPEX2', 'Projeto de Extensão II', 2],
    [2, 'PTBSOPA', 'Sistemas Operacionais', 2],
    [3, 'PTBDWBC', 'Desenvolvimento Web: Cliente', 4],
    [3, 'PTBAPSS', 'Análise e Projeto de Sistemas', 4],
    [3, 'PTBETDP', 'Estatística Descritiva e Probabilidade', 2],
    [3, 'PTBEDDA', 'Estruturas de Dados', 4],
    [3, 'PTBPABD', 'Programação e Administração de Banco de Dados', 4],
    [3, 'PTBPEX3', 'Projeto de Extensão III', 2],
    [4, 'PTBDSWS', 'Desenvolvimento Web: Servidor', 4],
    [4, 'PTBTEES', 'Tópicos Emergentes em Engenharia de Software', 4],
    [4, 'PTBETIN', 'Estatística Inferencial', 2],
    [4, 'PTBGSTI', 'Gestão de Tecnologia da Informação', 2],
    [4, 'PTBPEX4', 'Projeto de Extensão IV', 2],
    [4, 'PTBRDCO', 'Redes de Computadores', 4],
    [4, 'PTBSINF', 'Sistemas de Informação', 2],
    [5, 'PTBADOP', 'Ambiente de Desenvolvimento e Operações', 2],
    [5, 'PTBDAMS', 'Desenvolvimento de APIs e Microsserviços', 2],
    [5, 'PTBDDMA', 'Desenvolvimento para Dispositivos Móveis', 4],
    [5, 'PTBENGD', 'Engenharia de Dados', 4],
    [5, 'PTBAIHC', 'Interação Humano-Computador', 2],
    [5, 'PTBPEX5', 'Projeto de Extensão V', 2],
    [5, 'PTBSEGS', 'Segurança de Sistemas', 4],
    [6, 'PTBCIDD', 'Ciência de Dados', 4],
    [6, 'PTBACNV', 'Computação em Nuvem', 2],
    [6, 'PTBITAR', 'Inteligência Artificial', 4],
    [6, 'PTBPEX6', 'Projeto de Extensão VI', 4],
    [6, 'PTBTQSW', 'Teste e Qualidade de Software', 2],
    [6, 'PTBTPEP', 'Tópicos Especiais', 4],
];

// Duração da aula e semanas do semestre (PPC, estrutura curricular).
const MINUTOS_DA_AULA = 50;
const SEMANAS_POR_SEMESTRE = 20;

// ---------------------------------------------------------------- leitura

function acharTexto() {
    const dir = path.join(PASTA, 'ppc');
    const txt = fs.existsSync(dir) && fs.readdirSync(dir).find((f) => /\.txt$/i.test(f) && !/\.ocr\.txt$/i.test(f));
    if (!txt) {
        console.error(`Nenhum texto do PPC em ${dir}. Gere-o com scripts/ocr-pdf.ps1 (o PDF é digitalizado).`);
        process.exit(1);
    }
    return path.join(dir, txt);
}

// Cabeçalho e rodapé de cada página, com os erros do OCR ("ANÁUSE E DESENVOCVIMENTO").
const CABECALHO = /^\W{0,3}(?:o\s+)?SÃO PAULO PIRITUBA TECNOLOGIA EM \S+ E \S+ DE SISTEMAS\s*/;
// O OCR às vezes põe uma palavra solta entre o rodapé e o número ("Sistemas em: 172").
const RODAPE = /\s*Projeto Pedagógico do Curso de Tecnologia em Análise e Desenvolvimento de Sistemas(?:\s+\S{1,4}){0,2}\s+\d+\s*$/;
// Logotipo do instituto no alto do primeiro plano de ensino de cada disciplina, com restos do OCR
// ("INSTITUTO FEDERAL aaa DE EDUCAÇÃO"). Fica no fim do bloco da disciplina anterior.
const LOGOTIPO = /INSTITUTO FEDERAL (?:\S{1,4} )?DE EDUCA[\s\S]*$/;
// Título da subseção do semestre seguinte ("19.2. 2º Semestre", que o OCR lê "20 Semestre").
const TITULO_DO_SEMESTRE = /\s*\b\d{2}\.\d\.\s*\d{1,2}\s*Semestre\b/g;
// Restos do logotipo depois do último ponto ("2010. ona", "2006.535 p. oan ao").
const RESTOS_NO_FIM = /([.\d>)])(?:\s+[a-z]{1,3})+\s*$/;

function paginasLimpas(arquivo) {
    return fs.readFileSync(arquivo, 'utf-8').replace(/^﻿/, '').split('\f')
        .map((p) => p.normalize('NFC').replace(/\s+/g, ' ').trim().replace(CABECALHO, '').replace(RODAPE, ''));
}

// ---------------------------------------------------------------- planos de ensino

const INICIO = /1\s*-\s*IDENTIFICA[ÇC][ÃA]O/g;
const FIM = /\b20\.\s*DIPLOMAS E CERTIFICADOS/;

const SECOES = [
    ['conhecimentosEssenciais', /2\s*-\s*CONHECIMENTOS ESSENCIAIS DO CURR[IÍ]CULO DE REFER[EÊ]NCIA:?/i],
    ['ementa', /3\s*-\s*EMENTA:?/i],
    ['objetivos', /4\s*-\s*OBJETIVOS:?/i],
    ['conteudoProgramatico', /5\s*-\s*CONTE[UÚ]DO PROGRAM[AÁ]TICO:?/i],
    ['bibliografiaBasica', /6\s*-\s*BIBLIOGRAFIA B[AÁ]SICA:?/i],
    ['bibliografiaComplementar', /7\s*-\s*BIBLIOGRAFIA COMPLEMENTAR:?/i],
];

// Marcadores de lista que o OCR lê como "0", "o", "V" ou "•" ("V Capacitar o aluno..."),
// sempre antes de maiúscula. "0" e "•" valem em qualquer lugar; "o" e "V" só no começo de um item
// (depois de ponto, dois-pontos ou ponto e vírgula), porque no meio da frase são palavra ("o
// Brasil") ou número romano ("Extensão V"). Viram itens de lista, um por linha.
const MARCADOR = /(^|[.:;]\s+|\s)(?:[0•]|(?<=^|[.:;]\s+)[oV])\s+(?=[A-ZÀ-Ú])/g;
// Nos conhecimentos essenciais, cada grupo também começa uma linha, e o "o" antes de maiúscula
// é sempre marcador: o texto é uma lista de tópicos.
const MARCADOR_NOS_TOPICOS = /\s+o\s+(?=[A-ZÀ-Ú])/g;

function limpar(texto, campo) {
    let s = texto.replace(/\s+/g, ' ').trim().replace(RESTOS_NO_FIM, '$1');
    if (campo === 'conhecimentosEssenciais') {
        s = s.replace(/^[•0o]\s+/, '')
            .replace(MARCADOR_NOS_TOPICOS, ' • ')
            .replace(/\s*(?:[•0o]\s+)?Grupo de conhecimentos:\s*/g, '\n');
    }
    return s.replace(MARCADOR, (m, antes) => (/[.:;]/.test(antes) ? antes.trimEnd() : '') + '\n- ')
        .replace(/^\s+/, '');
}

// Em algumas páginas, o OCR leu os tópicos dos conhecimentos essenciais depois do título da
// ementa: no lugar deles ficam só os marcadores ("Sistemas Operacionais o o o o"), e a ementa
// começa pelos tópicos ("Gerenciamento de processos. Threads. ... O componente curricular
// aborda..."). Os tópicos voltam para os conhecimentos: são o que vem antes do texto da ementa.
const SO_MARCADORES_NO_FIM = /(?:\s+[•0o])+\s*$/;
// A de Algoritmos e Programação começa por "Desenvolvimento do raciocínio lógico".
const INICIO_DA_EMENTA = /\b(?:(?:O|Este|Esta|A) (?:componente curricular|disciplina)|Desenvolvimento do raciocínio)\b/;

function devolverTopicos(secoes) {
    const { conhecimentosEssenciais: conh, ementa } = secoes;
    if (!conh || !ementa || !SO_MARCADORES_NO_FIM.test(conh)) return false;
    const corte = ementa.search(INICIO_DA_EMENTA);
    if (corte <= 0) return false;
    const topicos = ementa.slice(0, corte).trim().split(/(?<=[.;])\s+/).map((t) => `o ${t}`).join(' ');
    secoes.conhecimentosEssenciais = `${conh.replace(SO_MARCADORES_NO_FIM, '')} ${topicos}`;
    secoes.ementa = ementa.slice(corte);
    return true;
}

function secoesDe(bloco) {
    const achadas = SECOES
        .map(([campo, re]) => {
            const m = re.exec(bloco);
            return m && { campo, inicio: m.index, fimDoTitulo: m.index + m[0].length };
        })
        .filter(Boolean)
        .sort((a, b) => a.inicio - b.inicio);
    const brutas = {};
    achadas.forEach((s, i) => {
        brutas[s.campo] = bloco.slice(s.fimDoTitulo, achadas[i + 1]?.inicio ?? bloco.length).replace(/\s+/g, ' ').trim();
    });
    const topicosDevolvidos = devolverTopicos(brutas);
    const secoes = Object.fromEntries(Object.entries(brutas).map(([campo, t]) => [campo, limpar(t, campo)]));
    return { secoes, topicosDevolvidos };
}

function identificacao(bloco) {
    const ident = bloco.slice(0, bloco.search(/2\s*-\s*CONHECIMENTOS|3\s*-\s*EMENTA/i));
    const codigo = ident.match(/C[óo]digo:\s*([A-Z0-9]{7})/);
    const laboratorio = /\(\s*X\s*\)\s*SIM/i.test(ident) ? true : /\(\s*X\s*\)\s*N[ÃA]O/i.test(ident) ? false : null;
    return { codigoNoTexto: codigo?.[1] ?? null, laboratorio };
}

// ---------------------------------------------------------------- principal

const arquivo = acharTexto();
const paginas = paginasLimpas(arquivo);

// Página de cada posição do texto, para registrar onde cada plano começa.
let texto = '';
const inicioDaPagina = [];
for (const p of paginas) {
    inicioDaPagina.push(texto.length);
    texto += p + ' ';
}
const paginaEm = (pos) => inicioDaPagina.findLastIndex((ini) => ini <= pos) + 1;

const inicios = [...texto.matchAll(INICIO)].map((m) => m.index);
const fim = texto.search(FIM);
const problemas = [];
const corrigidas = [];
if (inicios.length !== MATRIZ.length) {
    problemas.push(`achados ${inicios.length} planos de ensino; a estrutura curricular tem ${MATRIZ.length}. Os nomes podem ter saído trocados.`);
}

const disciplinas = MATRIZ.map(([semestre, codigo, nome, aulasPorSemana], i) => {
    const aulas = aulasPorSemana * SEMANAS_POR_SEMESTRE;
    const ini = inicios[i];
    if (ini === undefined) {
        problemas.push(`${codigo} ${nome}: plano de ensino não achado.`);
        return { codigo, nome, semestre, aulasPorSemana, aulas };
    }
    const bloco = texto.slice(ini, inicios[i + 1] ?? (fim > ini ? fim : texto.length)).replace(LOGOTIPO, '').replace(TITULO_DO_SEMESTRE, '');
    const { codigoNoTexto, laboratorio } = identificacao(bloco);
    const { secoes, topicosDevolvidos } = secoesDe(bloco);
    if (topicosDevolvidos) corrigidas.push(codigo);

    // Confere a ordem: o código do texto, quando o OCR o leu, deve ser o da matriz.
    if (codigoNoTexto && codigoNoTexto !== codigo && /^PTB[A-Z0-9]{4}$/.test(codigoNoTexto)
        && MATRIZ.some(([, c]) => c === codigoNoTexto)) {
        problemas.push(`${codigo} ${nome}: o texto traz o código ${codigoNoTexto}. Ordem dos planos diferente da matriz?`);
    }
    for (const [campo] of SECOES) {
        if (!secoes[campo]) problemas.push(`${codigo} ${nome}: seção "${campo}" não achada.`);
    }

    return {
        codigo,
        nome,
        semestre,
        aulasPorSemana,
        aulas,
        horas: Math.round((aulas * MINUTOS_DA_AULA) / 6) / 10,
        laboratorio,
        pagina: paginaEm(ini),
        ...secoes,
    };
});

fs.mkdirSync(path.dirname(SAIDA), { recursive: true });
fs.writeFileSync(SAIDA, JSON.stringify({
    fonte: path.basename(arquivo),
    geradoEm: new Date().toISOString(),
    observacao: 'Texto obtido por OCR do PPC digitalizado: pode ter erros de leitura.',
    disciplinas,
}, null, 2) + '\n');

console.log(`${SAIDA}: ${disciplinas.length} disciplinas.\n`);
console.log('Sem.  Código   Pág.  Aulas  Ementa  Conteúdo  Bibliografia  Disciplina');
for (const d of disciplinas) {
    const n = (s) => String(s?.length ?? 0).padStart(6);
    console.log(`${String(d.semestre).padStart(3)}   ${d.codigo}  ${String(d.pagina ?? '-').padStart(4)}  ${String(d.aulas ?? '-').padStart(5)}  ${n(d.ementa)}  ${n(d.conteudoProgramatico).padStart(8)}  ${n((d.bibliografiaBasica ?? '') + (d.bibliografiaComplementar ?? '')).padStart(12)}  ${d.nome}`);
}
if (corrigidas.length) {
    console.log(`\nTópicos dos conhecimentos essenciais que o OCR pôs na ementa, devolvidos: ${corrigidas.join(', ')}.`);
}
if (problemas.length) {
    console.log(`\nPara revisar (${problemas.length}):`);
    for (const p of problemas) console.log(`  ${p}`);
} else {
    console.log('\nTodas as disciplinas com as seis seções.');
}
