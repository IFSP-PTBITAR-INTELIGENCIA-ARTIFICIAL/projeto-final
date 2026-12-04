import { NextResponse } from 'next/server';
import { LIMIAR_RELEVANCIA, MODELO_EMBEDDING, NAMESPACE_DA_BASE, gerarEmbeddings } from '@/lib/embeddings.mjs';
import dbConnect from '@/lib/mongodb';
import ChatMessage from '@/models/ChatMessage';
import Conversa from '@/models/Conversa';
import { conversaDoVisitante, tituloDe } from '@/lib/conversas';
import { visitanteAtual } from '@/lib/visitante';
import { gerarResposta, type MensagemGroq } from '@/lib/modelos';
import { VERSAO_DO_PROMPT, montarPrompt } from '@/lib/prompt';
import { comTitulos, tituloDoDocumento } from '@/lib/documentos';
import { AVISO_COTA_DA_IA, AVISO_FALHA, LIMITE_POR_DIA, avisoDoLimite, conferirLimites, redeDe, type AvisoDeLimite } from '@/lib/limites';

// O limiar de relevância (LIMIAR_RELEVANCIA) vem de src/lib/embeddings.mjs, junto com o modelo:
// a escala dos scores muda de um modelo para outro.
// Até 4 trechos: uma pergunta sobre um assunto costuma trazer uma ou duas questões de provas e a
// disciplina do PPC que trata dele. Cada questão é um trecho inteiro (até ~3.000 caracteres).
const TRECHOS_NO_CONTEXTO = 4;
const TRECHOS_BUSCADOS = 6;
// Cada etapa da busca na base (embedding da pergunta e consulta ao índice). Normalmente leva
// menos de 1 s; passado o prazo, a resposta sai sem a base, com o aviso na tela.
const PRAZO_DA_BUSCA_MS = 8_000;
const MENSAGENS_DE_HISTORICO = 4;
const CARACTERES_POR_MENSAGEM_DO_HISTORICO = 500;

// rotulo: de onde o trecho veio, gravado na ingestão ("ENADE 2014, questão 12"; ver
// scripts/ingerir-base.mjs). Vai para a IA, que o usa para citar a fonte.
type Trecho = { texto: string; fonte: string; pagina?: number; rotulo?: string };

// Junta palavras hifenizadas na quebra de linha e normaliza espaços
const limparTrecho = (t: string) => t.replace(/-\n/g, '').replace(/\s+/g, ' ').trim();

// "e a alternativa C?" ou "por quê?" sozinhas viram um vetor de busca vago, e a busca traz
// trechos de outro assunto. Juntar com a pergunta anterior mantém o tema.
const PARECE_CONTINUACAO = /^(e|mas|mais|outr[ao]s?|isso|esse|essa|nesse|nessa|tamb[eé]m|por que|porque|como assim)(\s|[,?!.]|$)/i;

function textoParaBusca(pergunta: string, perguntaAnterior: string | null): string {
    const curta = pergunta.trim().split(/\s+/).length <= 4;
    if (perguntaAnterior && (curta || PARECE_CONTINUACAO.test(pergunta.trim()))) return `${perguntaAnterior}\n${pergunta}`;
    return pergunta;
}

// maiorScore fica gravado com a resposta: perguntas com score baixo apontam assuntos que
// faltam na base (npm run relatorio-chat). null = a busca não aconteceu.
async function buscarTrechos(texto: string, cfg: { pinecone: string; host: string }): Promise<{ trechos: Trecho[]; maiorScore: number | null; falha?: FalhaDaBusca }> {
    try {
        const [vector] = await gerarEmbeddings([texto], { tipo: 'query', apiKey: cfg.pinecone, prazoMs: PRAZO_DA_BUSCA_MS });

        const res = await fetch(`https://${cfg.host}/query`, {
            method: 'POST',
            headers: { 'Api-Key': cfg.pinecone, 'Content-Type': 'application/json', 'X-Pinecone-Api-Version': '2025-04' },
            signal: AbortSignal.timeout(PRAZO_DA_BUSCA_MS),
            body: JSON.stringify({ vector, topK: TRECHOS_BUSCADOS, namespace: NAMESPACE_DA_BASE, includeMetadata: true }),
        });
        if (!res.ok) throw new Error(`Pinecone ${res.status}: ${await res.text()}`);
        const matches: { score: number; metadata?: Record<string, unknown> }[] = (await res.json()).matches || [];
        console.log(`🔍 Pinecone: ${matches.map((m) => m.score.toFixed(3)).join(', ') || 'nenhum resultado'} (limiar ${LIMIAR_RELEVANCIA})`);

        const trechos = matches
            .filter((m) => m.score >= LIMIAR_RELEVANCIA && typeof m.metadata?.texto === 'string')
            .slice(0, TRECHOS_NO_CONTEXTO)
            .map((m) => ({
                texto: limparTrecho(String(m.metadata!.texto)),
                fonte: String(m.metadata!.fonte ?? 'documento'),
                pagina: typeof m.metadata!.pagina === 'number' ? m.metadata!.pagina : undefined,
                rotulo: typeof m.metadata!.rotulo === 'string' ? m.metadata!.rotulo : undefined,
            }));
        return { trechos, maiorScore: matches.length ? Math.max(...matches.map((m) => m.score)) : null };
    } catch (err) {
        // Sem a base, o prompt manda dizer que não há fontes para responder. O motivo vai para a
        // tela, para o estudante saber que a busca nas fontes não aconteceu.
        const mensagem = err instanceof Error ? err.message : String(err);
        console.warn('⚠️ Busca na base indisponível:', mensagem);
        return { trechos: [], maiorScore: null, falha: motivoDaFalha(mensagem) };
    }
}

// 429 do Pinecone Inference: a cota mensal gratuita acabou, ou muitas buscas no mesmo minuto.
// Qualquer outro erro: busca fora do ar.
type FalhaDaBusca = 'cota' | 'limite' | 'erro';
function motivoDaFalha(mensagem: string): FalhaDaBusca {
    if (!/\b429\b/.test(mensagem)) return 'erro';
    return /month|monthly|quota|mensal|RESOURCE_EXHAUSTED/i.test(mensagem) ? 'cota' : 'limite';
}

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

        await Conversa.updateOne({ _id: conversa._id }, {
            $inc: { perguntas: 1 },
            $set: { ultimaMensagemEm: new Date(), ...(!conversa.titulo && tituloDe(userPrompt) ? { titulo: tituloDe(userPrompt) } : {}) },
        });
        const historico = [...recentes].reverse();
        const perguntaAnterior = recentes.find((m) => m.sender === 'user')?.text ?? null;

        const busca = textoParaBusca(userPrompt, perguntaAnterior);
        const { trechos, maiorScore, falha: falhaDaBusca } = await buscarTrechos(busca, { pinecone: pineconeKey, host: pineconeHost });

        const contexto = trechos
            .map((t) => `[${t.rotulo ?? tituloDoDocumento(t.fonte)}${t.pagina ? `, p. ${t.pagina} do PDF` : ''}] ${t.texto}`)
            .join('\n\n');
        const systemPrompt = montarPrompt({ hoje: hoje(), contexto });

        const messages: MensagemGroq[] = [
            { role: 'system', content: systemPrompt },
            ...historico.map((m) => ({
                role: (m.sender === 'user' ? 'user' : 'assistant') as MensagemGroq['role'],
                content: String(m.text).slice(0, CARACTERES_POR_MENSAGEM_DO_HISTORICO),
            })),
            { role: 'user', content: userPrompt },
        ];

        const gerada = await gerarResposta(messages);
        if (!gerada.texto) {
            await marcarComoFalha(perguntaId);
            // Todos os modelos da fila falharam. Quase sempre é a cota gratuita da Groq.
            const cota = /rate_limit|429|RESOURCE_EXHAUSTED|UNAVAILABLE|high demand|timeout|aborted/i.test(gerada.erro);
            // A pergunta contou no limite: o contador da tela acompanha.
            const restantes = { restantesHoje: Math.max(0, LIMITE_POR_DIA - feitasHoje) };
            return cota ? respostaDeAviso(AVISO_COTA_DA_IA, 503, 'cotaDaIa', restantes) : respostaDeAviso(AVISO_FALHA, 502, 'falha', restantes);
        }
        const answer = gerada.texto;

        const porArquivo = new Map<string, number[]>();
        for (const t of trechos) {
            const paginas = porArquivo.get(t.fonte) ?? [];
            if (t.pagina && !paginas.includes(t.pagina)) paginas.push(t.pagina);
            porArquivo.set(t.fonte, paginas);
        }
        const fontes = comTitulos([...porArquivo].map(([fonte, paginas]) => ({ fonte, paginas: paginas.sort((a, b) => a - b) })));

        const resposta = await ChatMessage.create({
            visitanteId, conversaId: conversa._id, text: answer, sender: 'bot',
            metadata: {
                fontes,
                perguntaId,
                busca: { texto: busca, maiorScore, trechosUsados: trechos.length, modelo: MODELO_EMBEDDING, ...(falhaDaBusca ? { falha: falhaDaBusca } : {}) },
                geracao: {
                    versaoPrompt: VERSAO_DO_PROMPT,
                    modelo: gerada.modelo,
                    tokensEntrada: gerada.tokensEntrada ?? 0,
                    tokensSaida: gerada.tokensSaida ?? 0,
                    duracaoMs: Date.now() - inicio,
                },
            },
        });

        return NextResponse.json({
            success: true,
            resposta: answer,
            fontes,
            semBase: falhaDaBusca,
            mensagemId: resposta._id,
            conversaId: conversa._id,
            // feitasHoje já inclui esta pergunta
            restantesHoje: Math.max(0, LIMITE_POR_DIA - feitasHoje),
        });

    } catch (err) {
        if (perguntaId) await marcarComoFalha(perguntaId);
        // O detalhe fica só no log: texto técnico (do banco, de um serviço externo) não ajuda o
        // estudante e expõe o funcionamento interno.
        console.error('❌ Erro crítico capturado na rota /api/llm:', err);
        return respostaDeAviso(AVISO_FALHA, 500, 'falha');
    }
}
