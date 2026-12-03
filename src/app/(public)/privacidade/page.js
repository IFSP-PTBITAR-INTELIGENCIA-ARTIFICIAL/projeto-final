import Link from "next/link"
import { NOME_DO_APP } from "@/lib/marca"
import styles from "../conta.module.css"

export const metadata = { title: `Aviso de privacidade | ${NOME_DO_APP}` }

// Ao mudar o que o app coleta ou com quem compartilha, atualize este texto e a data abaixo.
const ATUALIZADO_EM = "2 de dezembro de 2026"
// Email de contato da equipe para pedidos sobre os dados. Enquanto estiver vazio, a seção
// "Contato" não aparece: defina antes de abrir o app para outras pessoas.
const CONTATO = ""

const secoes = [
  {
    titulo: "Quem somos",
    texto: [`O ${NOME_DO_APP} é o projeto final da disciplina de Inteligência Artificial do Instituto Federal de São Paulo (IFSP), Câmpus Pirituba: um assistente de estudos para o ENADE de Análise e Desenvolvimento de Sistemas, com respostas baseadas em provas anteriores e no Projeto Pedagógico do Curso.`],
  },
  {
    titulo: "Quais dados guardamos",
    lista: [
      "Conta: nome, email e senha. A senha é guardada criptografada; nem a equipe consegue lê-la.",
      "Conversas: as perguntas que você faz, as respostas do assistente e as avaliações 👍/👎 que você der.",
      "Data em que você aceitou este aviso.",
    ],
  },
  {
    titulo: "Para que usamos",
    lista: [
      "Para responder às suas perguntas e manter o histórico das suas conversas.",
      "Para avaliar e melhorar o assistente: a equipe analisa as respostas avaliadas como ruins e as perguntas que as fontes não cobrem, sem identificar quem perguntou.",
      "Não vendemos seus dados e não usamos para propaganda.",
    ],
  },
  {
    titulo: "Com quem os dados são compartilhados",
    texto: ["Para funcionar, o assistente usa serviços de outras empresas, algumas fora do Brasil. Cada uma recebe só o necessário:"],
    lista: [
      "Groq (inteligência artificial que escreve as respostas): recebe a sua pergunta e as mensagens anteriores da conversa. Não recebe seu nome nem seu email.",
      "Pinecone: recebe o texto da pergunta, para encontrar os trechos das provas e do PPC relacionados.",
      "MongoDB Atlas (banco de dados) e Vercel (hospedagem do site): guardam e entregam os dados do aplicativo.",
    ],
  },
  {
    titulo: "Cookies",
    texto: ["Usamos um único cookie, para manter você conectado por até 7 dias. Ele não é usado para rastrear você em outros sites."],
  },
  {
    titulo: "Seus direitos",
    lista: [
      "Apagar conversas: use o botão \"Apagar conversa\" no chat. As perguntas das últimas 24 horas ficam registradas por um dia, sem o texto, só para controlar o limite diário de perguntas.",
      "Excluir a conta: em Minha Conta, use \"Excluir minha conta\". Tudo o que está guardado nela é apagado na hora: conta, conversas e avaliações.",
    ],
  },
]

export default function Privacidade() {
  return (
    <div className={styles.fundo}>
      <article className={styles.cartao} style={{ maxWidth: "760px", lineHeight: 1.6 }}>
        <h1 className={styles.titulo}>Aviso de privacidade</h1>
        <p className={styles.subtitulo} style={{ marginBottom: "2rem" }}>Atualizado em {ATUALIZADO_EM}.</p>

        {secoes.map(({ titulo, texto, lista }) => (
          <section key={titulo} style={{ marginBottom: "1.75rem" }}>
            <h2 style={{ fontSize: "1.2rem", color: "var(--primary-dark)", marginBottom: "0.5rem" }}>{titulo}</h2>
            {texto?.map((t) => <p key={t} style={{ color: "var(--text-primary)" }}>{t}</p>)}
            {lista && (
              <ul style={{ paddingLeft: "1.25rem", color: "var(--text-primary)", marginTop: texto ? "0.5rem" : 0 }}>
                {lista.map((item) => <li key={item} style={{ marginBottom: "0.4rem" }}>{item}</li>)}
              </ul>
            )}
          </section>
        ))}

        {CONTATO && (
          <section style={{ marginBottom: "1.75rem" }}>
            <h2 style={{ fontSize: "1.2rem", color: "var(--primary-dark)", marginBottom: "0.5rem" }}>Contato</h2>
            <p style={{ color: "var(--text-primary)" }}>
              Dúvidas sobre os seus dados ou pedido de uma cópia deles: <a href={`mailto:${CONTATO}`} style={{ color: "var(--primary-dark)", fontWeight: 600 }}>{CONTATO}</a>
            </p>
          </section>
        )}

        <p className={styles.rodape}>
          <Link href="/cadastro">Voltar para o cadastro</Link>
        </p>
      </article>
    </div>
  )
}
