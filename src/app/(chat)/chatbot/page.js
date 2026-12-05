"use client";
import { useState, useEffect, useLayoutEffect, useRef } from "react";
import ReactMarkdown from 'react-markdown';
import ContadorPerguntas from "@/components/ContadorPerguntas";
import Botao from "@/components/ui/Botao";
import Aviso from "@/components/ui/Aviso";
import ConfirmarNaTela from "@/components/ui/ConfirmarNaTela";
import Opcoes from "@/components/ui/Opcoes";
import { Copy, Check, Trash2, MessageSquarePlus, Printer, Mic, SendHorizontal, LoaderCircle, ThumbsUp, ThumbsDown, History, Volume2, Square, Ellipsis, BookOpen, Shuffle, SkipForward } from "lucide-react";
import styles from "../paginas.module.css";
import { NOME_DO_APP } from "@/lib/marca";

// Se a resposta não usou as fontes (recusa, cumprimento), listar os documentos consultados
// sugeriria uma fonte que não foi usada. Por isso as fontes só aparecem quando o texto cita
// alguma, com o marcador 📘 pedido no prompt (src/lib/prompt.ts).
const citouFonte = (texto) => /📘/u.test(texto || "");

// O servidor recusa perguntas acima disto (src/app/api/llm); o contador aparece a partir do aviso.
const LIMITE_PERGUNTA = 1000;
const AVISO_LIMITE = 800;

// Texto da mensagem provisória enquanto a resposta não chega (aparece com os pontos animados)
const PENSANDO = "Pensando...";

// O título vem do catálogo (src/lib/documentos.json); sem ele, o nome do arquivo arrumado.
const partesDaFonte = (fonte) => {
  const arquivo = typeof fonte === "string" ? fonte : fonte?.fonte;
  if (!arquivo) return null;
  const nome = fonte?.titulo || String(arquivo).replace(/\.pdf$/i, "").replace(/[_-]+/g, " ").trim();
  const paginas = Array.isArray(fonte?.paginas) && fonte.paginas.length ? ` (p. ${fonte.paginas.join(", ")} do PDF)` : "";
  const url = /^https:\/\//.test(fonte?.url || "") ? fonte.url : null;
  return { titulo: nome.charAt(0).toUpperCase() + nome.slice(1), paginas, url };
};

const rotuloFonte = (fonte) => {
  const p = partesDaFonte(fonte);
  if (!p) return null;
  return p.url ? <><a href={p.url} target="_blank" rel="noopener noreferrer">{p.titulo}</a>{p.paginas}</> : p.titulo + p.paginas;
};

// Por que a busca nas fontes não aconteceu (metadata.busca.falha, em /api/llm).
const MOTIVO_SEM_BASE = {
  cota: "a cota mensal gratuita da busca acabou e volta no início do próximo mês.",
  limite: "muitas buscas ao mesmo tempo. Pergunte de novo em um minuto.",
  erro: "a busca nas fontes está fora do ar no momento. Tente de novo mais tarde.",
};

// Texto do botão Copiar: a pergunta, a resposta e o que aparece abaixo dela (documentos
// consultados, aviso de resposta sem as fontes), como texto simples.
function textoParaCopiar(msg, pergunta) {
  const partes = [];
  if (pergunta) partes.push(`Pergunta: ${pergunta}`, "");
  partes.push(pergunta ? `Resposta do ${NOME_DO_APP}:\n${msg.text}` : msg.text);
  if (msg.fontes?.length && citouFonte(msg.text)) {
    const fontes = msg.fontes.map(partesDaFonte).filter(Boolean).map((p) => `- ${p.titulo}${p.paginas}${p.url ? ` — ${p.url}` : ""}`);
    partes.push("", "📚 Documentos consultados:", ...fontes);
  }
  if (msg.semBase) partes.push("", `⚠️ Esta resposta não consultou as fontes: ${MOTIVO_SEM_BASE[msg.semBase] ?? MOTIVO_SEM_BASE.erro}`);
  return partes.join("\n");
}

// navigator.clipboard só existe em HTTPS (e localhost); no resto, o jeito antigo.
async function copiarTexto(texto) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const area = document.createElement("textarea");
    area.value = texto;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

// Só respostas gravadas no banco (id do MongoDB) podem ser avaliadas; a saudação inicial e
// as mensagens de erro não têm id.
const respostaGravada = (msg) => msg.sender === "bot" && /^[a-f0-9]{24}$/.test(String(msg.id));


// Modos do assistente (src/lib/modos.ts): o escolhido vai junto com cada mensagem. Cada um tem o
// texto de exemplo do campo e os atalhos para a primeira mensagem.
const MODOS = [
  {
    valor: "duvida", rotulo: "Tirar dúvida", exemplo: "Digite sua dúvida...",
    sugestoes: [
      "Como o ENADE de Análise e Desenvolvimento de Sistemas é organizado?",
      "Qual a diferença entre chave primária e chave estrangeira?",
      "Quais conteúdos de engenharia de software caem no ENADE?",
    ],
  },
  {
    valor: "questao", rotulo: "Explicar questão", exemplo: "Qual questão? Ex.: questão 23 de 2011",
    sugestoes: ["Questão 23 de 2011", "Questão 12 do ENADE 2014", "A questão de tautologia de 2011"],
  },
  {
    valor: "treino", rotulo: "Treinar", exemplo: "Sobre qual assunto? Ex.: banco de dados",
    sugestoes: ["Banco de dados", "Engenharia de software", "Qualquer assunto"],
  },
];
const modoPeloValor = (valor) => MODOS.find((m) => m.valor === valor) ?? MODOS[0];
const LETRAS = ["A", "B", "C", "D", "E"];

const SAUDACAO = `Olá! Sou o ${NOME_DO_APP}. Posso ajudar você a estudar para o ENADE com as provas anteriores e o PPC do curso. Escolha abaixo como quer estudar: **tirar uma dúvida**, **explicar uma questão** das provas ou **treinar** com questões reais.`;
const conversaNova = () => [{ id: crypto.randomUUID(), text: SAUDACAO, sender: "bot" }];

// "hoje", "ontem" ou a data, para a lista de conversas.
function quando(data) {
  const d = new Date(data);
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 86_400_000);
  if (dias === 0) return "hoje";
  if (dias === 1) return "ontem";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

// A conversa aberta fica guardada neste navegador, para voltar a ela ao recarregar a página.
// Um id que não é deste navegador (link de outra pessoa, cookie apagado) é ignorado pela API.
const CHAVE_CONVERSA_ABERTA = "assistente-enade:conversaAberta";
const lerConversaAberta = () => {
  try { return localStorage.getItem(CHAVE_CONVERSA_ABERTA); } catch { return null; }
};

const reconhecimentoDeVoz = () => typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
const sinteseDeFala = () => typeof window !== "undefined" && "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;

// A resposta vem em markdown: a leitura em voz alta pula os símbolos e emojis, e vira
// frases curtas. O Chrome interrompe falas longas (cerca de 15 segundos) sem avisar;
// em pedaços, cada fala termina antes disso.
function frasesParaFala(markdown) {
  return String(markdown || "")
    .split("\n")
    .map((linha) => linha
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/[*_`#>|]+/g, "")
      .replace(/\p{Extended_Pictographic}|️/gu, "")
      .replace(/\s*→\s*/g, ", depois ")
      .replace(/\s+/g, " ")
      .trim())
    .filter((linha) => /[\p{L}\d]/u.test(linha))
    .flatMap((linha) => (/[.!?:;]$/.test(linha) ? linha : `${linha}.`).match(/[^.!?]+(?:[.!?]+|$)/g) || [])
    .flatMap(quebrarFraseLonga)
    .map((frase) => frase.trim())
    .filter(Boolean);
}

// Frase com mais de ~10 segundos de fala é dividida nas vírgulas.
const MAXIMO_POR_FALA = 160;
function quebrarFraseLonga(frase) {
  if (frase.length <= MAXIMO_POR_FALA) return [frase];
  const pedacos = [];
  let atual = "";
  for (const parte of frase.split(/(?<=[,;])\s+/)) {
    if (atual && (atual + " " + parte).length > MAXIMO_POR_FALA) {
      pedacos.push(atual);
      atual = parte;
    } else {
      atual = atual ? `${atual} ${parte}` : parte;
    }
  }
  return atual ? [...pedacos, atual] : pedacos;
}

export default function Chat() {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);
  const [restantes, setRestantes] = useState(null);
  // Limite diário (renova à meia-noite), vindo da API (RATE_LIMIT_PER_DAY; padrão 40)
  const [limiteDiario, setLimiteDiario] = useState(40);
  // Conversa aberta. null até a primeira pergunta de quem nunca usou o chat: a API cria.
  const [conversaId, setConversaId] = useState(null);
  // Lista das conversas guardadas: null enquanto não foi aberta.
  const [conversas, setConversas] = useState(null);
  const [listaAberta, setListaAberta] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [modo, setModo] = useState("duvida");
  // Questão do treino esperando a resposta (o gabarito fica no servidor): mostra as letras
  const [treinoPendente, setTreinoPendente] = useState(false);
  // Uma pergunta por vez: enquanto a resposta não chega, o envio fica bloqueado. Sem isso, duas
  // perguntas seguidas gastavam o limite do dia e as respostas chegavam fora de ordem. A ref
  // segura dois toques rápidos, antes de o estado chegar à tela.
  const [aguardando, setAguardando] = useState(false);
  const aguardandoRef = useRef(false);
  // Texto lido pelo leitor de tela quando a resposta chega (região escondida, aria-live).
  // Na lista inteira, ele releria as mensagens a cada mudança.
  const [anuncio, setAnuncio] = useState("");
  // Menu "Mais" do topo no celular (Imprimir, Apagar): fecha com toque fora ou Esc
  const [menuAberto, setMenuAberto] = useState(false);
  const menuRef = useRef(null);
  useEffect(() => {
    if (!menuAberto) return;
    const fora = (e) => { if (!menuRef.current?.contains(e.target)) setMenuAberto(false); };
    const esc = (e) => { if (e.key === "Escape") { setMenuAberto(false); menuRef.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", fora); document.removeEventListener("keydown", esc); };
  }, [menuAberto]);
  // "Apagar conversa" confirma na própria tela (ConfirmarNaTela). Ao fechar, o foco volta ao botão que abriu a confirmação.
  const [confirmandoApagar, setConfirmandoApagar] = useState(false);
  const origemApagarRef = useRef(null);
  // O reconhecimento de fala do navegador funciona no Chrome e no Edge (inclusive no Android),
  // sem custo. Onde não existe, o botão do microfone não aparece.
  const [temVoz] = useState(() => !!reconhecimentoDeVoz());
  // Leitura das respostas em voz alta, pela voz do próprio aparelho (sem custo e sem internet).
  const [temFala] = useState(() => !!sinteseDeFala());
  const [falandoId, setFalandoId] = useState(null);
  const [copiadoId, setCopiadoId] = useState(null);
  const falaRef = useRef(0);
  const reconhecimentoRef = useRef(null);
  const messagesEndRef = useRef(null);
  // Campo da pergunta: cresce com o texto (até umas 5 linhas, depois rola). Era de uma linha
  // só e escondia as perguntas longas. A "pílula" em volta perde o arredondado total quando
  // passa de uma linha. Roda a cada mudança do texto (digitado, ditado ou apagado no envio) e da
  // largura do campo (o botão vira "Aguarde...", o celular gira).
  const campoRef = useRef(null);
  const entradaRef = useRef(null);
  useLayoutEffect(() => {
    const campo = campoRef.current;
    if (!campo) return;
    const ajustar = () => {
      campo.style.height = "auto";
      const variasLinhas = campo.scrollHeight > campo.offsetHeight + 1;
      campo.style.height = `${campo.scrollHeight}px`;
      if (entradaRef.current) entradaRef.current.dataset.variasLinhas = String(variasLinhas);
    };
    ajustar();
    let largura = campo.offsetWidth;
    const observador = new ResizeObserver(() => {
      if (campo.offsetWidth === largura) return; // a própria mudança de altura não conta
      largura = campo.offsetWidth;
      ajustar();
    });
    observador.observe(campo);
    return () => observador.disconnect();
  }, [inputValue, loading]);

  useEffect(() => {
    async function loadData() {
      // Links: ?conversa= abre uma conversa; ?pergunta= deixa uma pergunta pronta no campo (a
      // pessoa decide se envia). Lidos antes de qualquer espera: em desenvolvimento o efeito
      // roda duas vezes, e a segunda ainda precisa encontrá-los.
      const parametros = new URLSearchParams(window.location.search);
      const conversaDoLink = parametros.get("conversa");
      const perguntaDoLink = parametros.get("pergunta");
      try {
        // Sem login: as conversas são as deste navegador (cookie anônimo, src/lib/visitante.ts).
        const aberta = conversaDoLink || lerConversaAberta();
        const resHistory = await fetch(`/api/chat/history${aberta ? `?conversa=${encodeURIComponent(aberta)}` : ""}`);
        // Uma carga que ficou para trás (a página foi montada de novo, o que o React faz em
        // desenvolvimento) não pode sobrescrever a conversa.
        if (!ativo) return;
        if (conversaDoLink || perguntaDoLink) window.history.replaceState(null, "", "/chatbot");
        if (perguntaDoLink) setInputValue(perguntaDoLink.slice(0, 500));
        if (resHistory.ok) {
          const dataH = await resHistory.json();
          if (!ativo) return;
          if (typeof dataH.restantesHoje === "number") setRestantes(dataH.restantesHoje);
          if (typeof dataH.limiteDiario === "number") setLimiteDiario(dataH.limiteDiario);
          setConversaId(dataH.conversaId ?? null);
          if (dataH.treinoPendente) { setTreinoPendente(true); setModo("treino"); }
          if (dataH.history && dataH.history.length > 0) {
            setMessages(dataH.history);
          } else {
            setMessages(conversaNova());
          }
        }
      } catch (err) {
      } finally {
        if (ativo) setLoading(false);
      }
    }
    let ativo = true;
    loadData();
    return () => { ativo = false; };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Sair da página não deixa a leitura continuando.
  useEffect(() => () => { if (sinteseDeFala()) window.speechSynthesis.cancel(); }, []);

  useEffect(() => {
    if (!conversaId) return;
    try { localStorage.setItem(CHAVE_CONVERSA_ABERTA, conversaId); } catch { }
  }, [conversaId]);

  const copyHistory = () => {
    const debugData = {
      timestamp: new Date().toISOString(),
      history: messages.map(m => ({
        id: m.id,
        sender: m.sender,
        text: m.text
      }))
    };
    navigator.clipboard.writeText(JSON.stringify(debugData, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pararFala = () => {
    falaRef.current += 1;
    if (sinteseDeFala()) window.speechSynthesis.cancel();
    setFalandoId(null);
  };

  const ouvir = (msg) => {
    const estava = falandoId === msg.id;
    pararFala();
    if (estava) return; // o mesmo botão para a leitura
    const frases = frasesParaFala(msg.text);
    if (!frases.length) return;
    // Um número por leitura: o cancel() acima dispara o onerror da leitura anterior, que não
    // pode apagar o estado desta.
    const leitura = falaRef.current;
    const vozes = window.speechSynthesis.getVoices();
    const voz = vozes.find((v) => v.lang.replace("_", "-") === "pt-BR") || vozes.find((v) => v.lang.startsWith("pt"));
    const terminar = () => { if (falaRef.current === leitura) setFalandoId(null); };
    frases.forEach((frase, i) => {
      const fala = new SpeechSynthesisUtterance(frase);
      fala.lang = "pt-BR";
      if (voz) fala.voice = voz;
      fala.onerror = terminar;
      if (i === frases.length - 1) fala.onend = terminar;
      window.speechSynthesis.speak(fala);
    });
    setFalandoId(msg.id);
  };

  // A lista é buscada a cada abertura: muda a cada pergunta feita.
  const alternarLista = async () => {
    if (listaAberta) { setListaAberta(false); return; }
    setListaAberta(true);
    try {
      const r = await fetch('/api/conversas');
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      setConversas(d.conversas);
    } catch (err) {
      console.error("Erro ao listar conversas", err);
      setConversas([]);
    }
  };

  const abrirConversa = async (id) => {
    setListaAberta(false);
    pararFala();
    if (id === conversaId) return;
    try {
      const r = await fetch(`/api/chat/history?conversa=${id}`);
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      setConversaId(d.conversaId ?? null);
      setMessages(d.history?.length ? d.history : conversaNova());
      setTreinoPendente(Boolean(d.treinoPendente));
      if (d.treinoPendente) setModo("treino");
    } catch (err) {
      console.error("Erro ao abrir conversa", err);
    }
  };

  // Começa do zero sem apagar nada: a conversa anterior fica guardada no banco.
  const novaConversa = async () => {
    try {
      const r = await fetch('/api/conversas', { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.message);
      setListaAberta(false);
      pararFala();
      if (d.conversaId !== conversaId) { setMessages(conversaNova()); setTreinoPendente(false); }
      setConversaId(d.conversaId);
    } catch (err) {
      console.error("Erro ao abrir nova conversa", err);
    }
  };

  const pedirApagar = (origem) => {
    origemApagarRef.current = origem;
    setConfirmandoApagar(true);
  };

  const fecharConfirmacao = () => {
    setConfirmandoApagar(false);
    origemApagarRef.current?.focus();
  };

  // Se falhar, o erro aparece na própria confirmação, que continua aberta
  const apagarConversa = async () => {
    const r = await fetch(`/api/chat/history${conversaId ? `?conversa=${conversaId}` : ""}`, { method: 'DELETE' }).catch(() => null);
    const d = await r?.json().catch(() => ({}));
    if (!r?.ok) {
      console.error("Erro ao apagar conversa", d?.message);
      throw new Error("Não deu para apagar agora. Confira a internet e tente de novo.");
    }
    setListaAberta(false);
    pararFala();
    setConversaId(d.conversaId ?? null);
    setMessages(conversaNova());
    setTreinoPendente(false);
    setAnuncio("Conversa apagada.");
    fecharConfirmacao();
  };

  const sendMessageToAPI = async (questionText) => {
    const loadingId = crypto.randomUUID();
    setMessages((prev) => [...prev, { id: loadingId, text: PENSANDO, sender: "bot" }]);
    aguardandoRef.current = true;
    setAguardando(true);

    try {
      const response = await fetch("/api/llm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // O histórico vem do banco, no servidor: só a pergunta, a conversa e o modo vão daqui.
        body: JSON.stringify({ question: questionText, conversaId, modo })
      });

      const data = await response.json();
      // Também nas falhas: a pergunta que falhou depois de passar pelo limite conta nele.
      if (typeof data.restantesHoje === "number") setRestantes(data.restantesHoje);

      let respostaTexto = `Desculpe, ocorreu um erro ao se comunicar com o ${NOME_DO_APP}.`;
      let fontes = [];
      let semBase = null;
      // Limite de uso ou falha: aparece como aviso, com título e o motivo (src/lib/limites.ts)
      let aviso = null;

      if (data.success) {
        respostaTexto = data.resposta || "Sem resposta em texto.";
        if (Array.isArray(data.fontes)) fontes = data.fontes;
        if (data.semBase) semBase = data.semBase;
        if (data.conversaId) setConversaId(data.conversaId);
        if (typeof data.treinoPendente === "boolean") setTreinoPendente(data.treinoPendente);
      } else if (data.message) {
        respostaTexto = data.message; // o motivo real (limite de perguntas, cota da IA...)
        aviso = data.titulo || "Não foi possível responder";
        if (data.motivo === "dia") setRestantes(0);
      }

      // O id do banco substitui o provisório, para a resposta poder ser avaliada.
      setMessages((prev) => prev.map(msg => msg.id === loadingId ? { ...msg, id: data.mensagemId || loadingId, text: respostaTexto, fontes, semBase, aviso } : msg));
      setAnuncio(aviso ? `${aviso}. ${respostaTexto}` : `Resposta do ${NOME_DO_APP}: ${frasesParaFala(respostaTexto).join(" ")}`);
    } catch (err) {
      const texto = "Não deu para falar com o assistente. Confira a sua internet e tente de novo.";
      setMessages((prev) => prev.map(msg => msg.id === loadingId ? { ...msg, text: texto, aviso: "Sem conexão" } : msg));
      setAnuncio(`Sem conexão. ${texto}`);
    } finally {
      aguardandoRef.current = false;
      setAguardando(false);
    }
  };

  const handleSendMessage = async (texto = inputValue) => {
    if (texto.trim() === "" || aguardandoRef.current) return;

    reconhecimentoRef.current?.stop();
    const question = texto;
    setInputValue("");
    setMessages((prev) => [...prev, { id: crypto.randomUUID(), text: question, sender: "user" }]);
    await sendMessageToAPI(question);
  };

  // A pergunta é a última mensagem do estudante antes da resposta.
  const copiarResposta = async (msg) => {
    const i = messages.findIndex((m) => m.id === msg.id);
    const pergunta = messages.slice(0, i).reverse().find((m) => m.sender === "user" && m.text)?.text;
    await copiarTexto(textoParaCopiar(msg, pergunta));
    setCopiadoId(msg.id);
    setTimeout(() => setCopiadoId((atual) => (atual === msg.id ? null : atual)), 2000);
  };

  const avaliar = async (msg, valor) => {
    const avaliacao = msg.avaliacao === valor ? null : valor; // clicar de novo desfaz
    setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, avaliacao } : m)));
    try {
      const r = await fetch("/api/chat/avaliacao", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: msg.id, avaliacao }) });
      if (!r.ok) throw new Error();
    } catch {
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, avaliacao: msg.avaliacao } : m)));
    }
  };

  // O texto ditado vai para o campo, sem enviar: o estudante confere antes.
  const alternarVoz = () => {
    if (ouvindo) { reconhecimentoRef.current?.stop(); return; }
    const Reconhecimento = reconhecimentoDeVoz();
    const r = new Reconhecimento();
    r.lang = "pt-BR";
    r.interimResults = true;
    const inicio = inputValue.trim() ? `${inputValue.trim()} ` : "";
    r.onresult = (e) => setInputValue(inicio + Array.from(e.results).map((x) => x[0].transcript).join(""));
    r.onerror = (e) => {
      if (e.error === "not-allowed") alert("Para falar sua pergunta, permita o uso do microfone para este site.");
    };
    r.onend = () => setOuvindo(false);
    reconhecimentoRef.current = r;
    r.start();
    setOuvindo(true);
  };

  const conversaVazia = !messages.some((m) => m.sender === "user");

  // Enquanto carrega, o esboço da tela (topo, mensagens, campo) no lugar do texto parado:
  // mostra que o app está trabalhando e a tela não "pula" quando o chat aparece.
  if (loading) return (
    <div className={styles.chat} style={{ display: 'flex', flexDirection: 'column' }} aria-busy="true">
      <p className={styles.somenteLeitor} role="status">Abrindo o chat...</p>
      <div className={`${styles.chatCabecalho} ${styles.esqueleto}`} aria-hidden="true">
        <span className={styles.esqueletoLinha} style={{ width: 'min(14rem, 100%)', height: '2rem' }} />
        <span style={{ gridArea: 'info', display: 'flex', flexDirection: 'column', gap: '0.6rem', paddingTop: '0.4rem' }}>
          <span className={styles.esqueletoLinha} style={{ width: 'min(22rem, 100%)' }} />
          <span className={styles.esqueletoLinha} style={{ width: '9rem' }} />
        </span>
      </div>
      <div className={`${styles.chatMensagens} ${styles.esqueleto}`} style={{ flex: 1, display: 'flex', flexDirection: 'column' }} aria-hidden="true">
        <span className={styles.esqueletoBalao} style={{ width: 'min(26rem, 80%)' }} />
        <span className={styles.esqueletoBalao} style={{ width: 'min(14rem, 60%)', alignSelf: 'flex-end' }} />
        <span className={styles.esqueletoBalao} style={{ width: 'min(30rem, 85%)', height: '5rem' }} />
      </div>
      <div className={`${styles.chatEntrada} ${styles.esqueleto}`} style={{ display: 'flex' }} aria-hidden="true">
        <span className={styles.esqueletoLinha} style={{ flex: 1, height: 'var(--altura-campo)', borderRadius: 'var(--radius-pill)' }} />
      </div>
    </div>
  );

  return (
    <div className={styles.chat} style={{ display: 'flex', flexDirection: 'column', backgroundColor: 'transparent' }}>
      {/* Topo em grade: título e ações numa linha; contador na de baixo */}
      <div className={styles.chatCabecalho} style={{ background: 'var(--surface)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-sm)', border: '1px solid var(--border)' }}>
        <div className={styles.chatTituloBloco}>
          <h1 className={styles.chatTitulo} style={{ margin: 0, color: 'var(--primary-dark)', fontWeight: '700', letterSpacing: '-0.5px' }}>{NOME_DO_APP}</h1>
          <p className={styles.chatSubtitulo} style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '4px' }}>Tire dúvidas sobre questões do ENADE e os conteúdos do curso, com as fontes de cada resposta.</p>
        </div>
        <div className={styles.chatInfo}>
          {restantes !== null && <ContadorPerguntas restantes={restantes} limite={limiteDiario} />}
        </div>
        <div className={styles.chatAcoes}>
          {/* No celular só os ícones aparecem (o texto some, .rotuloBotao); o aria-label dá o nome */}
          <Botao variante="neutro" tamanho="p" icone={History} onClick={alternarLista} title="Ver as conversas anteriores"
            aria-label="Conversas anteriores" aria-expanded={listaAberta} aria-controls="lista-conversas">
            <span className={styles.rotuloBotao}>Conversas</span>
          </Botao>
          <Botao variante="secundario" tamanho="p" icone={MessageSquarePlus} onClick={() => novaConversa()}
            title="Começar uma conversa nova. Esta fica guardada." aria-label="Nova conversa">
            <span className={styles.rotuloBotao}>Nova conversa</span>
          </Botao>
          {/* No celular, Apagar e Imprimir ficam no menu "Mais", longe de "Nova conversa" */}
          <Botao variante="neutro" tamanho="p" icone={Trash2} onClick={(e) => pedirApagar(e.currentTarget)}
            title="Apagar esta conversa" aria-expanded={confirmandoApagar} className={styles.soComputador}>
            <span className={styles.rotuloBotao}>Apagar conversa</span>
          </Botao>
          <Botao variante="neutro" tamanho="p" icone={Printer} onClick={() => window.print()}
            title="Imprimir ou salvar a conversa em PDF" className={styles.soComputador}>
            <span className={styles.rotuloBotao}>Imprimir</span>
          </Botao>
          <div className={`${styles.menuMais} ${styles.soCelular}`} ref={menuRef}>
            <Botao variante="neutro" tamanho="p" apenasIcone icone={Ellipsis} rotulo="Mais opções" onClick={() => setMenuAberto((v) => !v)}
              aria-expanded={menuAberto} aria-controls="menu-mais" />
            {menuAberto && (
              <div id="menu-mais" className={styles.menuMaisLista}>
                <button type="button" onClick={() => { setMenuAberto(false); window.print(); }}>
                  <Printer size={16} aria-hidden="true" /> Imprimir ou salvar em PDF
                </button>
                <button type="button" className={styles.menuMaisPerigo} onClick={() => { setMenuAberto(false); pedirApagar(menuRef.current?.querySelector("button")); }}>
                  <Trash2 size={16} aria-hidden="true" /> Apagar esta conversa
                </button>
              </div>
            )}
          </div>
          {/* Ferramenta da equipe: só no npm run dev. Na Vercel, NODE_ENV é "production". */}
          {process.env.NODE_ENV === 'development' && (
            <Botao variante="neutro" tamanho="p" icone={copied ? Check : Copy} onClick={copyHistory} className={styles.soComputador}>
              <span className={styles.rotuloBotao}>{copied ? 'Copiado!' : 'Copiar histórico (teste)'}</span>
            </Botao>
          )}
        </div>
      </div>

      {confirmandoApagar && (
        <ConfirmarNaTela aparencia="faixa" tamanho="m" icone={Trash2} className={styles.confirmarApagar}
          pergunta="Apagar esta conversa? As mensagens dela não poderão ser recuperadas."
          rotuloConfirmar="Apagar" textoOcupado="Apagando..." aoConfirmar={apagarConversa} aoCancelar={fecharConfirmacao} />
      )}

      {listaAberta && (
        <nav id="lista-conversas" aria-label="Conversas anteriores" className={styles.listaConversas}>
          {conversas === null ? (
            <p>Carregando...</p>
          ) : conversas.length === 0 ? (
            <p>Nenhuma conversa guardada ainda. Elas aparecem aqui depois da primeira pergunta.</p>
          ) : (
            <ul>
              {conversas.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => abrirConversa(c.id)} aria-current={c.id === conversaId ? "true" : undefined}>
                    <span className={styles.tituloConversa}>{c.titulo}</span>
                    <span className={styles.detalheConversa}>
                      {quando(c.ultimaMensagemEm)} · {c.perguntas} {c.perguntas === 1 ? "pergunta" : "perguntas"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </nav>
      )}

      <p className={styles.somenteLeitor} role="status" aria-live="polite">{aguardando ? `O ${NOME_DO_APP} está pensando na resposta.` : anuncio}</p>
      <div className={styles.chatMensagens} aria-busy={aguardando} style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', background: 'var(--surface)', borderRadius: 'var(--radius-lg)', border: '1px solid var(--border)' }}>
        {messages.map((msg) => (
          <div key={msg.id} className={styles.bolha} style={{ alignSelf: msg.sender === "user" ? 'flex-end' : 'flex-start', animation: 'fadeIn 0.3s ease' }}>
            <div className={styles.balao} style={{
              background: msg.sender === "user" ? 'var(--primary-dark-fill)' : 'var(--bg)',
              color: msg.sender === "user" ? 'var(--white)' : 'var(--text-primary)',
              boxShadow: msg.sender === "user" ? 'var(--shadow-strong)' : 'var(--shadow-sm)',
              border: msg.sender === "user" ? 'none' : '1px solid var(--border)',
              borderRadius: msg.sender === "user" ? 'var(--radius-xl) var(--radius-xl) var(--radius-xs) var(--radius-xl)' : 'var(--radius-xl) var(--radius-xl) var(--radius-xl) var(--radius-xs)',
              lineHeight: '1.6',
              fontSize: '1rem',
              fontWeight: msg.sender === "user" ? '400' : '500'
            }}>
              {msg.text === PENSANDO ? (
                <span className={styles.pensando}>
                  <span className={styles.pontos} aria-hidden="true"><span /><span /><span /></span>
                  Pensando na resposta
                </span>
              ) : msg.aviso ? (
                // Limite de uso ou falha: o anúncio ao leitor de tela já sai pela região aria-live
                <Aviso tipo="alerta" papel="note" className={styles.avisoLimite}>
                  <strong>{msg.aviso}</strong>
                  <p>{msg.text}</p>
                </Aviso>
              ) : (
                <ReactMarkdown
                  components={{ p: ({ node, ...props }) => <p style={{ margin: 0, paddingBottom: '0.5rem', color: 'inherit' }} {...props} /> }}
                >
                  {msg.text}
                </ReactMarkdown>
              )}

              {msg.sender === "bot" && msg.fontes?.length > 0 && citouFonte(msg.text) && (
                <div className={styles.fontes}>
                  <span className={styles.fontesTitulo}><BookOpen size={15} aria-hidden="true" /> Documentos consultados</span>
                  <ul>
                    {msg.fontes.map(rotuloFonte).filter(Boolean).map((rotulo, i) => <li key={i}>{rotulo}</li>)}
                  </ul>
                </div>
              )}

              {/* A busca nas fontes não aconteceu */}
              {msg.sender === "bot" && msg.semBase && (
                <Aviso tipo="alerta" papel="note" className={styles.avisoSemBase}>
                  Esta resposta não consultou as fontes: {MOTIVO_SEM_BASE[msg.semBase] ?? MOTIVO_SEM_BASE.erro}
                </Aviso>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', justifyContent: msg.sender === "user" ? 'flex-end' : 'flex-start', fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '8px', padding: '0 8px', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              {msg.sender === "user" ? 'Você' : NOME_DO_APP}
              {msg.sender === "bot" && (
                <span className={styles.acoesMensagem}>
                  {temFala && msg.text !== PENSANDO && (
                    <Botao variante="discreto" tamanho="p" apenasIcone icone={falandoId === msg.id ? Square : Volume2}
                      rotulo={falandoId === msg.id ? "Parar a leitura" : "Ouvir a resposta"} aria-pressed={falandoId === msg.id} onClick={() => ouvir(msg)} />
                  )}
                  {respostaGravada(msg) && <>
                  <Botao variante="discreto" tamanho="p" apenasIcone icone={ThumbsUp} rotulo="Resposta útil"
                    aria-pressed={msg.avaliacao === "boa"} onClick={() => avaliar(msg, "boa")} />
                  <Botao variante="discreto" tamanho="p" apenasIcone icone={ThumbsDown} rotulo="Resposta ruim ou errada"
                    aria-pressed={msg.avaliacao === "ruim"} onClick={() => avaliar(msg, "ruim")} />
                  </>}
                  {msg.text !== PENSANDO && (
                    <Botao variante="discreto" tamanho="p" apenasIcone icone={copiadoId === msg.id ? Check : Copy}
                      rotulo={copiadoId === msg.id ? "Resposta copiada" : "Copiar a resposta"} onClick={() => copiarResposta(msg)} />
                  )}
                </span>
              )}
            </div>
          </div>
        ))}
        {conversaVazia && (
          <div className={styles.sugestoes}>
            {modoPeloValor(modo).sugestoes.map((s) => (
              <button key={s} type="button" onClick={() => handleSendMessage(s)} disabled={aguardando}>{s}</button>
            ))}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Modo do assistente e, no treino, as respostas com um toque */}
      <div className={styles.barraDoModo}>
        <span id="rotulo-modo" className={styles.somenteLeitor}>Modo do assistente</span>
        <Opcoes rotuloId="rotulo-modo" opcoes={MODOS.map((m) => m.rotulo)} marcadas={[modoPeloValor(modo).rotulo]}
          alternar={(rotulo) => setModo(MODOS.find((m) => m.rotulo === rotulo)?.valor ?? "duvida")} />
        {modo === "treino" && (treinoPendente ? (
          <div className={styles.respostasDoTreino} role="group" aria-label="Responder a questão">
            {LETRAS.map((l) => (
              <button key={l} type="button" className={styles.letra} onClick={() => handleSendMessage(`Letra ${l}`)}
                disabled={aguardando} aria-label={`Responder letra ${l}`}>{l}</button>
            ))}
            <Botao variante="neutro" tamanho="p" pilula icone={SkipForward} onClick={() => handleSendMessage("Outra questão")} disabled={aguardando}
              title="Pular esta questão (a resposta dela aparece antes da próxima)">Outra questão</Botao>
          </div>
        ) : (
          <div className={styles.respostasDoTreino}>
            <Botao variante="secundario" tamanho="p" pilula icone={Shuffle} onClick={() => handleSendMessage("Qualquer assunto")} disabled={aguardando}>
              Sortear questão
            </Botao>
          </div>
        ))}
      </div>

      {/* Perto do limite do servidor, o contador aparece; antes o erro só vinha depois do envio */}
      {inputValue.length >= AVISO_LIMITE && (
        <p id="contador-caracteres" className={styles.contadorCaracteres} data-no-limite={inputValue.length >= LIMITE_PERGUNTA}>
          {inputValue.length >= LIMITE_PERGUNTA
            ? `Limite de ${LIMITE_PERGUNTA.toLocaleString("pt-BR")} caracteres atingido`
            : `${inputValue.length.toLocaleString("pt-BR")} de ${LIMITE_PERGUNTA.toLocaleString("pt-BR")} caracteres`}
        </p>
      )}
      <div ref={entradaRef} className={styles.chatEntrada} style={{ display: 'flex', gap: '12px', background: 'var(--surface)', boxShadow: 'var(--shadow-sm)', border: '1px solid var(--border)' }}>
        <textarea
          ref={campoRef}
          rows={1}
          value={inputValue}
          onChange={(e) => setInputValue(e.target.value)}
          // Enter envia; Shift+Enter quebra a linha. Durante a composição de acentos (teclados
          // que montam a letra em duas teclas), o Enter confirma a letra e não envia.
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
            e.preventDefault();
            handleSendMessage();
          }}
          enterKeyHint="send"
          placeholder={ouvindo ? "Pode falar..." : modo === "treino" && treinoPendente ? "Responda com a letra ou peça uma dica..." : modoPeloValor(modo).exemplo}
          aria-label={`Sua mensagem para o assistente (modo ${modoPeloValor(modo).rotulo})`}
          aria-describedby={inputValue.length >= AVISO_LIMITE ? "contador-caracteres" : undefined}
          maxLength={LIMITE_PERGUNTA}
          className={styles.campoTexto}
        />
        {temVoz && (
          <Botao variante="discreto" pilula apenasIcone icone={Mic} rotulo={ouvindo ? "Parar de ouvir" : "Falar a pergunta"}
            aria-pressed={ouvindo} onClick={alternarVoz} className={`${styles.botaoVoz} ${ouvindo ? styles.ouvindo : ""}`} />
        )}
        {/* O nome vem do aria-label: na linha estreita, só o ícone aparece (ver .textoEnviar) */}
        <Botao pilula className={styles.botaoEnviar} onClick={() => handleSendMessage()} carregando={aguardando}
          aria-label={aguardando ? "Aguarde a resposta" : "Enviar"}>
          {aguardando
            ? <><LoaderCircle size={20} aria-hidden="true" className={styles.iconeEnviar} /><span className={styles.textoEnviar}>Aguarde...</span></>
            : <><SendHorizontal size={20} aria-hidden="true" className={styles.iconeEnviar} /><span className={styles.textoEnviar}>Enviar</span></>}
        </Botao>
      </div>
    </div>
  );
}