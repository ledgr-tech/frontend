import type { MetadataRoute } from "next";
import { ENDERECO_DO_SITE, ehProducao } from "@/lib/site";

// as telas do app, da Central de ajuda e as rotas de API pedem login: não há o que indexar nelas
const FORA_DA_BUSCA = [
  "/api/",
  "/acesso-empresas",
  "/ajuda",
  "/assinatura",
  "/assistente",
  "/conciliacoes",
  "/configuracoes",
  "/dashboard",
  "/e/",
  "/empresas",
  "/extratos",
  "/fechamentos",
  "/historico",
  "/novidades",
  "/plano",
  "/visao-geral",
  "/aceitar-convite",
  "/relatorio",
  "/redefinir-senha",
  "/confirmar-email",
  "/cadastro/google",
  "/autorizar-conexao",
  "/admin",
];

export default function robots(): MetadataRoute.Robots {
  if (!ehProducao()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: FORA_DA_BUSCA },
    sitemap: `${ENDERECO_DO_SITE}/sitemap.xml`,
  };
}
