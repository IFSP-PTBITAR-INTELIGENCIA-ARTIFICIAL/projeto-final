import { redirect } from "next/navigation"
import { usuarioLogado } from "@/lib/sessao"
import FormularioLogin from "./FormularioLogin"
import { NOME_DO_APP } from "@/lib/marca"

export const metadata = { title: `Entrar | ${NOME_DO_APP}` }

// Quem já entrou vai direto para o chat, sem ver o formulário.
// ?conta=excluida: veio da exclusão de conta (Minha Conta).
export default async function Login({ searchParams }) {
  if (await usuarioLogado()) redirect("/chatbot")
  const { conta } = await searchParams
  return <FormularioLogin contaExcluida={conta === "excluida"} />
}
