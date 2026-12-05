import { NextResponse } from 'next/server';
import { MODELO_EMBEDDING } from '@/lib/embeddings.mjs';
import dbConnect from '@/lib/mongodb';
import ChatMessage from '@/models/ChatMessage';
import Conversa from '@/models/Conversa';
import { conversaDoVisitante, tituloDe } from '@/lib/conversas';
import { visitanteAtual } from '@/lib/visitante';
import { gerarResposta, type MensagemGroq } from '@/lib/modelos';
import { VERSAO_DO_PROMPT, montarPrompt } from '@/lib/prompt';
import { modoDe, planejar } from '@/lib/modos';
import { entregaAResposta } from '@/lib/questoes';
import { comTitulos, tituloDoDocumento } from '@/lib/documentos';
import { AVISO_COTA_DA_IA, AVISO_FALHA, LIMITE_POR_DIA, avisoDoLimite, conferirLimites, redeDe, type AvisoDeLimite } from '@/lib/limites';

// O que fazer com a pergunta (busca, trechos, tarefa da IA) depende do modo escolhido no chat:
// ver src/lib/modos.ts. O limiar de relevância e o acesso ao Pinecone ficam em src/lib/base.ts.
const MENSAGENS_DE_HISTORICO = 4;
const CARACTERES_POR_MENSAGEM_DO_HISTORICO = 500;

// Quando a IA não consegue dar uma dica sem entregar a resposta
const DICA_GENERICA = 'Releia o enunciado e sublinhe o que ele pede exatamente (o tipo de coisa que a resposta tem de ser). Depois, compare cada alternativa com esse pedido e descarte as que tratam de outra coisa. Quando decidir, responda com a letra.';

const hoje = () => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

const marcarComoFalha = (id: unknown) =>
    ChatMessage.updateOne({ _id: id }, { $set: { 'metadata.falhou': true } }).catch(() => {});

// Resposta de erro com o aviso que o chat mostra (título e explicação). `motivo` diz ao chat o
// que aconteceu (ex.: 'dia' zera o contador de perguntas). `extra` leva o restantesHoje quando a
// pergunta já contou no limite (falhou depois de passar por ele).
function respostaDeAviso(aviso: AvisoDeLimite, status: number, motivo: string, extra: Record<string, unknown> = {}) {
    return NextResponse.json(
        { success: false, motivo, titulo: aviso.titulo, message: aviso.texto, ...extra },
        { status, headers: aviso.esperaSegundos ? { 'Retry-After': String(aviso.esperaSegundos) } : undefined },
    );
}

export async function POST(req: Request) {
    const inicio = Date.now();
    let perguntaId: unknown = null;
    try {
        const body = await req.json().catch(() => ({}));
        const userPrompt = body.question;
        const modo = modoDe(body.modo);

        if (!userPrompt || typeof userPrompt !== 'string' || userPrompt.length > 1000) {
            return NextResponse.json({ success: false, message: 'Mensagem inválida (1 a 1000 caracteres).' }, { status: 400 });
        }

        const pineconeKey = process.env.PINECONE_API_KEY;
        const pineconeHost = (process.env.PINECONE_INDEX_HOST || '').replace(/^https?:\/\//, '');
        const groqKey = process.env.GROQ_API_KEY;

        if (!pineconeKey || !pineconeHost || !groqKey) {
            return NextResponse.json({ success: false, message: 'Configuração de servidor incompleta.' }, { status: 500 });
        }

        await dbConnect();
        // Sem login: quem pergunta pela primeira vez ganha aqui o cookie de visitante.
        const visitanteId = (await visitanteAtual({ criar: true }))!;

        // O histórico vem do banco e só desta conversa, não do corpo da requisição: o navegador não
        // decide o que entra no prompt, e uma dúvida antiga sobre outro assunto não contamina a nova.
        const conversa = await conversaDoVisitante(visitanteId, body.conversaId);
        const recentes = await ChatMessage.find({ visitanteId, conversaId: conversa._id, 'metadata.falhou': { $ne: true }, 'metadata.apagada': { $ne: true } })
            .sort({ createdAt: -1 }).limit(MENSAGENS_DE_HISTORICO).select('text sender').lean();

        // Gravada antes das chamadas para contar no limite de uso mesmo se algo falhar: cada
        // tentativa já gasta um embedding e uma resposta da cota gratuita. Se falhar, é marcada e
        // deixa de aparecer no histórico e no contexto das próximas perguntas.
        perguntaId = (await ChatMessage.create({ visitanteId, conversaId: conversa._id, text: userPrompt, sender: 'user' }))._id;

        // Os limites (do visitante e da rede) são contados depois de gravar, já com esta pergunta:
        // vários pedidos ao mesmo tempo enxergam os que gravaram antes deles, e o que passa do
        // limite se apaga e não conta.
        const limites = await conferirLimites(visitanteId, redeDe(req));
        if (limites.motivo) {
            await Promise.all([ChatMessage.deleteOne({ _id: perguntaId }), limites.desfazer()]);
            perguntaId = null;
            return respostaDeAviso(avisoDoLimite(limites.motivo), 429, limites.motivo);
        }
        const { feitasHoje } = limites;
        // A pergunta contou no limite: o contador da tela acompanha, também nas falhas.
        const restantesHoje = Math.max(0, LIMITE_POR_DIA - feitasHoje);

        await Conversa.updateOne({ _id: conversa._id }, {
            $inc: { perguntas: 1 },
            $set: { ultimaMensagemEm: new Date(), ...(!conversa.titulo && tituloDe(userPrompt) ? { titulo: tituloDe(userPrompt) } : {}) },
        });
        const historico = [...recentes].reverse();
        const perguntaAnterior = recentes.find((m) => m.sender === 'user')?.text ?? null;

        const plano = await planejar(modo, { pergunta: userPrompt, perguntaAnterior, conversa, cfg: { pinecone: pineconeKey, host: pineconeHost } });
        const { trechos } = plano;

        let answer: string;
        let geracao: Record<string, unknown>;
        if (plano.pronta !== undefined) {
            // Montada pelo servidor (a questão do treino, um aviso): sem a IA
            answer = plano.pronta;
            geracao = { modelo: 'nenhum', tokensEntrada: 0, tokensSaida: 0, duracaoMs: Date.now() - inicio };
        } else {
            const contexto = trechos
                .map((t) => `[${t.rotulo ?? tituloDoDocumento(t.fonte)}${t.pagina ? `, p. ${t.pagina} do PDF` : ''}] ${t.texto}`)
                .join('\n\n');
            const systemPrompt = montarPrompt({ hoje: hoje(), tarefa: plano.tarefa, contexto, correcao: plano.correcao, temFigura: plano.temFigura });

            const messages: MensagemGroq[] = [
                { role: 'system', content: systemPrompt },
                ...historico.map((m) => ({
                    role: (m.sender === 'user' ? 'user' : 'assistant') as MensagemGroq['role'],
                    content: String(m.text).slice(0, CARACTERES_POR_MENSAGEM_DO_HISTORICO),
                })),
                { role: 'user', content: userPrompt },
            ];

            let gerada = await gerarResposta(messages);
            let tokensEntrada = gerada.tokensEntrada ?? 0;
            let tokensSaida = gerada.tokensSaida ?? 0;
            // Dica do treino: mesmo instruída, a IA às vezes entrega a resposta ("pense nas regras
            // semânticas"). O servidor conhece o gabarito e confere: se a dica usar uma palavra que
            // só a alternativa correta tem, pede outra; se repetir, vai uma dica genérica.
            const vazou = plano.raizesDaResposta && gerada.texto ? entregaAResposta(gerada.texto, plano.raizesDaResposta) : null;
            if (vazou) {
                console.warn(`⚠️ Dica entregava a resposta ("${vazou}"); pedindo outra.`);
                gerada = await gerarResposta([...messages, {
                    role: 'system',
                    content: `Sua dica entregaria a resposta por usar a palavra "${vazou}". Escreva outra dica curta sem essa palavra, sem sinônimos dela e sem apontar alternativas.`,
                }]);
                tokensEntrada += gerada.tokensEntrada ?? 0;
                tokensSaida += gerada.tokensSaida ?? 0;
                if (gerada.texto && entregaAResposta(gerada.texto, plano.raizesDaResposta!)) gerada = { ...gerada, texto: DICA_GENERICA };
                plano.treino = { ...plano.treino, dicaRefeita: vazou };
            }
            // Todos os modelos da fila falharam. Quase sempre é a cota gratuita da Groq.
            const cota = !gerada.texto && /rate_limit|429|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|timeout|aborted/i.test(gerada.erro);
            if (!gerada.texto && !plano.prefixo) {
                await marcarComoFalha(perguntaId);
                return cota
                    ? respostaDeAviso(AVISO_COTA_DA_IA, 503, 'cotaDaIa', { restantesHoje })
                    : respostaDeAviso(AVISO_FALHA, 502, 'falha', { restantesHoje });
            }
            // A correção do treino sai mesmo sem a IA: o resultado foi conferido no servidor
            const explicacao = gerada.texto || `A explicação não pôde ser gerada agora${cota ? ' (o limite da IA foi atingido)' : ''}. Toque em "Outra questão" para continuar.`;
            answer = plano.prefixo ? `${plano.prefixo}\n\n${explicacao}` : explicacao;
            geracao = {
                versaoPrompt: VERSAO_DO_PROMPT,
                modelo: gerada.modelo,
                tokensEntrada,
                tokensSaida,
                duracaoMs: Date.now() - inicio,
            };
        }

        const porArquivo = new Map<string, number[]>();
        for (const t of trechos) {
            const paginas = porArquivo.get(t.fonte) ?? [];
            if (t.pagina && !paginas.includes(t.pagina)) paginas.push(t.pagina);
            porArquivo.set(t.fonte, paginas);
        }
        const fontes = comTitulos([...porArquivo].map(([fonte, paginas]) => ({ fonte, paginas: paginas.sort((a, b) => a - b) })));
        const { busca } = plano;

        const resposta = await ChatMessage.create({
            visitanteId, conversaId: conversa._id, text: answer, sender: 'bot',
            metadata: {
                fontes,
                perguntaId,
                modo,
                ...(plano.treino ? { treino: plano.treino } : {}),
                busca: {
                    texto: busca.texto, maiorScore: busca.maiorScore, trechosUsados: trechos.length, modelo: MODELO_EMBEDDING,
                    ...(busca.ids ? { ids: busca.ids } : {}), ...(busca.falha ? { falha: busca.falha } : {}),
                },
                geracao,
            },
        });

        // O modo treino muda a questão em aberto; o chat mostra os botões de resposta enquanto houver uma.
        const treinoPendente = Boolean((await Conversa.findById(conversa._id).select('treino.questaoId').lean<{ treino?: { questaoId?: string | null } }>())?.treino?.questaoId);

        return NextResponse.json({
            success: true,
            resposta: answer,
            fontes,
            semBase: busca.falha,
            mensagemId: resposta._id,
            conversaId: conversa._id,
            treinoPendente,
            restantesHoje,
        });

    } catch (err) {
        if (perguntaId) await marcarComoFalha(perguntaId);
        // O detalhe fica só no log: texto técnico (do banco, de um serviço externo) não ajuda o
        // estudante e expõe o funcionamento interno.
        console.error('❌ Erro crítico capturado na rota /api/llm:', err);
        return respostaDeAviso(AVISO_FALHA, 500, 'falha');
    }
}
