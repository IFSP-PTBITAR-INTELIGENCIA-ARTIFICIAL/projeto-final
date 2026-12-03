import { cookies } from 'next/headers';

// O app não tem login: qualquer pessoa usa, a qualquer hora. Para cada navegador guardar as
// próprias conversas e ter o próprio limite de perguntas, ele recebe um identificador aleatório
// num cookie, criado na primeira pergunta. O identificador não diz quem é a pessoa: é só um
// número sorteado (UUID v4, 122 bits), impossível de adivinhar para abrir a conversa de outro.
//
// httpOnly: o JavaScript da página não lê o cookie. Quem apaga os cookies, ou usa outro
// navegador, começa do zero: as conversas anteriores ficam inacessíveis. O limite por rede
// (src/lib/limites.ts) segura quem apaga o cookie para ganhar mais perguntas.

const COOKIE = 'visitante';
const UM_ANO_EM_SEGUNDOS = 365 * 24 * 60 * 60;
const FORMATO = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/**
 * O identificador do visitante, ou null se ainda não tem (nunca perguntou nada).
 * Com criar: true, cria e grava o cookie na resposta (só em Route Handlers e Server Functions).
 */
export async function visitanteAtual({ criar = false } = {}): Promise<string | null> {
    const loja = await cookies();
    const atual = loja.get(COOKIE)?.value;
    if (atual && FORMATO.test(atual)) return atual;
    if (!criar) return null;

    const novo = crypto.randomUUID();
    loja.set(COOKIE, novo, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: UM_ANO_EM_SEGUNDOS,
        path: '/',
    });
    return novo;
}
