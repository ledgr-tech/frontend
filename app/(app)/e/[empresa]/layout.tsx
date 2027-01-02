import "@/app/estilos/telas.css";
import "@/app/estilos/app.css";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { redirecionarNoApp } from "@/lib/rotas-servidor";
import { auth } from "@/auth";
import { ProvedorDaEmpresa } from "@/lib/empresa-ativa";
import { ehUuid } from "@/lib/rotas";
import { SEM_SERVIDOR } from "@/lib/sem-servidor";
import { contaDaSessao } from "../../../(auth)/acoes";
import { carregarAvisos } from "./conciliacoes/acoes";
import { Shell } from "./shell";

// quem dá nome à aba é o TituloDaAba, do Shell; com o do layout raiz a página teria dois <title>
export const metadata: Metadata = { title: null };

/**
 * Porta de entrada do app: sem sessão, ninguém passa daqui.
 *
 * A checagem é no servidor agora. Antes era um `useEffect` lendo o
 * `localStorage`, o que obrigava a renderizar nada até saber se havia sessão —
 * a tela piscava em branco a cada navegação, e o HTML da página protegida já
 * tinha sido enviado.
 *
 * A empresa vem da URL (`/e/<empresa>/...`, spec 2026-10-21-empresa-ativa-na-url): um segmento que não
 * é UUID, ou um UUID que não é de empresa da conta, é 404. Sem a lista de empresas (o `GET /me` de um
 * backend anterior ao #133, ou fora do ar) o UUID é aceito: o cabeçalho segue vindo da URL, e um backend
 * que não conhece o cabeçalho o ignora.
 */
export default async function AppLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ empresa: string }>;
}) {
  const sessao = await auth();
  if (!sessao?.user?.email) return redirecionarNoApp("/login");

  const { empresa } = await params;
  if (!ehUuid(empresa)) notFound();

  // começa já, em paralelo com o GET /me, e a barra recebe a promessa: a abertura não pede outra Server Action,
  // e o que a Visão geral também lê é lido uma vez só (o `cache` de `lib/backend.ts`). Nunca rejeita: num 404 ou
  // num redirect abaixo ninguém a espera
  const avisos = carregarAvisos().catch(() => ({ ok: false as const, status: 0, erro: SEM_SERVIDOR }));
  const conta = await contaDaSessao();
  if (conta.acessoRestrito && !conta.empresas.some(c => c.id === empresa)) {
    return redirecionarNoApp("/acesso-empresas");
  }
  if (conta.empresas.length > 0 && !conta.empresas.some((candidata) => candidata.id === empresa)) notFound();

  const ativa = conta.empresas.find((candidata) => candidata.id === empresa) ?? {
    id: empresa,
    razaoSocial: conta.empresa,
    nome: conta.empresa,
    cnpj: "",
  };
  return (
    <ProvedorDaEmpresa acessoPorEmpresa={conta.acessoPorEmpresa} restrito={conta.acessoRestrito} ativa={ativa} empresas={conta.empresas.length > 0 ? conta.empresas : [ativa]}>
      <Shell
        avisos={avisos}
        email={sessao.user.email}
        nome={conta.nome}
        empresa={ativa.nome}
        nomeDaConta={conta.empresa}
        temSenha={conta.temSenha}
        papel={conta.papel}
        preferencias={conta.preferencias}
        assinatura={conta.assinatura}
        cobrancaHabilitada={conta.cobrancaHabilitada}
        limites={conta.limites}
        guardaArquivoOriginal={conta.guardaArquivoOriginal}
        integracaoSistemaHabilitada={conta.integracaoSistemaHabilitada === true}
        integracaoSistemaConfigurada={conta.integracaoSistemaHabilitada === true && ativa.integracaoSistemaConfigurada === true}
        contaInativa={conta.contaInativa === true}
        // o campo vem de contaDaSessao (app/(auth)/acoes.ts); sem ele, como num backend antes do #323, a conexão está liberada
        mcpLiberado={conta.mcpLiberado !== false}
        indisponivel={conta.indisponivel === true}
        demonstracao={conta.demonstracao === true || conta.indisponivel === true}
      >
        {children}
      </Shell>
    </ProvedorDaEmpresa>
  );
}
