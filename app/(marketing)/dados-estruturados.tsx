import { DESCRICAO, enderecoCanonico } from "../metadados";
import { PERFIS } from "./redes-sociais";

const SITE = enderecoCanonico("/");
const ORGANIZACAO = `${SITE}/#organizacao`;

// Só o que o site já diz. Sem preço (vem do catálogo da Stripe), nota, avaliação nem CNPJ.
const DADOS = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORGANIZACAO,
      name: "Ledgr",
      url: SITE,
      logo: `${SITE}/icon.png`,
      address: { "@type": "PostalAddress", addressLocality: "Passo Fundo", addressRegion: "RS", addressCountry: "BR" },
      sameAs: PERFIS,
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE}/#produto`,
      name: "Ledgr",
      url: SITE,
      description: DESCRICAO,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "pt-BR",
      publisher: { "@id": ORGANIZACAO },
    },
  ],
};

/**
 * Quem faz e o que é o Ledgr, em JSON-LD, para os buscadores (só na landing). É um bloco de dados: o navegador não o
 * executa, então a CSP não o barra e ele não leva nonce.
 */
export function DadosEstruturados() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(DADOS).replaceAll("<", "\\u003c") }}
    />
  );
}
