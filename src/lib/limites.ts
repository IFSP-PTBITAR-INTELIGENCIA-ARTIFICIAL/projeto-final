import { createHash } from 'node:crypto';
import ChatMessage from '@/models/ChatMessage';
import UsoDaRede from '@/models/UsoDaRede';
import { numeroDoAmbiente } from '@/lib/ambiente';

// Limites de uso. O app é aberto a todos, sem login, e as respostas usam cotas gratuitas
// compartilhadas (Groq para escrever, Pinecone para buscar nas fontes). Sem limite, uma pessoa ou
// um script gastaria a cota do dia de todo mundo. Contam também as tentativas que falharam,
// porque cada uma já gastou cota (ver /api/llm).

// Por visitante (cookie anônimo, src/lib/visitante.ts).
export const LIMITE_POR_MINUTO = numeroDoAmbiente('RATE_LIMIT_PER_MINUTE', 4);
// O teto real é a cota diária da Groq, dividida por todos (cerca de 230 perguntas por dia no
// CultivAI, com 3 modelos). Simulação de 28/10/2026 com 20 pessoas: com 40 por dia, só 0,9% dos
// pedidos eram barrados, e uma pessoa sozinha não gasta mais que uma fração da cota.
export const LIMITE_POR_DIA = numeroDoAmbiente('RATE_LIMIT_PER_DAY', 40);

// Por rede (IP). Apagar o cookie zera o limite do visitante; o da rede continua. Folgado, porque
// uma turma inteira no wi-fi do câmpus sai pelo mesmo IP: 35 estudantes com umas 6 perguntas cada
// cabem nas 200 do dia. Ajustável na Vercel sem mudar o código.
export const LIMITE_DA_REDE_POR_MINUTO = numeroDoAmbiente('RATE_LIMIT_IP_PER_MINUTE', 20);
export const LIMITE_DA_REDE_POR_DIA = numeroDoAmbiente('RATE_LIMIT_IP_PER_DAY', 200);

// O limite diário renova à meia-noite de Brasília. O Brasil não tem horário de verão desde 2019,
// então Brasília é sempre UTC-3.
const FUSO_BRASILIA = '-03:00';

export function meiaNoiteDeHoje(agora = new Date()): Date {
    const [dia, mes, ano] = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric' })
        .format(agora).split('/');
    return new Date(`${ano}-${mes}-${dia}T00:00:00${FUSO_BRASILIA}`);
}

/** Segundos até a próxima meia-noite de Brasília (para o cabeçalho Retry-After). */
export const segundosAteMeiaNoite = (agora = new Date()) =>
    Math.max(60, Math.ceil((meiaNoiteDeHoje(agora).getTime() + 86_400_000 - agora.getTime()) / 1000));

const umMinutoAtras = () => new Date(Date.now() - 60_000);

// ---- Visitante ----

const perguntasDoVisitante = (visitanteId: string, desde: Date) =>
    ChatMessage.countDocuments({ visitanteId, sender: 'user', createdAt: { $gte: desde } });

export const perguntasDeHoje = (visitanteId: string) => perguntasDoVisitante(visitanteId, meiaNoiteDeHoje());

export const perguntasRestantesHoje = async (visitanteId: string | null) =>
    visitanteId ? Math.max(0, LIMITE_POR_DIA - await perguntasDeHoje(visitanteId)) : LIMITE_POR_DIA;

// ---- Rede ----

// Na Vercel, x-forwarded-for traz o IP de quem acessou (a própria Vercel preenche).
const ipDe = (req: Request) =>
    req.headers.get('x-forwarded-for')?.split(',')[0].trim() || req.headers.get('x-real-ip') || 'desconhecido';

// Resumo do IP: o banco guarda isto, nunca o IP. Com SAL_DA_REDE (texto aleatório, opcional) na
// Vercel, nem quem tem acesso ao banco consegue testar IPs um a um para descobrir qual era.
export const redeDe = (req: Request) =>
    createHash('sha256').update(`${process.env.SAL_DA_REDE ?? ''}|${ipDe(req)}`).digest('base64url').slice(0, 22);

const usosDaRede = (rede: string, desde: Date) => UsoDaRede.countDocuments({ rede, criadaEm: { $gte: desde } });

// ---- Conferência ----

export type MotivoDoLimite = 'minuto' | 'dia' | 'redeMinuto' | 'redeDia';

/**
 * Registra a pergunta na conta da rede e diz se algum limite passou. A pergunta já deve estar
 * gravada (ChatMessage): contando depois de gravar, pedidos ao mesmo tempo enxergam os que
 * gravaram antes, e nenhum passa junto. Se passou, `desfazer` apaga o registro da rede.
 */
export async function conferirLimites(visitanteId: string, rede: string) {
    const uso = await UsoDaRede.create({ rede });
    const [ultimoMinuto, feitasHoje, redeMinuto, redeHoje] = await Promise.all([
        perguntasDoVisitante(visitanteId, umMinutoAtras()),
        perguntasDeHoje(visitanteId),
        usosDaRede(rede, umMinutoAtras()),
        usosDaRede(rede, meiaNoiteDeHoje()),
    ]);
    // O diário primeiro: esperar um minuto não resolve, e a mensagem precisa dizer isso.
    const motivo: MotivoDoLimite | null =
        feitasHoje > LIMITE_POR_DIA ? 'dia'
            : redeHoje > LIMITE_DA_REDE_POR_DIA ? 'redeDia'
                : ultimoMinuto > LIMITE_POR_MINUTO ? 'minuto'
                    : redeMinuto > LIMITE_DA_REDE_POR_MINUTO ? 'redeMinuto'
                        : null;
    return {
        motivo,
        feitasHoje,
        desfazer: () => UsoDaRede.deleteOne({ _id: uso._id }),
    };
}

// ---- Mensagens ----
// Mostradas no chat como aviso, com título e explicação: a pessoa entende por que foi barrada,
// quando pode voltar e que não fez nada de errado.

const COTA_GRATUITA = 'O assistente é gratuito e aberto a todos, e usa serviços de inteligência artificial com uma cota diária dividida entre todos os estudantes.';

export type AvisoDeLimite = { titulo: string; texto: string; esperaSegundos: number };

export function avisoDoLimite(motivo: MotivoDoLimite): AvisoDeLimite {
    switch (motivo) {
        case 'minuto':
            return {
                titulo: 'Muitas perguntas seguidas',
                texto: `Cada pessoa pode fazer até ${LIMITE_POR_MINUTO} perguntas por minuto, para que o assistente continue rápido para todos. Aguarde cerca de um minuto e pergunte de novo: as suas perguntas de hoje continuam valendo.`,
                esperaSegundos: 60,
            };
        case 'dia':
            return {
                titulo: 'Você chegou ao limite de hoje',
                texto: `Você fez as ${LIMITE_POR_DIA} perguntas de hoje. ${COTA_GRATUITA} O limite por pessoa garante que sobre para todo mundo. Ele renova à meia-noite (horário de Brasília). Suas conversas continuam guardadas para revisar.`,
                esperaSegundos: segundosAteMeiaNoite(),
            };
        case 'redeMinuto':
            return {
                titulo: 'Muitas perguntas ao mesmo tempo nesta rede',
                texto: 'Várias pessoas da mesma rede (por exemplo, o wi-fi do câmpus) estão perguntando ao mesmo tempo, e o assistente segura um pouco para dar conta de todos. Aguarde cerca de um minuto e pergunte de novo.',
                esperaSegundos: 60,
            };
        case 'redeDia':
            return {
                titulo: 'Esta rede chegou ao limite de hoje',
                texto: `Hoje já saíram ${LIMITE_DA_REDE_POR_DIA} perguntas desta rede (por exemplo, o wi-fi do câmpus ou da sua casa), o máximo por rede. ${COTA_GRATUITA} O limite por rede impede que um só lugar gaste a cota de todos. Ele renova à meia-noite (horário de Brasília).`,
                esperaSegundos: segundosAteMeiaNoite(),
            };
    }
}

// A cota gratuita da Groq (que escreve as respostas) acabou ou está no limite por minuto.
export const AVISO_COTA_DA_IA: AvisoDeLimite = {
    titulo: 'Muita gente usando o assistente agora',
    texto: `${COTA_GRATUITA} Muitas perguntas chegaram juntas e essa cota se esgotou por enquanto. Não é nada com a sua pergunta: tente de novo em alguns minutos. Se continuar, tente mais tarde.`,
    esperaSegundos: 60,
};

export const AVISO_FALHA: AvisoDeLimite = {
    titulo: 'Não foi possível responder',
    texto: 'O assistente não conseguiu responder agora. Tente de novo em instantes.',
    esperaSegundos: 0,
};
