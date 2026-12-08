// Monta a base do chat no Pinecone: os trechos que a busca encontra e que vão para a IA.
//
//   npm run ingerir                 → só mostra o que seria gravado (não gasta cota)
//   npm run ingerir -- --gravar     → gera os embeddings e grava
//   npm run ingerir -- --gravar --namespace teste-x   → grava em outro namespace, para testar
//                                                       uma mudança sem tocar na base em uso
//   npm run ingerir -- --gravar --tipo guia          → grava (e limpa) só os trechos de um tipo
//                                                       (questao, disciplina, ppc, portaria, guia),
//                                                       sem gerar de novo os vetores dos outros
//
// Entram na base, cada um com um rótulo que diz de onde veio ("ENADE 2014, questão 12"):
//   1. As questões das edições do índice (2008, 2011, 2014), uma por trecho, com as alternativas e
//      o gabarito oficial (ou o padrão de resposta, nas discursivas). Vêm de
//      docs-enade/dados/questoes.json (npm run extrair-questoes), com o tema, as palavras-chave
//      e as disciplinas de docs-enade/dados/temas.json (npm run gerar-temas) no começo. As
//      edições de teste (2017 e 2021) ficam de fora: servem para medir se o assistente
//      generaliza (README, "Fontes").
//   2. As disciplinas do PPC, uma por trecho, e a matriz curricular (as disciplinas de cada
//      semestre), de docs-enade/dados/disciplinas.json (npm run extrair-disciplinas).
//   3. O resto do PPC (perfil do egresso, objetivos, avaliação, estágio...), em trechos de
//      frases inteiras. Ficam de fora a capa e o sumário, a matriz em imagem (que sai ilegível
//      do OCR), os planos de ensino (já estão no item 2), a equipe de trabalho (nomes e currículos
//      de pessoas, que não ajudam a estudar) e as listas de legislação e referências.
//   4. A Portaria INEP nº 169/2026, com as diretrizes da prova de ADS a partir de 2026, um
//      artigo por trecho (os curtos se juntam).
//   5. O guia orientativo do IFSP para os concluintes do ENADE 2026 (datas, questionário, dia da
//      prova, dispensa), recebido do professor, um trecho por assunto. A avaliação não o
//      usa (scripts/avaliar.mjs): ele entrou depois de a avaliação começar.
//   6. A página do gov.br sobre o ENADE, do Inep (etapas, documentos, dispensa, resultados), um
//      trecho por etapa, com o mesmo tipo do guia.
//
// Cada trecho tem um id fixo (questao-2014-Q12, disciplina-PTBEDDA, ppc-012, portaria-169-03,
// guia-enade-2026-02).
// Gravar de novo sobrescreve; ids deste script que não saem mais (uma questão que deixou de ser
// extraída, um trecho a menos do PPC) são apagados no fim. Ids de outros formatos no namespace
// não são tocados, e o índice tem outros namespaces (o do CultivAI) que este script nunca lê.
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { extractText } from 'unpdf';
import { NAMESPACE_DA_BASE, gerarEmbeddings } from '../src/lib/embeddings.mjs';
import { acharTextoDoPpc, paginasDoPpc } from './lib/ppc.mjs';
dotenv.config({ path: '.env.local', quiet: true });

const args = process.argv.slice(2);
const opcao = (nome) => { const i = args.indexOf(nome); return i >= 0 ? args[i + 1] : undefined; };
const GRAVAR = args.includes('--gravar');
const NAMESPACE = opcao('--namespace') || NAMESPACE_DA_BASE;
const SO_O_TIPO = opcao('--tipo');
const PASTA = './docs-enade';

const ARQUIVO_DO_PPC = 'PPC - PLANO PEDAGÓGICO DE CURSO.pdf';
const ARQUIVO_DA_PORTARIA = 'Portaria-inep-169-2026-04-14.pdf';
const ARQUIVO_DO_GUIA = 'Guia-Enade-2026-concluintes-IFSP.pdf';

// Páginas do PPC (do PDF) que entram como texto corrido. As que faltam: 1 e 3 a 5 (capa e
// sumário), 33 e 34 (matriz curricular em imagem), 88 a 95 (equipe de trabalho), 103 a 187
// (planos de ensino, que entram por disciplina) e 189 a 196 (legislação, referências e a folha
// de assinatura do documento).
const PAGINAS_DO_PPC = [[2, 2], [6, 32], [35, 87], [96, 102], [188, 188]];
// Tamanho dos trechos de texto corrido, em caracteres
const TAMANHO_DO_TRECHO = 1200;

// Prefixos dos ids gravados por este script: só eles são apagados quando sobram.
const PREFIXOS = ['questao-', 'disciplina-', 'ppc-', 'portaria-', 'guia-'];

// ---------------------------------------------------------------- trechos

const COMPONENTE = { geral: 'formação geral', especifico: 'componente específico' };

function trechosDasQuestoes() {
    const { questoes } = lerJson('questoes.json', 'npm run extrair-questoes');
    // Tema, palavras-chave e disciplinas de cada questão (npm run gerar-temas). Vão no começo do
    // trecho, para a busca achar a questão pelo assunto mesmo quando o texto dela é quase todo
    // figura ou código. Sem o arquivo, as questões entram só com o texto.
    const arquivoDeTemas = path.join(PASTA, 'dados', 'temas.json');
    const temas = fs.existsSync(arquivoDeTemas) ? JSON.parse(fs.readFileSync(arquivoDeTemas, 'utf-8')) : {};
    const { disciplinas } = lerJson('disciplinas.json', 'npm run extrair-disciplinas');
    const nomeDa = Object.fromEntries(disciplinas.map((d) => [d.codigo, `${d.nome} (${d.semestre}º semestre)`]));
    const indice = questoes.filter((q) => q.conjunto === 'indice');
    const semTema = indice.filter((q) => !temas[q.id]).map((q) => q.id);
    if (semTema.length) console.warn(`⚠️  ${semTema.length} questão(ões) sem tema (npm run gerar-temas): ${semTema.slice(0, 8).join(', ')}${semTema.length > 8 ? '...' : ''}`);

    return indice.map((q) => {
        const nome = q.tipo === 'discursiva' ? `questão discursiva ${q.numero}` : `questão ${q.numero}`;
        const rotulo = `ENADE ${q.ano}, ${nome}`;
        const tema = temas[q.id];
        const partes = [`${rotulo} (${q.tipo}, ${COMPONENTE[q.componente] ?? q.componente}), prova de ADS`];
        if (tema) {
            partes.push([
                `Tema (resumo automático): ${tema.tema}`,
                `Palavras-chave: ${tema.palavrasChave.join(', ')}`,
                ...(tema.disciplinas.length ? [`Disciplinas do curso que tratam do assunto: ${tema.disciplinas.map((c) => nomeDa[c] ?? c).join('; ')}`] : []),
            ].join('\n'));
        }
        const alternativas = q.alternativas ? Object.entries(q.alternativas).map(([letra, texto]) => `${letra}) ${texto}`) : [];
        const temFigura = Boolean(q.revisar?.some((r) => /figura/.test(r)));
        partes.push(q.enunciado.trim());
        if (alternativas.length) partes.push(alternativas.join('\n'));
        if (temFigura) {
            partes.push('(A questão traz uma figura, um diagrama ou um código que não aparece completo neste texto; veja a prova original.)');
        }
        if (q.anulada) partes.push('Questão anulada pelo INEP: não tem gabarito.');
        else if (q.tipo === 'objetiva' && q.gabarito) partes.push(`Gabarito oficial do INEP: ${q.gabarito}`);
        else if (q.tipo === 'discursiva') {
            partes.push(q.padraoDeResposta
                ? `Padrão de resposta do INEP:\n${q.padraoDeResposta.trim()}`
                : 'O INEP não publicou padrão de resposta para esta questão.');
        }
        return {
            id: `questao-${q.id}`,
            texto: partes.join('\n\n'),
            metadata: {
                tipo: 'questao', fonte: q.fonte, pagina: q.pagina, rotulo,
                ano: q.ano, numero: q.numero, tipoDaQuestao: q.tipo, componente: q.componente,
                ...(q.gabarito ? { gabarito: q.gabarito } : {}), anulada: Boolean(q.anulada),
                ...(tema?.disciplinas.length ? { disciplinas: tema.disciplinas } : {}),
                // A questão como está na prova, sem o tema e sem o gabarito: o modo treino do chat
                // a mostra ao estudante antes de ele responder (src/lib/questoes.ts).
                enunciado: q.enunciado.trim(), temFigura,
                ...(alternativas.length ? { alternativas } : {}),
            },
        };
    });
}

const PPC = 'PPC do curso de ADS do IFSP Pirituba';

function trechosDasDisciplinas() {
    const { disciplinas } = lerJson('disciplinas.json', 'npm run extrair-disciplinas');
    const trechos = disciplinas.map((d) => {
        const rotulo = `${PPC}, disciplina ${d.nome}`;
        const secoes = [
            ['Conhecimentos essenciais', d.conhecimentosEssenciais],
            ['Ementa', d.ementa],
            ['Objetivos', d.objetivos],
            ['Conteúdo programático', d.conteudoProgramatico],
            ['Bibliografia básica', d.bibliografiaBasica],
        ].filter(([, t]) => t);
        const horas = String(d.horas).replace('.', ',');
        return {
            id: `disciplina-${d.codigo}`,
            texto: [
                `Disciplina ${d.nome} (código ${d.codigo}) do curso de ADS do IFSP Pirituba, ${d.semestre}º semestre, ${d.aulas} aulas (${horas} horas).`,
                ...secoes.map(([titulo, t]) => `${titulo}:\n${t}`),
            ].join('\n\n'),
            metadata: { tipo: 'disciplina', fonte: ARQUIVO_DO_PPC, pagina: d.pagina, rotulo, codigo: d.codigo, semestre: d.semestre },
        };
    });

    // Matriz curricular: as disciplinas de cada semestre, para "o que se estuda no 3º semestre?"
    const porSemestre = Map.groupBy(disciplinas, (d) => d.semestre);
    trechos.push({
        id: 'disciplina-matriz',
        texto: [
            'Matriz curricular do curso de Tecnologia em Análise e Desenvolvimento de Sistemas (ADS) do IFSP Pirituba, PPC de 2023: disciplinas obrigatórias de cada semestre. O curso tem 6 semestres; as optativas são Pesquisa Operacional I e Libras I.',
            ...[...porSemestre].map(([sem, ds]) => `${sem}º semestre: ${ds.map((d) => d.nome).join('; ')}.`),
        ].join('\n'),
        metadata: { tipo: 'disciplina', fonte: ARQUIVO_DO_PPC, pagina: 32, rotulo: `${PPC}, matriz curricular` },
    });
    return trechos;
}

function trechosDoPpc() {
    const paginas = paginasDoPpc(acharTextoDoPpc(PASTA));
    const frases = [];
    for (const [ini, fim] of PAGINAS_DO_PPC) {
        for (let p = ini; p <= fim; p++) {
            for (const frase of emFrases(paginas[p - 1] ?? '')) frases.push({ frase, pagina: p });
        }
    }
    return juntarFrases(frases).map((t, i) => ({
        id: `ppc-${String(i + 1).padStart(3, '0')}`,
        texto: `${PPC} (2023), p. ${t.pagina}:\n${t.texto}`,
        metadata: { tipo: 'ppc', fonte: ARQUIVO_DO_PPC, pagina: t.pagina, rotulo: PPC },
    }));
}

async function trechosDaPortaria() {
    const arquivo = path.join(PASTA, ARQUIVO_DA_PORTARIA);
    if (!fs.existsSync(arquivo)) {
        console.warn(`⚠️  ${arquivo} não encontrado: a portaria fica de fora.`);
        return [];
    }
    const { text } = await extractText(new Uint8Array(fs.readFileSync(arquivo)));
    const paginas = (Array.isArray(text) ? text : [text]).map((p) => String(p).replace(/\s+/g, ' ').trim());
    // Um artigo por trecho: o texto é dividido antes de cada "Art. Nº"
    const pedacos = [];
    paginas.forEach((p, i) => {
        for (const parte of p.split(/(?=\bArt\. \d+º?)/)) if (parte.trim()) pedacos.push({ frase: parte.trim(), pagina: i + 1 });
    });
    const rotulo = 'Portaria INEP nº 169/2026, diretrizes da prova de ADS do ENADE';
    return juntarFrases(pedacos).map((t, i) => ({
        id: `portaria-169-${String(i + 1).padStart(2, '0')}`,
        texto: `${rotulo} (a partir da edição de 2026):\n${t.texto}`,
        metadata: { tipo: 'portaria', fonte: ARQUIVO_DA_PORTARIA, pagina: t.pagina, rotulo },
    }));
}

// O quadro de prazos da página 3 do guia é uma imagem e não sai na extração de texto: vai
// transcrito aqui, como está no PDF.
const QUADRO_DO_GUIA = 'Cronograma para solicitação de atendimento especializado e tratamento pelo nome social: '
    + 'solicitação de atendimento especializado e tratamento pelo nome social, pelo estudante, de 01/06 a 24/07/2026; '
    + 'resultado da solicitação de atendimento especializado, pelo Inep, em 31/07/2026; '
    + 'recurso da solicitação de atendimento especializado, pelo estudante, de 03 a 07/08/2026; '
    + 'resultado do recurso, pelo Inep, em 14/08/2026; '
    + 'preenchimento do Questionário do Estudante, pelo estudante concluinte, de 01/06 a 29/11/2026.';

// Um trecho por assunto do guia, e não por tamanho: com trechos de 1.200 caracteres, a data da
// prova ficava junto de outros assuntos e "quando é o ENADE?" trazia a definição do exame. A data
// fica num trecho curto, só dela, pelo mesmo motivo. Cada assunto começa no texto indicado, na
// ordem do PDF.
const SECOES_DO_GUIA = [
    ['O que é o ENADE, se é obrigatório e quem faz a inscrição', 'O que é ENADE?'],
    ['Quem deve fazer o ENADE (ingressantes e concluintes)', 'Quais alunos devem realizar o Enade?'],
    ['Etapas obrigatórias e Questionário do Estudante: até quando responder e como acessar', 'Quais são as etapas obrigatórias do Enade?'],
    ['Prazos do atendimento especializado e do nome social', QUADRO_DO_GUIA.slice(0, 40)],
    ['Como é a prova do ENADE: quantas questões e o que avalia', 'Avaliação Teórica: Como funciona?'],
    ['Quando é o ENADE 2026: data, horário e local da prova', '➡Data, horário de duração da prova'],
    ['O que levar e o que fazer no dia da prova, e como registrar a presença', 'No dia da prova o estudante deverá levar'],
    ['Faltei à prova do ENADE: como pedir dispensa', 'O que fazer se faltar à prova'],
    ['Check-list do ENADE 2026 e links oficiais', 'Check-list rápido do Enade 2026'],
];

async function trechosDoGuia() {
    const arquivo = path.join(PASTA, ARQUIVO_DO_GUIA);
    if (!fs.existsSync(arquivo)) {
        console.warn(`⚠️  ${arquivo} não encontrado: o guia do ENADE 2026 fica de fora.`);
        return [];
    }
    const { text } = await extractText(new Uint8Array(fs.readFileSync(arquivo)));
    const paginas = (Array.isArray(text) ? text : [text]).map((p) => String(p).replace(/\s+/g, ' ').replace(/_{5,}/g, ' ').trim());
    // O título da página 3 é o do quadro em imagem: o quadro transcrito entra no lugar dele
    paginas[2] = `${QUADRO_DO_GUIA} ${paginas[2].replace(/^Cronograma para solicitação de atendimento especializado e tratamento pelo nome social:\s*/, '')}`;
    // O texto inteiro, com o começo de cada página guardado para saber a página de cada assunto
    let corrido = '';
    const inicioDaPagina = paginas.map((p) => { const i = corrido.length; corrido += `${p} `; return i; });
    const paginaEm = (pos) => inicioDaPagina.findLastIndex((i) => i <= pos) + 1;
    let desde = 0;
    const inicios = SECOES_DO_GUIA.map(([titulo, comeco]) => {
        const pos = corrido.indexOf(comeco, desde);
        if (pos < 0) throw new Error(`guia: não achei o começo de "${titulo}" ("${comeco}"). O PDF mudou?`);
        desde = pos + 1;
        return pos;
    });
    const rotulo = 'Guia orientativo do IFSP para os estudantes concluintes, ENADE 2026';
    // A data da prova vai no cabeçalho dos trechos: em "quando é o enade?" o trecho da data ficava
    // em 5º, fora dos 4 que vão para o modelo, atrás de outros trechos do guia e do gov.br. Fica
    // de fora o 1º ("O que é o ENADE"), que já aparece em quase toda pergunta com "ENADE": com a
    // data, passava à frente das disciplinas do PPC em "Quais conteúdos ... caem no ENADE?".
    if (!corrido.includes('Data: 29 de novembro de 2026') || !corrido.includes('Início: 13h30')) throw new Error('guia: a data ou o horário da prova mudou; corrija o cabeçalho dos trechos');
    const comData = `${rotulo} (prova em 29 de novembro de 2026, às 13h30)`;
    return SECOES_DO_GUIA.map(([titulo], i) => {
        const pagina = paginaEm(inicios[i]);
        const texto = corrido.slice(inicios[i], inicios[i + 1] ?? corrido.length).replace(/^➡/, '').trim();
        return {
            id: `guia-enade-2026-${String(i + 1).padStart(2, '0')}`,
            texto: `${i === 0 ? rotulo : comData}, p. ${pagina}. ${titulo}:\n${texto}`,
            metadata: { tipo: 'guia', fonte: ARQUIVO_DO_GUIA, pagina, rotulo },
        };
    });
}

// A página do gov.br "Fazer o Exame Nacional de Desempenho dos Estudantes (Enade)", do Inep, com
// as etapas do exame e os documentos de cada uma (o guia do IFSP não diz, por exemplo, que o exame
// é gratuito). O texto é salvo da página em docs-enade/ (README, "A base do chat"); entra um
// trecho por etapa, com o mesmo tipo do guia: a avaliação não o usa, e as buscas que pedem
// questões o deixam de fora.
const ARQUIVO_DO_GOVBR = 'govbr-fazer-o-enade.txt';
// Só o que o guia do IFSP não traz, em 2 trechos: cada trecho a mais que fala do ENADE em geral
// toma o lugar de outro nas buscas (com um trecho por etapa, "quando é o enade?" perdia o trecho
// do guia com a data). Ficam de fora "O que é?", a inscrição, o cadastro e o questionário, que o
// guia já explica.
const ETAPAS_DO_GOVBR = [
    ['Cartão de Confirmação da Inscrição e documentos necessários no dia da prova do ENADE', 'Acessar o Cartão de Confirmação da Inscrição'],
    ['Dispensa de prova, resultados e gabaritos do ENADE; o ENADE é gratuito', 'Solicitar dispensa de prova, se for o caso'],
];

function trechosDoGovBr() {
    const arquivo = path.join(PASTA, ARQUIVO_DO_GOVBR);
    if (!fs.existsSync(arquivo)) {
        console.warn(`⚠️  ${arquivo} não encontrado: a página do gov.br sobre o ENADE fica de fora.`);
        return [];
    }
    const linhas = fs.readFileSync(arquivo, 'utf-8').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const inicios = ETAPAS_DO_GOVBR.map(([titulo, comeco]) => {
        const i = linhas.indexOf(comeco);
        if (i < 0) throw new Error(`gov.br: não achei o começo de "${titulo}" ("${comeco}"). A página mudou?`);
        return i;
    });
    // Os rótulos da página viram frases: "Documentação" seguido da lista vira "Documentos: ...".
    // As frases sobre licenciaturas e medicina (Enamed) saem: não são do curso de ADS, e o texto
    // geral sobre o exame puxava o trecho para buscas de conteúdo.
    const legivel = (ls) => ls
        .filter((l) => l !== 'Etapas para a realização deste serviço' && !/Licenciatura|Enamed/.test(l))
        .map((l) => ({ 'Documentação': 'Documentos:', 'Tempo de duração da etapa': 'Duração da etapa:', 'Tempo estimado de espera': 'Tempo de espera:' })[l] ?? l)
        .join(' ').replace(/\s+([;:.,])/g, '$1');
    const rotulo = 'Página do gov.br "Fazer o Exame Nacional de Desempenho dos Estudantes (Enade)", do Inep';
    return ETAPAS_DO_GOVBR.map(([titulo], i) => ({
        id: `guia-govbr-${String(i + 1).padStart(2, '0')}`,
        texto: `${rotulo}. ${titulo}:\n${legivel(linhas.slice(inicios[i] + 1, inicios[i + 1] ?? linhas.length))}`,
        // Sem página: é uma página da web, e o chat mostraria "p. 1 do PDF" nas fontes
        metadata: { tipo: 'guia', fonte: ARQUIVO_DO_GOVBR, rotulo },
    }));
}

// Frases: termina em . ! ? seguido de espaço e de maiúscula, número ou aspas
function emFrases(texto) {
    return texto.split(/(?<=[.!?]["')\]]?)\s+(?=["'(\[]?[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9])/).map((f) => f.trim()).filter(Boolean);
}

// Junta frases (ou artigos) em trechos de até TAMANHO_DO_TRECHO caracteres. O trecho seguinte
// repete a última frase do anterior, se ela for curta, para uma ideia na divisa não ficar sem
// contexto. Uma frase maior que o trecho vai sozinha. A página do trecho é a da primeira frase.
function juntarFrases(itens) {
    const trechos = [];
    let atual = [];
    const tamanho = (lista) => lista.reduce((n, x) => n + x.frase.length + 1, 0);
    const emitir = () => trechos.push({ texto: atual.map((x) => x.frase).join(' '), pagina: atual[0].pagina });
    for (const item of itens) {
        if (atual.length && tamanho(atual) + item.frase.length > TAMANHO_DO_TRECHO) {
            emitir();
            const ultima = atual.at(-1);
            atual = ultima.frase.length <= 300 && atual.length > 1 ? [ultima] : [];
        }
        atual.push(item);
    }
    if (atual.length) emitir();
    return trechos;
}

function lerJson(nome, comando) {
    const arquivo = path.join(PASTA, 'dados', nome);
    if (!fs.existsSync(arquivo)) {
        console.error(`❌ ${arquivo} não existe. Gere-o com: ${comando}`);
        process.exit(1);
    }
    return JSON.parse(fs.readFileSync(arquivo, 'utf-8'));
}

// ---------------------------------------------------------------- Pinecone

const host = process.env.PINECONE_INDEX_HOST?.replace(/^https?:\/\//, '');
const apiKey = process.env.PINECONE_API_KEY;
const cabecalhos = { 'Api-Key': apiKey, 'Content-Type': 'application/json', 'X-Pinecone-Api-Version': '2025-04' };

async function pinecone(caminho, corpo, metodo = 'POST') {
    for (let t = 1; ; t++) {
        const res = await fetch(`https://${host}${caminho}`, { method: metodo, headers: cabecalhos, body: corpo && JSON.stringify(corpo) });
        if (res.ok) return res.status === 200 ? res.json().catch(() => ({})) : {};
        const erro = `Pinecone ${caminho} ${res.status}: ${(await res.text()).slice(0, 300)}`;
        if (t >= 5 || (res.status !== 429 && res.status < 500)) throw new Error(erro);
        await new Promise((r) => setTimeout(r, 2_000 * 2 ** t));
    }
}

async function idsGravados() {
    const ids = [];
    let pagina;
    do {
        const url = new URLSearchParams({ namespace: NAMESPACE, limit: '100', ...(pagina ? { paginationToken: pagina } : {}) });
        const lista = await pinecone(`/vectors/list?${url}`, undefined, 'GET');
        ids.push(...(lista.vectors ?? []).map((v) => v.id));
        pagina = lista.pagination?.next;
    } while (pagina);
    return ids;
}

// ---------------------------------------------------------------- principal

const trechos = [
    ...trechosDasQuestoes(),
    ...trechosDasDisciplinas(),
    ...trechosDoPpc(),
    ...(await trechosDaPortaria()),
    ...(await trechosDoGuia()),
    ...trechosDoGovBr(),
];

const porTipo = Map.groupBy(trechos, (t) => t.metadata.tipo);
console.log(`Namespace: ${NAMESPACE}${NAMESPACE === NAMESPACE_DA_BASE ? ' (a base que o chat usa)' : ' (teste; o chat não usa)'}\n`);
console.log('tipo          trechos   caracteres (média / maior)');
for (const [tipo, lista] of porTipo) {
    const tamanhos = lista.map((t) => t.texto.length);
    const media = Math.round(tamanhos.reduce((a, b) => a + b, 0) / tamanhos.length);
    console.log(`${tipo.padEnd(12)}  ${String(lista.length).padStart(7)}   ${String(media).padStart(10)} / ${Math.max(...tamanhos)}`);
}
console.log(`${'total'.padEnd(12)}  ${String(trechos.length).padStart(7)}`);

const repetidos = trechos.map((t) => t.id).filter((id, i, a) => a.indexOf(id) !== i);
if (repetidos.length) {
    console.error(`\n❌ ids repetidos: ${repetidos.join(', ')}`);
    process.exit(1);
}

if (!GRAVAR) {
    console.log('\nExemplos:');
    for (const lista of porTipo.values()) {
        const t = lista[Math.floor(lista.length / 2)];
        console.log(`\n--- ${t.id} (${t.metadata.fonte}, p. ${t.metadata.pagina})\n${t.texto.slice(0, 600)}${t.texto.length > 600 ? ' [...]' : ''}`);
    }
    console.log('\nNada foi gravado. Para gerar os embeddings e gravar: npm run ingerir -- --gravar');
    process.exit(0);
}

if (!host || !apiKey) {
    console.error('❌ PINECONE_INDEX_HOST e PINECONE_API_KEY são obrigatórios no .env.local');
    process.exit(1);
}

// Com --tipo, só os trechos daquele tipo são gravados, e só os ids daquele tipo podem ser apagados
const aGravar = SO_O_TIPO ? trechos.filter((t) => t.metadata.tipo === SO_O_TIPO) : trechos;
if (!aGravar.length) {
    console.error(`❌ nenhum trecho do tipo "${SO_O_TIPO}". Tipos: ${[...porTipo.keys()].join(', ')}`);
    process.exit(1);
}
const prefixos = SO_O_TIPO ? [...new Set(aGravar.map((t) => t.id.replace(/[^-]+$/, '')))] : PREFIXOS;

console.log(`\nGerando os embeddings${SO_O_TIPO ? ` (só "${SO_O_TIPO}")` : ''}...`);
const vetores = await gerarEmbeddings(aGravar.map((t) => t.texto), { tipo: 'passage', apiKey, tentativas: 5 });

console.log('Gravando...');
for (let i = 0; i < aGravar.length; i += 100) {
    const lote = aGravar.slice(i, i + 100).map((t, j) => ({
        id: t.id,
        values: vetores[i + j],
        metadata: { ...t.metadata, texto: t.texto },
    }));
    await pinecone('/vectors/upsert', { vectors: lote, namespace: NAMESPACE });
}

const novos = new Set(aGravar.map((t) => t.id));
const sobrando = (await idsGravados()).filter((id) => prefixos.some((p) => id.startsWith(p)) && !novos.has(id));
for (let i = 0; i < sobrando.length; i += 1000) {
    await pinecone('/vectors/delete', { ids: sobrando.slice(i, i + 1000), namespace: NAMESPACE });
}

console.log(`\n✅ ${aGravar.length} trechos gravados em "${NAMESPACE}".${sobrando.length ? ` ${sobrando.length} trecho(s) antigo(s) apagado(s).` : ''}`);
console.log('A contagem do índice no painel do Pinecone leva alguns segundos para atualizar.');
