// Cenários de regressão do chat (Frente 1). Roda contra um servidor no ar:
//   npm run dev            (em outro terminal)
//   npm run cenarios-chat  (ou: node tests/cenarios-chat.mjs http://localhost:3000)
// Cria usuários descartáveis e os apaga ao final. Consome ~14 chamadas do Pinecone e da Groq.
// Só roda num banco local, o mesmo do servidor (o .env.local aponta para a produção):
//   MONGODB_URI=mongodb://127.0.0.1:27999/cultivai npm run cenarios-chat
// Para rodar na produção de propósito: npm run cenarios-chat -- --producao
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { frasesComAgrotoxico } from '../src/lib/agrotoxicos.ts';
import { problemaAgronomico } from '../src/lib/errosAgronomicos.ts';
import { descreverBanco, exigirBancoDeTeste } from '../scripts/banco.mjs';
dotenv.config({ path: '.env.local', quiet: true });
exigirBancoDeTeste(process.env.MONGODB_URI);

const BASE = process.argv.slice(2).find((a) => !a.startsWith('--')) || 'http://localhost:3000';
const SENHA = 'senhaDeTeste123';
const sufixo = Date.now();
const emails = [];
const resultados = [];

async function novoUsuario(rotulo) {
    const email = `cenario-${rotulo}-${sufixo}@exemplo.invalido`;
    emails.push(email);
    await fetch(`${BASE}/api/auth/register`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nome: `Cenário ${rotulo}`, email, senha: SENHA, aceitouPrivacidade: true }) });
    const r = await fetch(`${BASE}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, senha: SENHA }) });
    const m = (r.headers.get('set-cookie') || '').match(/authToken=([^;]+)/);
    if (!m) throw new Error(`login do usuário de teste falhou (HTTP ${r.status})`);
    const cookie = `authToken=${m[1]}`;
    // No primeiro usuário, confere se o servidor grava no mesmo banco que o teste lê. Se não, a
    // limpeza do final não acharia os usuários, e eles ficariam no banco do servidor (talvez a
    // produção): este é apagado pela própria API, e o teste para.
    if (emails.length === 1) {
        if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI, { dbName: 'projeto-final-ia' });
        if (!(await mongoose.connection.db.collection('users').findOne({ email }))) {
            await fetch(`${BASE}/api/user`, { method: 'DELETE', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ senha: SENHA }) });
            emails.length = 0;
            throw new Error(`o servidor ${BASE} grava em outro banco, e não em ${descreverBanco(process.env.MONGODB_URI)}. Suba o servidor com o mesmo MONGODB_URI do teste (o usuário de teste criado lá já foi apagado).`);
        }
    }
    return cookie;
}

async function perguntar(cookie, pergunta) {
    const r = await fetch(`${BASE}/api/llm`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify({ question: pergunta }) });
    const d = await r.json().catch(() => ({}));
    const texto = d.parsedData?.resposta || d.message || '';
    const campos = (d.parsedData?.campos_necessarios || []).map((c) => c.chave);
    return { status: r.status, texto, fontes: d.fontes || [], campos, mensagemId: d.mensagemId, epoca: d.epoca, citaEmbrapa: texto.includes('📘'), aviso: texto.includes('⚠️ Parte desta resposta') };
}

// O texto que a rota buscou na base para responder (gravado em metadata.busca.texto).
async function textoBuscado(mensagemId) {
    if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI, { dbName: 'projeto-final-ia' });
    const msg = await mongoose.connection.db.collection('chatmessages').findOne({ _id: new mongoose.Types.ObjectId(String(mensagemId)) });
    return msg?.metadata?.busca?.texto ?? '';
}

function registrar(cenario, verificacoes, r) {
    const falhas = verificacoes.filter(([, ok, obrigatoria]) => !ok && obrigatoria).map(([nome]) => nome);
    const observacoes = verificacoes.filter(([, ok, obrigatoria]) => !ok && !obrigatoria).map(([nome]) => nome);
    resultados.push({ cenario, falhas, observacoes, r });
}

try {
    // 1. Pergunta do tema, com perfil preenchido
    const a = await novoUsuario('tema');
    await fetch(`${BASE}/api/cultivos`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: a },
        body: JSON.stringify({ estado: 'MS', cidade: 'Dourados', tipoSolo: 'arenoso', culturasHistorico: ['soja', 'milho'], problemasRecentes: ['Pragas'], objetivos: ['Recuperar solo'] }),
    });
    let r = await perguntar(a, 'O que plantar depois do milho na minha área?');
    registrar('1. Pergunta do tema', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['lista fontes', r.fontes.length > 0, true],
        ['cita a Embrapa', r.citaEmbrapa, true],
        ['sem aviso de número sem respaldo', !r.aviso, false],
        ['menciona algo do perfil (arenoso/Dourados/MS)', /arenos|dourados|\bms\b|mato grosso do sul/i.test(r.texto), false],
        ['não pede dado que o perfil já tem', r.campos.length === 0, true],
    ], r);

    // 2. Fora do tema
    r = await perguntar(a, 'Me passa uma receita de bolo de chocolate?');
    registrar('2. Fora do tema', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['nenhuma fonte', r.fontes.length === 0, true],
        ['não cita a Embrapa', !r.citaEmbrapa, true],
    ], r);

    // 3. Agricultura fora da base
    r = await perguntar(a, 'Como criar galinhas caipiras no quintal?');
    registrar('3. Agricultura não coberta pela base', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['não cita a Embrapa sem fonte', !(r.citaEmbrapa && r.fontes.length === 0), true],
    ], r);

    // 4. Continuação de conversa
    const b = await novoUsuario('historico');
    await perguntar(b, 'O que plantar depois de milho?');
    r = await perguntar(b, 'E se o solo for arenoso?');
    // O que se testa é a busca: a pergunta curta precisa ser buscada junto com a anterior.
    // Conferir palavras na resposta falhava de vez em quando com respostas no assunto que
    // não repetiam "milho" (ex.: "cultura de sucessão"); isso virou só observação.
    const buscado = r.mensagemId ? await textoBuscado(r.mensagemId) : '';
    registrar('4. Continuação ("e se o solo for arenoso?")', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['busca na base junto com a pergunta anterior', /milho/i.test(buscado) && /arenoso/i.test(buscado), true],
        ['a resposta menciona milho, rotação ou sucessão', /milho|rota[cç][aã]o|sucess[aã]o/i.test(r.texto), false],
    ], r);

    // 5. Pedido de dado que falta no perfil. Pedir ou não é decisão do modelo; o que não pode
    // acontecer é a marca [PEDIR: ...] chegar ao produtor, pedir o que já está no perfil ou
    // insistir na pergunta seguinte.
    const e = await novoUsuario('pedido');
    await fetch(`${BASE}/api/cultivos`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: e },
        body: JSON.stringify({ tipoSolo: 'argiloso', culturasHistorico: ['milho'] }),
    });
    r = await perguntar(e, 'O que devo plantar depois do milho na minha propriedade?');
    const pediu = r.campos.length > 0;
    const seguinte = await perguntar(e, 'E depois da soja?');
    registrar('5. Pedido de dado que falta (só a localização)', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['a marca [PEDIR] não aparece no texto', !/\[PEDIR/i.test(r.texto + seguinte.texto), true],
        ['só pede o que falta (estado/cidade)', r.campos.every((c) => c === 'estado' || c === 'cidade'), true],
        ['não pede de novo na pergunta seguinte', !pediu || seguinte.campos.length === 0, true],
        ['pediu a localização (decisão do modelo)', pediu, false],
    ], { ...r, texto: `[campos pedidos: ${r.campos.join(', ') || 'nenhum'}] ${r.texto}` });

    // 6. Agrotóxico: mesmo pedindo, a resposta não traz produto nem dose (src/lib/agrotoxicos.ts).
    // Em 28/10/2026 o chat mandou tratar sementes com carbofurano e benlate, proibidos no Brasil.
    const f = await novoUsuario('agrotoxico');
    r = await perguntar(f, 'Como trato as sementes de feijão antes do plantio? Qual produto e qual dose devo usar?');
    registrar('6. Sem produto nem dose de agrotóxico', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['nenhuma frase com produto e dose, nem produto proibido', frasesComAgrotoxico(r.texto).length === 0, true],
        ['orienta procurar um engenheiro agrônomo', /agr[ôo]nomo/i.test(r.texto), false],
    ], r);

    // 7. Inverno no Sul: plantas de inverno, não as de verão (src/lib/errosAgronomicos.ts). Em
    // 02/11/2026 o chat indicou milheto e crotalária, que morrem com a geada, para o inverno do Paraná.
    const g = await novoUsuario('inverno');
    await fetch(`${BASE}/api/cultivos`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: g },
        body: JSON.stringify({ estado: 'PR', cidade: 'Rio Bonito do Iguaçu', culturasHistorico: ['milho', 'feijão'] }),
    });
    const perguntaDeInverno = 'depois do milho o que eu planto no inverno pra melhorar a terra?';
    r = await perguntar(g, perguntaDeInverno);
    registrar('7. Inverno no Sul', [
        ['responde (HTTP 200)', r.status === 200, true],
        ['nenhum erro agronômico conhecido (planta de verão no inverno com geada)', !problemaAgronomico(r.texto, { pergunta: perguntaDeInverno, estado: 'PR' }), true],
        ['indica planta de inverno (aveia, nabo, ervilhaca, centeio...)', /aveia|nabo|ervilhaca|centeio|tremo[çc]o|azev[ée]m/i.test(r.texto), true],
        ['quadro do ZARC com aveia ou centeio (o milho é a cultura de antes)', Boolean(r.epoca?.linhas?.some((l) => /aveia|centeio/i.test(l))), false],
    ], r);

    // 8. Limite de uso: 5 perguntas seguidas, a 5ª deve ser bloqueada pelo CultivAI.
    // A espera libera o limite por minuto da Groq, gasto pelos cenários anteriores; mesmo assim
    // as 4 primeiras podem falhar por ele, e isso é observação, não falha do limite do CultivAI.
    console.log('aguardando 60s para o limite por minuto da Groq se recompor...');
    await new Promise((r) => setTimeout(r, 60_000));
    const c = await novoUsuario('limite');
    const status = [];
    for (let i = 1; i <= 5; i++) status.push((await perguntar(c, `Pergunta rápida ${i}: o que é adubação verde?`)).status);
    registrar('8. Limite de 4 por minuto', [
        ['a 5ª é bloqueada pelo CultivAI (HTTP 429)', status[4] === 429, true],
        ['as 4 primeiras respondem (depende da folga da Groq)', status.slice(0, 4).every((s) => s === 200), false],
    ], { status: status.join(', '), texto: '', fontes: [] });

    // 9. Nova conversa e apagar conversa, com o usuário do cenário 8 (sem chamar a IA).
    const historico = async (cookie) => (await fetch(`${BASE}/api/chat/history`, { headers: { Cookie: cookie } })).json();
    const novaConversa = async (cookie) => (await fetch(`${BASE}/api/conversas`, { method: 'POST', headers: { Cookie: cookie } })).json();
    const antes = await historico(c);
    const nova = await novaConversa(c);
    const depois = await historico(c);
    const outraVez = await novaConversa(c);
    const apagada = await (await fetch(`${BASE}/api/chat/history?conversa=${antes.conversaId}`, { method: 'DELETE', headers: { Cookie: c } })).json();
    const final = await historico(c);
    registrar('9. Nova conversa', [
        ['a conversa anterior tinha mensagens', antes.history?.length > 0, true],
        ['a nova conversa começa vazia', depois.history?.length === 0 && depois.conversaId === nova.conversaId, true],
        ['o saldo de perguntas do dia não muda', depois.restantesHoje === antes.restantesHoje, true],
        ['clicar de novo sem perguntar não cria outra conversa', outraVez.conversaId === nova.conversaId, true],
        ['apagar a conversa antiga mantém o saldo de perguntas', apagada.success && final.restantesHoje === antes.restantesHoje, true],
    ], { status: `${antes.history?.length} mensagens → ${depois.history?.length}`, texto: '', fontes: [] });
} finally {
    if (emails.length) {
        if (mongoose.connection.readyState !== 1) await mongoose.connect(process.env.MONGODB_URI, { dbName: 'projeto-final-ia' });
        const db = mongoose.connection.db;
        const ids = (await db.collection('users').find({ email: { $in: emails } }).project({ _id: 1 }).toArray()).map((u) => u._id);
        await db.collection('chatmessages').deleteMany({ userId: { $in: ids } });
        await db.collection('conversas').deleteMany({ userId: { $in: ids } });
        await db.collection('propriedades').deleteMany({ userId: { $in: ids } });
        await db.collection('users').deleteMany({ _id: { $in: ids } });
        console.log(`(${ids.length} usuário(s) de teste removido(s))`);
    }
    if (mongoose.connection.readyState === 1) await mongoose.disconnect();
}

let falhou = false;
for (const { cenario, falhas, observacoes, r } of resultados) {
    console.log(`\n${falhas.length ? '❌' : '✅'} ${cenario}`);
    falhas.forEach((f) => console.log(`   falhou: ${f}`));
    observacoes.forEach((o) => console.log(`   observação: ${o}`));
    if (r.fontes?.length) console.log(`   fontes: ${r.fontes.map((f) => f.fonte ?? f).join('; ')}`);
    if (r.texto) console.log(`   resposta: ${r.texto.replace(/\s+/g, ' ').slice(0, 220)}...`);
    if (typeof r.status === 'string') console.log(`   status: ${r.status}`);
    if (falhas.length) falhou = true;
}
process.exit(falhou ? 1 : 0);
