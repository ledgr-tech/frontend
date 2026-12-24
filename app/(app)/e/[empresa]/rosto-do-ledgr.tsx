import { useMovimentoDoMascote } from "./movimento-do-mascote";

/**
 * O que ele está fazendo: `procurando` e `lendo` enquanto a resposta não vem, `duvida` quando não sabe, `preocupado`
 * quando falhou e `espiando` no cartão do menu, com o chat aberto.
 */
export type RostoDoMascote = "sereno" | "procurando" | "lendo" | "duvida" | "preocupado" | "espiando";

/**
 * O mascote do arco em miniatura, onde o animado não cabe: no menu recolhido, no celular, em janela baixa e nas respostas.
 * Os rostos são quadros de uma imagem só (mascote-rostos.webp), e o globals.css troca o quadro e faz os gestos curtos.
 * A classe não começa por `rosto-`: o motor monta nomes assim, e o build mandaria este estilo também para o login.
 */
export function RostoDoLedgr({ rosto = "sereno" }: { rosto?: RostoDoMascote }) {
  const animar = useMovimentoDoMascote();
  return <span className="mini-mascote" data-rosto={rosto} data-parado={animar === false || undefined} aria-hidden="true" />;
}
