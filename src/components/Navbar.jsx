"use client"

import Link from "next/link";
import { usePathname } from "next/navigation";
import { GraduationCap } from "lucide-react";
import Botao from "@/components/ui/Botao";
import BotaoTema from "@/components/BotaoTema";
import { NOME_DO_APP } from "@/lib/marca";
import styles from "./Navbar.module.css";

// Seções da página inicial (src/app/(public)/page.js)
const SECOES = [
  { href: "/#o-que-faz", texto: "O que faz" },
  { href: "/#como-funciona", texto: "Como funciona" },
  { href: "/#duvidas", texto: "Dúvidas" },
  { href: "/#sobre", texto: "Sobre o projeto" },
];

export default function Navbar() {
  const naInicial = usePathname() === "/"

  return (
    <nav className={styles.topo}>

      {/* LOGO: o nome some da vista quando falta espaço (ver .marcaTexto), mas segue como nome do link */}
      <Link href="/" className={styles.marca}>
        <span className={styles.logo}>
          <GraduationCap size={28} aria-hidden="true" color="var(--white)" />
        </span>
        <span className={styles.marcaTexto}>{NOME_DO_APP}</span>
      </Link>

      {naInicial && (
        <div className={styles.secoes}>
          {SECOES.map((s) => <a key={s.href} href={s.href}>{s.texto}</a>)}
        </div>
      )}

      <div className={styles.acoes}>
        <BotaoTema variante="discreto" apenasIcone />
        <Link href="/login" className={styles.entrar}>Entrar</Link>
        <Botao href="/cadastro" pilula>Criar conta</Botao>
      </div>
    </nav>
  )
}
