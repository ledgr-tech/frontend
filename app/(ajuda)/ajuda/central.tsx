import { SUPORTE, escreverPara } from "@/lib/contatos";
import { PAGINAS, paginaDeAjuda, type PaginaDeAjuda } from "./paginas";
import { TelaDaCentral, type PaginaNoMenu } from "./tela-da-central";

const noMenu = ({ id, titulo }: PaginaDeAjuda): PaginaNoMenu => ({ id, titulo });
// as páginas em destaque (a conexão com IA) ficam num grupo acima das telas e fora de anterior e próxima
const DESTAQUES = PAGINAS.filter((pagina) => pagina.destaque).map(noMenu);
const TELAS = PAGINAS.filter((pagina) => !pagina.destaque).map(noMenu);

/**
 * A Central de ajuda (#171). Roda no servidor e manda ao navegador só a página aberta e o nome das outras; o texto de
 * todas só desce quando alguém usa a busca (`busca.tsx`).
 *
 * `endereco` é o do conector (lib/endereco-do-conector), lido no servidor; só a página da conexão o usa.
 */
export function CentralDeAjuda({ id, endereco = null }: { id: string; endereco?: string | null }) {
  return (
    <TelaDaCentral
      pagina={paginaDeAjuda(id) ?? PAGINAS[0]}
      destaques={DESTAQUES}
      telas={TELAS}
      endereco={endereco}
      contato={
        <a href={escreverPara(SUPORTE)} className="ajd-link">
          {SUPORTE}
        </a>
      }
    />
  );
}
