import mongoose from 'mongoose';

const ChatMessageSchema = new mongoose.Schema({
    // Navegador que perguntou (cookie anônimo, src/lib/visitante.ts). O app não tem login.
    visitanteId: {
        type: String,
        required: true
    },
    conversaId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversa',
        required: true
    },
    text: {
        type: String,
        required: true
    },
    sender: {
        type: String,
        enum: ['user', 'bot'],
        required: true
    },
    timestamp: {
        type: Date,
        default: Date.now
    },
    metadata: {
        fontes: mongoose.Schema.Types.Mixed,
        falhou: Boolean,
        // Pergunta apagada junto com a conversa: sem texto, guardada só para o limite diário
        apagada: Boolean,
        // Pergunta que esta resposta atende, e o resultado da busca na base (relatorio-chat)
        perguntaId: mongoose.Schema.Types.ObjectId,
        // Modo escolhido no chat (duvida, questao, treino) e, no treino, a etapa
        // ({ etapa: 'questao' | 'dica' | 'correcao', questaoId, marcada, acertou })
        modo: String,
        treino: mongoose.Schema.Types.Mixed,
        busca: {
            texto: String, // o que foi buscado: a pergunta, ou ela junto com a anterior
            ids: [String], // trechos lidos pelo id, sem busca (questão citada pelo número)
            maiorScore: Number,
            trechosUsados: Number,
            modelo: String, // modelo de embedding (src/lib/embeddings.mjs)
            falha: { type: String, enum: ['cota', 'limite', 'erro'] } // a busca não aconteceu (aviso na tela)
        },
        // Como a resposta foi gerada, para entender erros e custo
        geracao: {
            versaoPrompt: String, // VERSAO_DO_PROMPT (src/lib/prompt.ts)
            modelo: String,
            tokensEntrada: Number,
            tokensSaida: Number,
            duracaoMs: Number
        },
        // 👍/👎 do estudante (POST /api/chat/avaliacao)
        avaliacao: { type: String, enum: ['boa', 'ruim'] }
    }
}, { timestamps: true });

// O limite de perguntas conta as do visitante por data (src/lib/limites.ts).
ChatMessageSchema.index({ visitanteId: 1, sender: 1, createdAt: -1 });
ChatMessageSchema.index({ conversaId: 1, createdAt: -1 });

export default mongoose.models.ChatMessage || mongoose.model('ChatMessage', ChatMessageSchema);
