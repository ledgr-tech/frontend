/** O mascote desenhado em código. `motor.js` é gerado pelo ledgr-visual: não se edita aqui. */
export type Reacao =
  | "sereno" | "banco" | "sistema" | "divergencias" | "clicar" | "conferir" | "duvida" | "resposta" | "cutucao" | "pensar" | "disfarcar" | "cansar" | "cocegas" | "acenar" | ReacaoDoLogin | PassatempoDoLogin | ReacaoDoApp | Acao;

/** Animações inteiras do estúdio, com objetos e começo, meio e fim. */
export type Acao =
  | "espirrar" | "poeira" | "danca" | "ajeitar" | "equilibrio" | "escorregar" | "cochichar" | "espreguicar" | "contar"
  | "juntar" | "relogio" | "cafe" | "pilha" | "linha" | "controle" | "bravo";

/** Só com `borda`: o que ele faz atrás do cartão do login. */
export type ReacaoDoLogin = "apoiar" | "tapar" | "espiar" | "esperar" | "consolar" | "entrou";

/**
 * Só com `borda`: o que ele faz sozinho, com o formulário parado. `esperar`, `consolar` e `entrou` também variam: a cada
 * vez, o motor usa a próxima versão da reação.
 */
export type PassatempoDoLogin = "esconde" | "queixo" | "embalo" | "debruca";

/**
 * Só com `borda`: o que ele faz no app, atrás do cartão do assistente. `apoiarQueixo` e `cochilar` são descansos: ele chega
 * à pose e fica nela.
 */
export type ReacaoDoApp = "escapar" | "despertar" | "joinha" | "comemorar" | "apoiarQueixo" | "cochilar";

export interface Mascote {
  /** Avança o relógio (em segundos) e desenha. */
  desenhar(segundos: number): void;
  /** Entra andando, de logo depois da borda da tela (`distancia`, em pixels). Devolve os segundos até parar. */
  entrar(distancia?: number): number;
  /** Cai no lugar: sentado, com `sentado`, ou de pé. */
  cair(): void;
  /**
   * Aparece por trás do cartão: espia, sobe e acena. Com `surpresa`, olha para os dois lados antes de subir. Com `gesto`,
   * faz esse gesto no lugar do aceno. Só com `borda`.
   */
  espreitar(surpresa?: boolean, gesto?: Reacao): void;
  /** Uma piscada, sem mudar a pose. */
  piscar(): void;
  /** Vai embora pelo lado de onde veio. Devolve os segundos até passar da borda, a `distancia` pixels. */
  sair(distancia?: number, rosto?: "alegre" | "irritado"): number;
  /** De -1 a 1 a partir do rosto. Sem argumentos, volta a olhar por conta própria. */
  olhar(x?: number, y?: number): void;
  /** Uma animação inteira devolve os segundos até terminar. */
  reagir(nome: Reacao): number | void;
  /** Encosta a vareta em cada ponto da tela, `[x, y]` em pixels, e chama `aoTocar` em cada um. Devolve os segundos até terminar. */
  apontar(pontos: [number, number][]): number;
  /** Começa já o próximo passatempo. Devolve false se ele não estiver calmo. */
  distrair(): boolean;
  /** Se há uma animação inteira em andamento. */
  readonly ocupado: boolean;
  /** Se há uma reação, uma animação inteira, a chegada ou a saída em andamento. */
  readonly mexendo: boolean;
  destruir(): void;
}

export interface Puxada {
  /** Devolve quantos pixels a página sobe (negativo é para cima) e se a cena acabou. */
  desenhar(segundos: number): { pagina: number; acabou: boolean };
  destruir(): void;
}

export interface OpcoesDoMascote {
  /** De que lado ele vem, e para onde volta. */
  lado?: "direita" | "esquerda";
  /** Sentado na borda de um bloco, balançando os pés. */
  sentado?: boolean;
  /** Atrás de um cartão: o elemento por cima dele em que os dedos são desenhados. */
  borda?: HTMLElement;
  /** O que ele faz sozinho, em rodízio, quando ninguém mexe com ele. Com a lista vazia, nem pisca por conta própria. */
  passatempos?: Reacao[];
  /** De quanto em quanto tempo ele muda de pose, em doze avos de segundo: 0,2 (o padrão) ou 0,5, para 24 desenhos por segundo. */
  passo?: number;
  /** No instante do toque: da vareta em cada ponto (`vez`, a partir de 0) ou do dedo no controle remoto. */
  aoTocar?: (vez: number) => void;
}

export function montar(host: HTMLElement, opcoes?: OpcoesDoMascote): Mascote;
/** `atras` fica atrás da seção puxada; `frente`, por cima, só com os dedos dobrados na borda. */
export function montarPuxada(atras: HTMLElement, frente: HTMLElement): Puxada;
export const reacoes: Reacao[];
