// Fila de modelos de linguagem, usada pelo chat (/api/llm).

export type MensagemGroq = { role: 'system' | 'user' | 'assistant'; content: string };

// Fila de modelos, tentados em ordem: se um falha (limite, fora do ar, demora, resposta
// cortada), o próximo responde. No plano gratuito cada modelo tem a própria cota, somando
// todos os usuários, então mais modelos = mais perguntas por minuto, sem custo.
// Formato "provedor:modelo". O padrão são os três modelos da Groq da proposta: gpt-oss-120b
// (principal), gpt-oss-20b e qwen3.8-27b (alternativos). A variável MODELOS_IA troca a fila; os
// provedores nvidia e gemini continuam aceitos, com as chaves NVIDIA_API_KEY e GEMINI_API_KEY.
// Na avaliação, cada modelo deve ser medido sozinho, sem a fila (ver a proposta, seção 3).
const MODELOS_IA = (process.env.MODELOS_IA || 'groq:openai/gpt-oss-120b,groq:openai/gpt-oss-20b,groq:qwen/qwen3.8-27b')
    .split(',').map((s) => s.trim()).filter(Boolean);

// Todos aceitam o formato de chat da OpenAI. Provedor sem chave é pulado.
const PROVEDORES: Record<string, { url: string; chave: () => string | undefined }> = {
    groq: { url: 'https://api.groq.com/openai/v1/chat/completions', chave: () => process.env.GROQ_API_KEY },
    nvidia: { url: 'https://integrate.api.nvidia.com/v1/chat/completions', chave: () => process.env.NVIDIA_API_KEY },
    gemini: { url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', chave: () => process.env.GEMINI_API_KEY },
};

// Um modelo que trava não pode prender a pergunta (no CultivAI, um modelo ficou mais de 5
// minutos sem responder). Passado o prazo, o próximo modelo tenta.
const PRAZO_POR_MODELO_MS = 20_000;

// Teto da resposta. No CultivAI, o gpt-oss-20b chegou a entrar em laço repetindo a mesma lista
// até 2.048 tokens: resposta inútil e metade do limite por minuto da Groq. Cortada no teto, a
// resposta é descartada e o próximo modelo tenta.
const TETO_DE_TOKENS_DA_RESPOSTA = 1000;

// Os gpt-oss raciocinam antes de responder, e esse raciocínio conta no limite por minuto. O
// nemotron da NVIDIA, com o raciocínio ligado, gastava os 1.000 tokens só pensando.
function parametrosDoModelo(model: string) {
    if (model.startsWith('openai/gpt-oss')) return { reasoning_effort: 'low' };
    if (model.startsWith('nvidia/nemotron')) return { chat_template_kwargs: { enable_thinking: false } };
    return {};
}

export type Geracao ={ texto: string; erro: string; modelo?: string; tokensEntrada?: number; tokensSaida?: number };

export async function gerarResposta(messages: MensagemGroq[], { tetoDeTokens = TETO_DE_TOKENS_DA_RESPOSTA, temperatura = 0.3 } = {}): Promise<Geracao> {
    let erro = '';
    for (const entrada of MODELOS_IA) {
        const [nomeProvedor, model] = entrada.includes(':') ? [entrada.slice(0, entrada.indexOf(':')), entrada.slice(entrada.indexOf(':') + 1)] : ['groq', entrada];
        const provedor = PROVEDORES[nomeProvedor];
        const chave = provedor?.chave();
        if (!provedor || !chave) {
            console.warn(`⚠️ ${entrada}: provedor desconhecido ou sem chave; pulando.`);
            continue;
        }
        let res: Response;
        try {
            res = await fetch(provedor.url, {
                method: 'POST',
                headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(PRAZO_POR_MODELO_MS),
                body: JSON.stringify({
                    model,
                    messages,
                    temperature: temperatura,
                    max_completion_tokens: tetoDeTokens,
                    ...parametrosDoModelo(model),
                }),
            });
        } catch (e) {
            erro = `${entrada}: ${e instanceof Error ? e.message : e}`;
            console.warn(`⚠️ ${entrada} não respondeu (${erro}); tentando o próximo modelo.`);
            continue;
        }
        if (res.ok) {
            const dados = await res.json();
            const texto = dados.choices?.[0]?.message?.content || '';
            const u = dados.usage ?? {};
            if (dados.choices?.[0]?.finish_reason === 'length') {
                erro = `${entrada} atingiu o teto de ${tetoDeTokens} tokens`;
                console.warn(`⚠️ ${erro} (provável repetição em laço); tentando o próximo modelo.`);
            } else if (texto) {
                console.log(`🎉 Sucesso com ${entrada} — tokens: ${u.prompt_tokens} de entrada + ${u.completion_tokens} de saída.`);
                return { texto, erro: '', modelo: entrada, tokensEntrada: u.prompt_tokens, tokensSaida: u.completion_tokens };
            }
        } else {
            erro = await res.text();
            console.warn(`⚠️ ${entrada} falhou (${res.status}):`, erro.slice(0, 300));
        }
    }
    return { texto: '', erro };
}
