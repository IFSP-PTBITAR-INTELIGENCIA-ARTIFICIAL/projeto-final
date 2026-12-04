import Link from "next/link"
import { EMAIL_DE_CONTATO, NOME_DO_APP } from "@/lib/marca"
import styles from "./privacidade.module.css"

export const metadata = { title: `Aviso de privacidade | ${NOME_DO_APP}` }

// Ao mudar o que o app coleta ou com quem compartilha, atualize este texto e a data abaixo.
const ATUALIZADO_EM = "2 de dezembro de 2026"

const secoes = [
  {
    titulo: "Quem somos",
    texto: [`O ${NOME_DO_APP} é o projeto final da disciplina de Inteligência Artificial do Instituto Federal de São Paulo (IFSP), Câmpus Pirituba: um assistente de estudos para o ENADE de Análise e Desenvolvimento de Sistemas, com respostas baseadas em provas anteriores e no Projeto Pedagógico do Curso.`],
  },
  {
    titulo: "Quais dados guardamos",
    texto: ["O assistente não tem cadastro nem login: não pedimos nome, email nem senha. Guardamos só:"],
    lista: [
      "Conversas: as perguntas que você faz, as respostas do assistente e as avaliações 👍/👎 que você der. Elas ficam ligadas a um código aleatório guardado no seu navegador (veja Cookies), e não a você.",
      "Um resumo do endereço de internet (IP) de onde veio cada pergunta, por um dia, para o limite de perguntas por rede. O IP em si não é guardado, e o resumo não permite voltar a ele.",
    ],
  },
  {
    titulo: "Não escreva dados pessoais nas perguntas",
    texto: ["As perguntas ficam guardadas e são enviadas aos serviços de IA abaixo. Não escreva nelas o seu nome, documentos, endereço ou qualquer informação pessoal: o assistente não precisa disso para ajudar no estudo."],
  },
  {
    titulo: "Para que usamos",
    lista: [
      "Para responder às suas perguntas e manter o histórico das suas conversas neste navegador.",
      "Para limitar o uso, porque os serviços de IA têm uma cota gratuita dividida entre todos os estudantes.",
      "Para avaliar e melhorar o assistente: a equipe analisa as respostas avaliadas como ruins e as perguntas que as fontes não cobrem. Os resultados entram no relatório do projeto só em números e exemplos, sem identificar ninguém.",
      "Não vendemos os dados e não usamos para propaganda.",
    ],
  },
  {
    titulo: "Com quem os dados são compartilhados",
    texto: ["Para funcionar, o assistente usa serviços de outras empresas, algumas fora do Brasil. Cada uma recebe só o necessário:"],
    lista: [
      "Groq (inteligência artificial que escreve as respostas): recebe a sua pergunta e as mensagens anteriores da conversa.",
      "Pinecone: recebe o texto da pergunta, para encontrar os trechos das provas e do PPC relacionados.",
      "MongoDB Atlas (banco de dados) e Vercel (hospedagem do site): guardam e entregam os dados do aplicativo.",
    ],
  },
  {
    titulo: "Cookies",
    texto: [
      "Usamos um único cookie, criado na sua primeira pergunta: um código aleatório que liga este navegador às suas conversas e ao seu limite de perguntas. Ele dura um ano e não é usado para rastrear você em outros sites.",
      "Se você apagar os cookies ou usar outro navegador, o assistente não reconhece mais as conversas anteriores. A escolha do tema claro ou escuro fica guardada no próprio navegador, sem ir para o servidor.",
    ],
  },
  {
    titulo: "Seus direitos",
    lista: [
      "Apagar conversas: use o botão \"Apagar conversa\" no chat. As perguntas das últimas 24 horas ficam registradas por um dia, sem o texto, só para controlar o limite diário de perguntas.",
      "Como o assistente não sabe quem é você, a equipe não tem como encontrar as suas conversas: o jeito de apagá-las é pelo próprio chat, no navegador onde foram feitas. Conversas que você não abre mais ficam sem ligação com você.",
    ],
  },
]

export default function Privacidade() {
  return (
    <div className={styles.fundo}>
      <article className={styles.cartao}>
        <h1 className={styles.titulo}>Aviso de privacidade</h1>
        <p className={styles.subtitulo}>Atualizado em {ATUALIZADO_EM}.</p>

        {secoes.map(({ titulo, texto, lista }) => (
          <section key={titulo} className={styles.secao}>
            <h2>{titulo}</h2>
            {texto?.map((t) => <p key={t}>{t}</p>)}
            {lista && (
              <ul>
                {lista.map((item) => <li key={item}>{item}</li>)}
              </ul>
            )}
          </section>
        ))}

        <section className={styles.secao}>
          <h2>Contato</h2>
          <p>
            Dúvidas, sugestões ou pedidos sobre os dados: <a href={`mailto:${EMAIL_DE_CONTATO}`}>{EMAIL_DE_CONTATO}</a>
          </p>
        </section>

        <p className={styles.rodape}>
          <Link href="/chatbot">Abrir o assistente</Link>
        </p>
      </article>
    </div>
  )
}
