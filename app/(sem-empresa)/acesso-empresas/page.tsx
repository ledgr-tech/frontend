import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { contaDaSessao, sair } from "../../(auth)/acoes";
import { AtualizarLista } from "./limpar-recente";

export const metadata: Metadata = { title: "Escolha uma empresa · Ledgr" };

export default async function AcessoEmpresas() {
  if (!(await auth())?.user?.email) return redirecionarNoApp("/login");
  const conta = await contaDaSessao();
  if (conta.indisponivel) throw new Error("Não foi possível consultar suas empresas.");
  if (!conta.acessoRestrito) redirect("/empresas");
  return (
    <main className="app-shell acesso-escolha">
      <section className="card acesso-pilha">
        <h1>{conta.empresas.length ? "Escolha uma empresa" : "Nenhuma empresa liberada"}</h1>
        <p>
          {conta.empresas.length
            ? "A empresa anterior não está mais disponível. Escolha uma das suas empresas para continuar."
            : "Peça a um gestor do escritório para liberar seu acesso."}
        </p>
        {conta.empresas.map((c) => (
          <a key={c.id} className="btn btn-secondary" href={`/e/${c.id}/empresas`}>
            {c.nome}
          </a>
        ))}
        <div className="acesso-linha">
          <AtualizarLista />
          <form action={sair}>
            <button className="btn btn-ghost">Sair</button>
          </form>
        </div>
      </section>
    </main>
  );
}
