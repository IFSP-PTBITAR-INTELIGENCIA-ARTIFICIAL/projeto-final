// Os modos do chat, escolhidos nos botões acima do campo de mensagem:
//   - duvida:  busca por assunto em toda a base; a IA explica e aponta questões e disciplinas.
//   - questao: abre uma questão pelo número ("questão 23 de 2011") ou pelo assunto, com a
//              disciplina do curso que trata dela; a IA explica o gabarito e as alternativas.
//   - treino:  sorteia uma questão objetiva real (de um assunto ou de qualquer um) e a mostra
//              sem o gabarito, que fica guardado na conversa, no servidor. Quando o estudante
//              responde com a letra, o servidor confere e a IA explica. Antes disso, a IA só dá
//              dicas, e sem receber o gabarito.
// Cada modo devolve um Plano para a rota (src/app/api/llm/route.ts): os trechos e a tarefa da
// IA, ou uma resposta pronta, montada aqui, quando a IA não é necessária.
import { LIMIAR_RELEVANCIA } from '@/lib/embeddings.mjs';
import { buscarTrechos, consultar, lerTrechos, motivoDaFalha, sortear, vetorDe, type ConfigDaBase, type FalhaDaBusca, type Trecho } from '@/lib/base';
import {
    EDICOES_NA_BASE, FILTRO_DE_QUESTOES, FILTRO_DO_TREINO, letraDaResposta, pedidoDeOutra, questaoCitada,
    questaoParaResolver, querQualquer, raizesDaResposta, textoSemGabarito,
} from '@/lib/questoes';
import type { Tarefa } from '@/lib/prompt';
import Conversa from '@/models/Conversa';

export const MODOS = ['duvida', 'questao', 'treino'] as const;
export type Modo = (typeof MODOS)[number];
export const modoDe = (valor: unknown): Modo => (MODOS as readonly unknown[]).includes(valor) ? valor as Modo : 'duvida';

// Até 4 trechos na dúvida: uma pergunta sobre um assunto costuma trazer uma ou duas questões de
// provas e a disciplina do PPC que trata dele. Cada questão é um trecho inteiro (até ~3.000
// caracteres).
const TRECHOS_NO_CONTEXTO = 4;
const TRECHOS_BUSCADOS = 6;
// No treino, sorteia entre as 3 questões mais ligadas ao assunto: pedir o mesmo assunto de novo
// não traz sempre a mesma.
const SORTEIO_ENTRE = 3;
const QUESTOES_FEITAS_GUARDADAS = 60;

export type Busca = { texto: string; maiorScore: number | null; falha?: FalhaDaBusca; ids?: string[] };

export type Plano = {
    // Resposta montada aqui, sem a IA (a questão do treino, um aviso)
    pronta?: string;
    tarefa: Tarefa;
    trechos: Trecho[];
    busca: Busca;
    // Vai antes da resposta da IA (o resultado da correção). Se a IA falhar, vai sozinho.
    prefixo?: string;
    correcao?: { marcada: string; gabarito: string };
    // A questão depende de uma figura que não está no texto: a IA não pode reconstruí-la
    temFigura?: boolean;
    // Na dica do treino: as palavras que só a alternativa correta tem. A rota confere a dica e,
    // se ela usar uma, pede outra (src/lib/questoes.ts, entregaAResposta).
    raizesDaResposta?: string[];
    // Gravado na resposta (metadata.treino)
    treino?: Record<string, unknown>;
};

type ConversaDoTreino = {
    _id: unknown;
    treino?: { questaoId?: string | null; gabarito?: string; assunto?: string } | null;
    treinoFeitas?: string[];
    ultimaQuestao?: string | null;
};

type Pedido = { pergunta: string; perguntaAnterior: string | null; conversa: ConversaDoTreino; cfg: ConfigDaBase };

export function planejar(modo: Modo, pedido: Pedido): Promise<Plano> {
    if (modo === 'questao') return planoDaQuestao(pedido);
    if (modo === 'treino') return planoDoTreino(pedido);
    return planoDaDuvida(pedido);
}

// "e a alternativa C?" ou "por quê?" sozinhas viram um vetor de busca vago, e a busca traz
// trechos de outro assunto. Juntar com a pergunta anterior mantém o tema.
const PARECE_CONTINUACAO = /^(e|mas|mais|outr[ao]s?|isso|esse|essa|nesse|nessa|tamb[eé]m|por que|porque|como assim)(\s|[,?!.]|$)/i;

function textoParaBusca(pergunta: string, perguntaAnterior: string | null): string {
    const curta = pergunta.trim().split(/\s+/).length <= 4;
    if (perguntaAnterior && (curta || PARECE_CONTINUACAO.test(pergunta.trim()))) return `${perguntaAnterior}\n${pergunta}`;
    return pergunta;
}

const pronta = (texto: string, busca: Busca, tarefa: Tarefa = 'duvida'): Plano => ({ pronta: texto, tarefa, trechos: [], busca });

const COMO_CITAR = `Diga o ano e o número, por exemplo "questão 23 de 2011". As provas nas fontes são as de ${EDICOES_NA_BASE.join(', ').replace(/, (\d+)$/, ' e $1')}.`;

// Uma dúvida que pede questões ("questão do enade sobre normalização") quer as das provas. O guia
// do ENADE 2026 (datas, questionário, dia da prova) fala tanto em "ENADE" que tomava o lugar
// delas nessas buscas; nelas, ele fica de fora. "quantas questões tem a prova" segue respondida
// pela portaria.
const PEDE_QUESTOES = /\bquest(ão|ões|ao|oes)\b/i;
const SEM_O_GUIA = { tipo: { $ne: 'guia' } };

async function planoDaDuvida({ pergunta, perguntaAnterior, cfg }: Pedido): Promise<Plano> {
    const buscar = (texto: string) => buscarTrechos(texto, cfg, {
        quantos: TRECHOS_NO_CONTEXTO, buscados: TRECHOS_BUSCADOS, filtro: PEDE_QUESTOES.test(texto) ? SEM_O_GUIA : undefined,
    });
    let texto = textoParaBusca(pergunta, perguntaAnterior);
    let resultado = await buscar(texto);
    // Uma continuação mais longa que 4 palavras e sem "e"/"mas" no começo ("quais são os documentos
    // necessários?", depois de "quando é o enade?") não acha nada sozinha. Sem nenhum trecho, a
    // busca tenta de novo junto com a pergunta anterior.
    if (!resultado.trechos.length && !resultado.falha && perguntaAnterior && texto === pergunta) {
        const junto = `${perguntaAnterior}\n${pergunta}`;
        const deNovo = await buscar(junto);
        if (deNovo.trechos.length) [texto, resultado] = [junto, deNovo];
    }
    const { trechos, maiorScore, falha } = resultado;
    return { tarefa: 'duvida', trechos, busca: { texto, maiorScore, falha } };
}

async function planoDaQuestao({ pergunta, conversa, cfg }: Pedido): Promise<Plano> {
    const citada = questaoCitada(pergunta);
    if (citada && 'anoForaDaBase' in citada) {
        return pronta(`A prova de ${citada.anoForaDaBase} não está nas fontes do Gabarita. ${COMO_CITAR}`, { texto: pergunta, maiorScore: null }, 'questao');
    }
    let questao: Trecho | undefined;
    let busca: Busca = { texto: pergunta, maiorScore: null };
    try {
        if (citada && 'ids' in citada) {
            questao = (await lerTrechos(citada.ids, cfg))[0];
            busca = { texto: pergunta, maiorScore: null, ids: citada.ids };
            if (!questao) return pronta(`Não encontrei a questão ${citada.numero} da prova de ${citada.ano}. ${COMO_CITAR}`, busca, 'questao');
        } else if (!citada && conversa.ultimaQuestao && !/quest[aã]o|discursiva/i.test(pergunta)) {
            // Sem pedir outra questão: continua na última explicada ("e a alternativa C?")
            questao = (await lerTrechos([conversa.ultimaQuestao], cfg))[0];
            busca = { texto: pergunta, maiorScore: null, ids: [conversa.ultimaQuestao] };
        }
        if (!questao) {
            // Pelo assunto ("a questão de normalização de 2011"), só entre as questões
            const filtro = citada ? { ...FILTRO_DE_QUESTOES, ano: { $eq: citada.ano } } : FILTRO_DE_QUESTOES;
            const r = await buscarTrechos(pergunta, cfg, { quantos: 1, buscados: 3, filtro });
            busca = { texto: pergunta, maiorScore: r.maiorScore, falha: r.falha };
            if (r.falha) return pronta('Não consegui abrir a questão agora.', busca, 'questao');
            questao = r.trechos[0];
            if (!questao) return pronta(`Não achei uma questão sobre isso. ${COMO_CITAR}`, busca, 'questao');
        }
    } catch (err) {
        console.warn('⚠️ Questão indisponível:', err instanceof Error ? err.message : err);
        return pronta('Não consegui abrir a questão agora.', { ...busca, falha: motivoDaFalha(err) }, 'questao');
    }

    // A disciplina que ensina o assunto (gravada com o tema da questão; npm run gerar-temas)
    const codigos = Array.isArray(questao.metadata.disciplinas) ? questao.metadata.disciplinas as string[] : [];
    const disciplina = codigos.length ? await lerTrechos([`disciplina-${codigos[0]}`], cfg).catch(() => []) : [];
    await Conversa.updateOne({ _id: conversa._id }, { $set: { ultimaQuestao: questao.id } });
    return { tarefa: 'questao', trechos: [questao, ...disciplina], busca, temFigura: Boolean(questao.metadata.temFigura) };
}

async function planoDoTreino({ pergunta, conversa, cfg }: Pedido): Promise<Plano> {
    const aberta = conversa.treino?.questaoId ? conversa.treino as { questaoId: string; gabarito?: string; assunto?: string } : null;
    const letra = letraDaResposta(pergunta);
    const outra = pedidoDeOutra(pergunta);
    const busca: Busca = { texto: pergunta, maiorScore: null, ...(aberta ? { ids: [aberta.questaoId] } : {}) };

    if (aberta && letra) return corrigir(aberta, letra, conversa, cfg, busca);

    if (aberta && !outra) {
        // Dúvida sobre a questão em aberto: a IA recebe só o que o estudante vê, sem o gabarito
        const [questao] = await lerTrechos([aberta.questaoId], cfg).catch(() => []);
        if (!questao) return pronta('Não consegui abrir a questão agora. Responda com a letra ou peça outra questão.', busca, 'treino-dica');
        return {
            tarefa: 'treino-dica',
            trechos: [{ ...questao, texto: textoSemGabarito(questao), metadata: {} }],
            busca,
            raizesDaResposta: raizesDaResposta(questao, String(aberta.gabarito ?? '')),
            treino: { etapa: 'dica', questaoId: aberta.questaoId },
        };
    }

    if (!aberta && letra) {
        return pronta('Não há questão em aberto agora. Diga um assunto (por exemplo, "banco de dados") ou toque em "Sortear questão".', busca, 'treino-dica');
    }

    // Uma questão nova: do assunto pedido, do anterior (em "outra") ou de qualquer um
    const assunto = outra ? (outra.assunto ?? conversa.treino?.assunto ?? '') : pergunta;
    const qualquer = !assunto.trim() || querQualquer(assunto);
    let candidatas: Trecho[];
    let buscaDaQuestao: Busca;
    try {
        if (qualquer) {
            candidatas = await sortear(cfg, { topK: 40, filtro: FILTRO_DO_TREINO });
            buscaDaQuestao = { texto: assunto || '(sorteio)', maiorScore: null };
        } else {
            const resultados = await consultar(await vetorDe(assunto, cfg), cfg, { topK: 10, filtro: FILTRO_DO_TREINO });
            buscaDaQuestao = { texto: assunto, maiorScore: resultados.length ? Math.max(...resultados.map((r) => r.score!)) : null };
            candidatas = resultados.filter((r) => r.score! >= LIMIAR_RELEVANCIA);
            if (!candidatas.length) {
                return pronta(`Não encontrei questão objetiva sobre "${assunto}" nas provas de ${EDICOES_NA_BASE.join(', ').replace(/, (\d+)$/, ' e $1')}. Tente outro assunto (por exemplo, banco de dados, engenharia de software ou redes) ou toque em "Sortear questão".`, buscaDaQuestao, 'treino-dica');
            }
        }
    } catch (err) {
        console.warn('⚠️ Sorteio do treino indisponível:', err instanceof Error ? err.message : err);
        return pronta('Não consegui buscar uma questão agora. Tente de novo em instantes.', { texto: assunto, maiorScore: null, falha: motivoDaFalha(err) }, 'treino-dica');
    }

    const feitas = new Set(conversa.treinoFeitas ?? []);
    const novas = candidatas.filter((c) => !feitas.has(c.id) && c.id !== aberta?.questaoId && c.metadata.gabarito);
    if (!novas.length) {
        return pronta(`Você já fez nesta conversa todas as questões que encontrei sobre "${assunto}". Tente outro assunto, toque em "Sortear questão" ou comece uma conversa nova.`, buscaDaQuestao, 'treino-dica');
    }
    const roda = qualquer ? novas : novas.slice(0, SORTEIO_ENTRE);
    const escolhida = roda[Math.floor(Math.random() * roda.length)];

    await Conversa.updateOne({ _id: conversa._id }, {
        $set: { treino: { questaoId: escolhida.id, gabarito: String(escolhida.metadata.gabarito), assunto: qualquer ? '' : assunto } },
        $push: { treinoFeitas: { $each: [escolhida.id], $slice: -QUESTOES_FEITAS_GUARDADAS } },
    });
    // Pulou a anterior sem responder: mostra a resposta dela antes da nova
    const anterior = aberta?.gabarito ? `A resposta da questão anterior era **${aberta.gabarito}**. Vamos para a próxima.\n\n` : '';
    return {
        pronta: anterior + questaoParaResolver(escolhida),
        tarefa: 'treino-dica',
        trechos: [escolhida],
        busca: buscaDaQuestao,
        treino: { etapa: 'questao', questaoId: escolhida.id, ...(aberta ? { pulada: aberta.questaoId } : {}) },
    };
}

async function corrigir(aberta: { questaoId: string; gabarito?: string }, marcada: string, conversa: ConversaDoTreino, cfg: ConfigDaBase, busca: Busca): Promise<Plano> {
    const gabarito = String(aberta.gabarito ?? '');
    const acertou = marcada === gabarito;
    await Conversa.updateOne({ _id: conversa._id }, { $set: { 'treino.questaoId': null, ultimaQuestao: aberta.questaoId } });
    // O resultado sai daqui, não da IA: a conferência com o gabarito não pode errar
    const prefixo = acertou
        ? `✅ **Isso mesmo!** A resposta é a **${gabarito}**.`
        : `❌ **Não foi dessa vez.** Você marcou a **${marcada}**, e o gabarito oficial do INEP é a **${gabarito}**.`;
    const treino = { etapa: 'correcao', questaoId: aberta.questaoId, marcada, acertou };
    const [questao] = await lerTrechos([aberta.questaoId], cfg).catch(() => []);
    if (!questao) return { ...pronta(`${prefixo}\n\nA explicação não pôde ser carregada agora. Toque em "Outra questão" para continuar.`, busca, 'treino-correcao'), treino };
    return { tarefa: 'treino-correcao', trechos: [questao], busca, prefixo, correcao: { marcada, gabarito }, temFigura: Boolean(questao.metadata.temFigura), treino };
}
