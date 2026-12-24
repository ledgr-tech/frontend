import { DIVERGENCIAS } from "@/lib/adaptadores";

// No feminino, como "categorias"; o número em si vem do motor (DIVERGENCIAS): o site não pode
// prometer um número e o produto entregar outro.
const POR_EXTENSO = ["Nenhuma", "Uma", "Duas", "Três", "Quatro", "Cinco", "Seis", "Sete", "Oito", "Nove", "Dez"];

/** Quantas categorias o motor tem, por extenso e com maiúscula ("Cinco"), para abrir uma frase. */
export const QUANTAS_CATEGORIAS = POR_EXTENSO[DIVERGENCIAS.length] ?? String(DIVERGENCIAS.length);
