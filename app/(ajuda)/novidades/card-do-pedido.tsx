import Image from "next/image";
import { EDICOES, ORIGENS, contarPedidos } from "@/lib/novidades";

const SUGESTAO = `mailto:ledgrtech@gmail.com?subject=${encodeURIComponent("Sugestão para o Ledgr")}`;

/** O card do pedido, no fim: preto com grão nos dois temas. A conta sai das edições, nunca escrita à mão. */
export function CardDoPedido() {
  const { pedidos, total } = contarPedidos(EDICOES);
  const rotulo = ORIGENS.pedido.rotulo;
  return (
    <section className="nov-pedido nov-grao" aria-labelledby="nov-pedido-titulo">
      <div className="nov-pedido-texto">
        <span className="nov-pedido-etiqueta">{rotulo}</span>
        <h2 id="nov-pedido-titulo">
          O que falta no seu dia a dia? <em>Conte para a gente.</em>
        </h2>
        <p>
          {pedidos} das {total} novidades destas edições começaram como pedido de cliente. Quando o seu pedido entrar
          no Ledgr, ele aparece aqui com a etiqueta <strong>{rotulo}</strong>.
        </p>
        <div className="nov-pedido-acoes">
          <a href={SUGESTAO} className="nov-cta">
            Enviar uma sugestão <span aria-hidden="true">→</span>
          </a>
          <span>Abre o seu programa de e-mail.</span>
        </div>
      </div>
      <Image
        src="/mascotes/mascote-lupa.png"
        alt=""
        aria-hidden="true"
        width={977}
        height={1122}
        sizes="(max-width: 720px) 84px, 200px"
        className="nov-pedido-mascote"
      />
    </section>
  );
}
