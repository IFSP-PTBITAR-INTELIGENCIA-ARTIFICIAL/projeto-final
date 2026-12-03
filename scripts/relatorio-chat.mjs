// Relatório do uso do chat:
//   - cota da IA nas últimas 24 horas e perguntas que ficaram sem resposta;
//   - avaliações e tokens por versão do prompt (src/lib/prompt.ts);
//   - respostas marcadas com 👎 pelos estudantes, para investigar o que a IA errou;
//   - perguntas cuja busca na base achou pouco → assuntos que faltam nas fontes indexadas.
// Uso: npm run relatorio-chat [-- --dias 30 --limite 0.42]
// Lê o MongoDB (.env.local) e não consome cota de nenhuma API. Não mostra quem perguntou.
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { bancoLocal, descreverBanco } from './banco.mjs';
import { FAIXA_FORA_DO_TEMA, FAIXA_POUCA_COBERTURA, MODELO_EMBEDDING } from '../src/lib/embeddings.mjs';
dotenv.config({ path: '.env.local', quiet: true });

const opcao = (nome, padrao) => {
    const i = process.argv.indexOf(`--${nome}`);
    return i > -1 ? Number(process.argv[i + 1]) : padrao;
};
const DIAS = opcao('dias', 30);
// Faixas de score do modelo de embedding (src/lib/embeddings.mjs). Elas se sobrepõem, então a
// lista de lacunas é de candidatos: cada pergunta precisa ser lida.
const FAIXAS = { foraDoTema: FAIXA_FORA_DO_TEMA, poucaCobertura: opcao('limite', FAIXA_POUCA_COBERTURA) };

const data = (d) => new Date(d).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
const curto = (t, n) => { const s = String(t).replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n)}…` : s; };
// Perguntas apagadas não dizem nada sobre o assunto.
const perguntaDeVerdade = (t) => t && t !== '[apagada]';

await mongoose.connect(process.env.MONGODB_URI, { dbName: 'projeto-final-ia' });
console.log(`Banco: ${descreverBanco(process.env.MONGODB_URI)}${bancoLocal(process.env.MONGODB_URI) ? ' (local)' : ''}`);
try {
    const mensagens = mongoose.connection.db.collection('chatmessages');
    const desde = new Date(Date.now() - DIAS * 86_400_000);
    const respostas = await mensagens.find({ sender: 'bot', createdAt: { $gte: desde }, 'metadata.perguntaId': { $exists: true } }).toArray();
    const perguntas = new Map((await mensagens
        .find({ _id: { $in: respostas.map((r) => r.metadata.perguntaId) } })
        .project({ text: 1 }).toArray()).map((p) => [String(p._id), p.text]));
    const comPergunta = respostas
        .map((r) => ({ ...r, pergunta: perguntas.get(String(r.metadata.perguntaId)) }))
        .filter((r) => perguntaDeVerdade(r.pergunta));

    const boas = comPergunta.filter((r) => r.metadata.avaliacao === 'boa');
    const ruins = comPergunta.filter((r) => r.metadata.avaliacao === 'ruim');
    console.log(`\n📊 Últimos ${DIAS} dias: ${comPergunta.length} respostas, ${boas.length} 👍 e ${ruins.length} 👎`);

    // Cota da IA nas últimas 24 horas, somando todos os usuários. A Groq gratuita dava 200 mil
    // tokens por dia por modelo (medido no CultivAI em 29/10/2026; confira o plano atual). Quando
    // um modelo enche, o próximo da fila responde; se a fila inteira falha, a pergunta fica sem
    // resposta.
    const COTA_DIARIA_GROQ = 200_000;
    const ha24h = new Date(Date.now() - 86_400_000);
    const ultimas = await mensagens.find({ sender: 'bot', createdAt: { $gte: ha24h } }).project({ 'metadata.geracao': 1 }).toArray();
    const porModelo = new Map();
    for (const r of ultimas) {
        const g = r.metadata?.geracao;
        if (!g?.modelo) continue;
        const s = porModelo.get(g.modelo) ?? { respostas: 0, tokens: 0 };
        s.respostas++;
        s.tokens += (g.tokensEntrada ?? 0) + (g.tokensSaida ?? 0);
        porModelo.set(g.modelo, s);
    }
    const semResposta = await mensagens.countDocuments({ sender: 'user', 'metadata.falhou': true, createdAt: { $gte: ha24h } });
    console.log('\n⛽ Cota da IA nas últimas 24 horas (todos os usuários)');
    if (!porModelo.size) console.log('   nenhuma resposta');
    for (const [modelo, s] of [...porModelo].sort()) {
        if (modelo.startsWith('groq:')) {
            const uso = s.tokens / COTA_DIARIA_GROQ;
            console.log(`   ${modelo.padEnd(36)} ${String(s.respostas).padStart(4)} respostas, ${s.tokens.toLocaleString('pt-BR')} tokens (${Math.round(uso * 100)}% da cota diária)${uso >= 0.7 ? '  ⚠️ acima de 70%' : ''}`);
        } else {
            console.log(`   ${modelo.padEnd(36)} ${String(s.respostas).padStart(4)} respostas`);
        }
    }
    console.log(`   perguntas sem resposta (a fila inteira falhou): ${semResposta}${semResposta ? '  ⚠️' : ''}`);

    // Versões do prompt (src/lib/prompt.ts): ao mudar as instruções, a versão sobe, e aqui dá
    // para ver se as avaliações e o consumo de tokens melhoraram.
    const porVersao = new Map();
    for (const r of comPergunta) {
        const g = r.metadata.geracao ?? {};
        const versao = g.versaoPrompt ?? '(sem versão)';
        const s = porVersao.get(versao) ?? { n: 0, boas: 0, ruins: 0, tokens: 0 };
        s.n++;
        if (r.metadata.avaliacao === 'boa') s.boas++;
        if (r.metadata.avaliacao === 'ruim') s.ruins++;
        s.tokens += (g.tokensEntrada ?? 0) + (g.tokensSaida ?? 0);
        porVersao.set(versao, s);
    }
    console.log(`\n🧪 Por versão do prompt (últimos ${DIAS} dias)`);
    if (!porVersao.size) console.log('   nenhuma resposta');
    else console.log('   versão         respostas   👍   👎  tokens por resposta');
    for (const [versao, s] of [...porVersao].sort()) {
        console.log(`   ${versao.padEnd(14)} ${String(s.n).padStart(9)}  ${String(s.boas).padStart(3)}  ${String(s.ruins).padStart(3)}  ${String(Math.round(s.tokens / s.n)).padStart(19)}`);
    }

    console.log(`\n👎 Respostas avaliadas como ruins (${ruins.length})`);
    if (!ruins.length) console.log('   nenhuma');
    for (const r of ruins) {
        const score = r.metadata.busca?.maiorScore;
        console.log(`\n   ${data(r.createdAt)} | busca ${score != null ? score.toFixed(2) : '—'} | ${r.metadata.busca?.trechosUsados ?? 0} trecho(s)`);
        console.log(`   P: ${curto(r.pergunta, 200)}`);
        console.log(`   R: ${curto(r.text, 300)}`);
    }

    // Mesma pergunta feita várias vezes aparece uma vez, com a contagem.
    const lacunas = new Map();
    for (const r of comPergunta) {
        const score = r.metadata.busca?.maiorScore;
        if (score == null || score >= FAIXAS.poucaCobertura) continue;
        const chave = r.pergunta.trim().toLowerCase();
        const atual = lacunas.get(chave);
        if (atual) atual.vezes++;
        else lacunas.set(chave, { pergunta: r.pergunta, score, vezes: 1, foraDoTema: score < FAIXAS.foraDoTema });
    }
    const lista = [...lacunas.values()].sort((a, b) => a.score - b.score);
    const atual = FAIXAS;
    const imprimir = (titulo, itens) => {
        console.log(`\n${titulo} (${itens.length})`);
        if (!itens.length) console.log('   nenhuma');
        for (const l of itens) console.log(`   ${l.score.toFixed(2)}  ${l.vezes > 1 ? `[${l.vezes}x] ` : ''}${curto(l.pergunta, 160)}`);
    };
    imprimir(`🔎 Pouca cobertura na base (busca entre ${atual.foraDoTema.toFixed(2)} e ${atual.poucaCobertura.toFixed(2)}) — candidatos a novos documentos`,
        lista.filter((l) => !l.foraDoTema).reverse());
    imprimir(`🚫 Busca abaixo de ${atual.foraDoTema.toFixed(2)} — em geral, fora do tema`, lista.filter((l) => l.foraDoTema));
    console.log(`\nModelo de embedding: ${MODELO_EMBEDDING}. As faixas precisam ser calibradas com as provas e o PPC indexados.\n`);
} finally {
    await mongoose.disconnect();
}
