import Link from "next/link";
import { BookOpen, CircleCheck, GraduationCap, ShieldCheck, MousePointerClick, MessageCircle, ClipboardList } from "lucide-react";
import { EMAIL_DE_CONTATO, NOME_DO_APP } from "@/lib/marca";
import Botao from "@/components/ui/Botao";
import { LIMITE_POR_DIA } from "@/lib/limites";
import styles from "./inicio.module.css";

// Página inicial: explica o assistente a quem chega pela primeira vez. Não há login: o botão
// leva direto ao chat.
// O projeto está em desenvolvimento: o texto descreve o que a proposta prevê (Etapa 1), sem
// prometer como pronto o que ainda não existe.

export const metadata = {
  title: `${NOME_DO_APP} — estude para o ENADE com provas anteriores`,
  description: "Assistente de estudos para estudantes de Análise e Desenvolvimento de Sistemas: tira dúvidas sobre questões de provas anteriores do ENADE, confere com o gabarito oficial e indica as disciplinas do curso relacionadas.",
};

const RECURSOS = [
  { icone: MessageCircle, titulo: "Tirar dúvidas", texto: "Pergunte sobre um conteúdo ou uma questão. A resposta cita a fonte: a prova, o ano e o número da questão, ou a disciplina do PPC." },
  { icone: BookOpen, titulo: "Explicar uma questão", texto: "Escolha ou cole uma questão de prova anterior e receba a explicação, a alternativa correta segundo o gabarito oficial e as disciplinas relacionadas." },
  { icone: CircleCheck, titulo: "Modo treino", texto: "O assistente apresenta uma questão real de prova anterior, você responde e ele corrige com o gabarito oficial." },
  { icone: ShieldCheck, titulo: "Recusa responsável", texto: "Quando a pergunta está fora do escopo ou não há base nas fontes, o assistente avisa em vez de inventar." },
];

const PASSOS = [
  { icone: MousePointerClick, titulo: "Abra o assistente", texto: "Sem cadastro e sem login: é só começar a perguntar, a qualquer hora." },
  { icone: ClipboardList, titulo: "Escolha o que quer fazer", texto: "Tirar uma dúvida, entender uma questão ou treinar com questões reais." },
  { icone: GraduationCap, titulo: "Estude com as fontes", texto: "Confira a fonte e o gabarito oficial de cada resposta e veja quais disciplinas revisar." },
];

const PERGUNTAS = [
  { p: "De onde vêm as respostas?", r: "De documentos indexados: provas e gabaritos de edições anteriores do ENADE (documentos públicos do INEP) e o Projeto Pedagógico do Curso (PPC). A alternativa correta vem sempre do gabarito oficial, e não da opinião da IA." },
  { p: "Até que ano vão as informações?", r: "A base foi montada em 2026. Tem as provas e os gabaritos de 2008, 2011 e 2014, o PPC do curso, as diretrizes da prova de ADS (Portaria INEP nº 169/2026) e as orientações do ENADE 2026 (o guia do IFSP e a página do gov.br). A prova de 2026, aplicada em 29/11/2026, ainda não está na base, nem as datas e regras das edições seguintes: confira sempre o site do INEP." },
  { p: "O assistente garante a minha nota?", r: "Não. Ele é um apoio ao estudo e pode errar. Confira sempre a fonte e o gabarito mostrados em cada resposta." },
  { p: "O assistente cria questões novas?", r: "Não. Ele usa só questões reais de provas anteriores, porque não haveria gabarito confiável para questões inventadas." },
  { p: "Preciso criar uma conta?", r: "Não. O assistente é aberto a todos. As suas conversas ficam guardadas neste navegador, para você voltar a elas depois." },
  { p: "Há limite de uso?", r: `Sim. Cada pessoa pode fazer até ${LIMITE_POR_DIA} perguntas por dia, porque os serviços de IA usados têm uma cota gratuita dividida entre todos os estudantes. O limite renova à meia-noite.` },
];

export default function Inicio() {

  return (
    <div className={styles.pagina}>
      {/* Abertura */}
      <section className={styles.abertura}>
        <div className={styles.aberturaTexto}>
          <span className={styles.selo}>Em desenvolvimento · Projeto da disciplina de Inteligência Artificial do IFSP Pirituba</span>
          <h1>Estude para o ENADE com as provas anteriores</h1>
          <p className={styles.chamada}>
            O {NOME_DO_APP} ajuda estudantes de <strong>Análise e Desenvolvimento de Sistemas</strong> a estudar para o ENADE:
            explica questões de provas anteriores, confere a resposta com o <strong>gabarito oficial</strong> e indica em quais
            disciplinas do curso aquele conteúdo é trabalhado.
          </p>
          <div className={styles.botoes}>
            <Botao href="/chatbot" tamanho="g" pilula>Abrir o assistente</Botao>
            <Botao href="#como-funciona" variante="secundario" tamanho="g" pilula>Como funciona</Botao>
          </div>
        </div>
      </section>

      {/* O que faz */}
      <section id="o-que-faz" className={styles.secao}>
        <h2>O que o assistente faz</h2>
        <p className={styles.subtitulo}>Respostas baseadas em fontes, com a origem de cada informação.</p>
        <ul className={styles.recursos}>
          {RECURSOS.map(({ icone: Icone, titulo, texto }) => (
            <li key={titulo} className={styles.cartao}>
              <span className={styles.icone}><Icone size={24} aria-hidden="true" /></span>
              <h3>{titulo}</h3>
              <p>{texto}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className={styles.secao}>
        <h2>Como funciona</h2>
        <ol className={styles.passos}>
          {PASSOS.map(({ icone: Icone, titulo, texto }, i) => (
            <li key={titulo} className={styles.passo}>
              <span className={styles.numero} aria-hidden="true">{i + 1}</span>
              <Icone size={28} aria-hidden="true" className={styles.iconePasso} />
              <h3>{titulo}</h3>
              <p>{texto}</p>
            </li>
          ))}
        </ol>
        <div className={styles.botoesCentro}>
          <Botao href="/chatbot" tamanho="g" pilula>Começar agora</Botao>
        </div>
      </section>

      {/* Perguntas frequentes */}
      <section id="duvidas" className={styles.secao}>
        <h2>Dúvidas frequentes</h2>
        <div className={styles.duvidas}>
          {PERGUNTAS.map(({ p, r }) => (
            <details key={p} className={styles.duvida}>
              <summary>{p}</summary>
              <p>{r}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Sobre */}
      <section id="sobre" className={`${styles.secao} ${styles.sobre}`}>
        <div>
          <h2>Sobre o projeto</h2>
          <p>
            Projeto final da disciplina de Inteligência Artificial (PTBITAR) do Instituto Federal de São Paulo (IFSP),
            Câmpus Pirituba. Usa a técnica de RAG (geração com recuperação de documentos) e mede, com métricas, o quanto o
            assistente acerta, se indica a disciplina certa do curso e se sabe recusar o que está fora das fontes.
          </p>
          <p>
            A base foi montada em 2026: tem as <strong>provas de 2008, 2011 e 2014</strong> e as orientações do ENADE 2026. A prova
            de 2026 ainda não está na base. Cada nova prova e as orientações de cada ano entram pelos mesmos scripts, sem
            mudar o código do assistente.
          </p>
          <p>
            É um <strong>apoio ao estudo</strong>: não substitui as aulas, os professores nem a leitura das fontes.
          </p>
        </div>
      </section>

      <footer className={styles.rodape}>
        <span>{NOME_DO_APP} · IFSP Câmpus Pirituba</span>
        <nav aria-label="Rodapé">
          <Link href="/privacidade">Privacidade</Link>
          <a href={`mailto:${EMAIL_DE_CONTATO}`}>Contato</a>
        </nav>
      </footer>
    </div>
  );
}
