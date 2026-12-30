import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { DIVERGENCIAS } from "@/lib/adaptadores";
import { carregarPrecos } from "@/app/(app)/e/[empresa]/assinatura/acoes";
import { cobrancaNoSite } from "@/lib/assinatura";
import { depoimentosDaLanding } from "@/lib/depoimentos";
import { AbrirAosPoucos } from "./abrir-aos-poucos";
import { CabecalhoSite } from "./cabecalho-site";
import { seloDoStatus } from "@/app/(app)/e/[empresa]/dashboard/resumo";
import { QUANTAS_CATEGORIAS } from "./categorias";
import { Cena } from "./cena";
import { ConexaoIa } from "./conexao-ia";
import { DadosEstruturados } from "./dados-estruturados";
import { MascoteVivo } from "./mascote-vivo/mascote-vivo";
import { MascoteQueClica } from "./mascote-vivo/mascote-que-clica";
import { MascoteSentado } from "./mascote-vivo/mascote-sentado";
import type { Reacao } from "./mascote-vivo/motor";
import { PuxadaDaPagina } from "./mascote-vivo/puxada-da-pagina";
import { JanelaDaConciliacao, type LinhaExtrato } from "./comparacao";
import { DIFERENCA_DOS_SALDOS, SALDO_DO_BANCO, SALDO_DO_SISTEMA } from "./saldos-de-agosto";
import { ConferenciaAMao, type Dor } from "./conferencia-a-mao";
import { Depoimentos } from "./depoimentos";
import { DicaDoMouse } from "./dica-do-mouse";
import { Hero } from "./hero";
import { CONTATO, escreverPara } from "@/lib/contatos";
import { InkHover, MotionRoot, Reveal } from "../reveal";
import { fonteDestaque } from "./fonte-destaque";
import { PorDentro } from "./por-dentro";
import { PorQueOLedgr } from "./por-que";
import { ParaQuem } from "./para-quem";
import { PausaForaDaTela } from "./pausa-fora-da-tela";
import { Precos, type ResumoDoMes } from "./precos";
import { RedesSociais } from "./redes-sociais";
import { Vitrine } from "./vitrine";

// O agosto da demonstração, no relatório do último card de Preços
// quantos lançamentos o extrato do banco tem no agosto do exemplo: a escala do Cap. II e de Preços
const LANCAMENTOS_DE_AGOSTO = 4218;
const AGOSTO: ResumoDoMes = {
  periodo: "Agosto · 2026",
  conciliado: "96,3%",
  paraRevisar: `157 de ${LANCAMENTOS_DE_AGOSTO.toLocaleString("pt-BR")} para revisar`,
};

// A faixa logo abaixo do hero: o título diz o assunto e a lista é a prova, só com o que é quantidade,
// e por extenso (algarismo solto em tamanho grande ficava com cara de letra). Abre com o argumento
// central do pitch (não trocar de sistema); o zero de credenciais bancárias continua na FAQ e no
// rodapé. Rótulos curtos e do mesmo tamanho, para a lista ler como uma coisa só.
const NUMEROS = [
  { valor: "Zero", rotulo: "sistemas para trocar" },
  { valor: "Minutos", rotulo: "para o relatório ficar pronto" },
  { valor: QUANTAS_CATEGORIAS, rotulo: "categorias de divergência, todas com nome" },
];

// ponytail: as `explicacao` desta demonstração são no estilo da IA, que estará
// ligada no lançamento (hoje está desligada em produção, e o produto mostra o
// motivo fixo do motor). Aparecem com o selo de IA, como no produto: decidido em
// 01/10 no DESIGN.md ("Dívidas pontuais anotadas pelo caminho"). Se o lançamento
// for sem IA, troque pelos motivos fixos.
// Lançamentos que aparecem, com os mesmos valores, nos dois extratos.
// Agosto/2026: mês já fechado (hoje é setembro/2026), coerente com o relatório de Preços.
const TRANSACOES_CASADAS: LinhaExtrato[] = [
  {
    data: "03/08",
    desc: "Recebimento cliente Alfa Comércio",
    valorBanco: "R$ 3.250,00",
    valorSistema: "R$ 3.250,00",
    status: "match_exato",
    explicacao: null,
  },
  {
    data: "04/08",
    desc: "Pagamento fornecedor #1082",
    valorBanco: "R$ 12.640,00",
    valorSistema: "R$ 12.604,00",
    status: "divergente_valor",
    explicacao:
      "O banco descontou R$ 36,00 de juros por atraso no boleto; o sistema ainda mostra o valor original da emissão.",
  },
  {
    data: "05/08",
    desc: "Crédito cartão D+30",
    valorBanco: "R$ 7.912,45",
    valorSistema: "R$ 7.912,40",
    status: "divergente_valor",
    explicacao: "Diferença de R$ 0,05: taxa de arredondamento aplicada pela operadora do cartão.",
  },
];

// Mesma descrição e mesmo valor dos dois lados, só que em dias diferentes —
// por isso os dois aparecem como "Mesmo valor em outra data", não como ausência.
const ALUGUEL_EXPLICACAO =
  "O banco debitou em 11/08; o sistema lançou a mesma despesa em 12/08. Mesmo valor, datas diferentes. O Ledgr não junta as duas automaticamente.";

const ALUGUEL_BANCO: LinhaExtrato = {
  data: "11/08",
  desc: "Aluguel sede agosto",
  valorBanco: "R$ 9.800,00",
  valorSistema: "R$ 9.800,00",
  status: "divergente_data",
  explicacao: ALUGUEL_EXPLICACAO,
};

const ALUGUEL_SISTEMA: LinhaExtrato = {
  data: "12/08",
  desc: "Aluguel sede agosto",
  valorBanco: "R$ 9.800,00",
  valorSistema: "R$ 9.800,00",
  status: "divergente_data",
  explicacao: ALUGUEL_EXPLICACAO,
};

// Tarifa só do lado do banco: o motor a separa das outras sobras como
// "Tarifa bancária", a sobra que ele já sabe explicar.
const TARIFA_BANCO: LinhaExtrato = {
  data: "06/08",
  desc: "Tarifa de manutenção da conta",
  valorBanco: "R$ 45,00",
  valorSistema: null,
  status: "tarifa_bancaria",
  explicacao: "O banco cobrou essa tarifa em 06/08; ainda não há lançamento correspondente no sistema.",
};

const EXTRATO_BANCO: LinhaExtrato[] = [...TRANSACOES_CASADAS, TARIFA_BANCO, ALUGUEL_BANCO];
const EXTRATO_SISTEMA: LinhaExtrato[] = [...TRANSACOES_CASADAS, ALUGUEL_SISTEMA];

// Mais um trecho do mesmo agosto, só na janela de "Na prática": linhas que bateram entre as cinco
// de cima, para a tela parecer a do app, com as divergências no meio do que bateu
const BATIDA = { status: "match_exato", explicacao: null } as const;
const OUTRAS_BATIDAS: LinhaExtrato[] = [
  { data: "01/08", desc: "Recebimento cliente Delta Engenharia", valorBanco: "R$ 5.480,00", valorSistema: "R$ 5.480,00", ...BATIDA },
  { data: "07/08", desc: "Energia elétrica", valorBanco: "R$ 1.284,90", valorSistema: "R$ 1.284,90", ...BATIDA },
  { data: "08/08", desc: "Recebimento cliente Beta Serviços", valorBanco: "R$ 9.150,00", valorSistema: "R$ 9.150,00", ...BATIDA },
  { data: "10/08", desc: "Honorários contábeis", valorBanco: "R$ 2.400,00", valorSistema: "R$ 2.400,00", ...BATIDA },
  { data: "12/08", desc: "Simples Nacional", valorBanco: "R$ 3.862,17", valorSistema: "R$ 3.862,17", ...BATIDA },
];

// As três dores do Cap. II, uma por número nas telas, com os números dos próprios lançamentos: a
// escala do mês (a mesma de Preços), os cinco centavos do cartão e a tarifa que só o banco tem
const CARTAO = TRANSACOES_CASADAS[2];
const emReais = (valor: string) => Number(valor.replace(/[^\d,]/g, "").replace(",", "."));
// no formato dos outros valores da página ("R$ 0,05", com espaço comum: o Intl poria um não separável)
const DIFERENCA_DO_CARTAO = `R$ ${(emReais(CARTAO.valorBanco!) - emReais(CARTAO.valorSistema!)).toLocaleString("pt-BR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;
const DORES: Dor[] = [
  {
    rotulo: "Tempo",
    numero: LANCAMENTOS_DE_AGOSTO.toLocaleString("pt-BR"),
    contar: LANCAMENTOS_DE_AGOSTO,
    unidade: "linhas",
    titulo: "Horas que não voltam",
    texto: "Cada linha do banco é procurada no sistema, uma por uma, e no mês seguinte começa tudo de novo.",
  },
  {
    rotulo: "Erro humano",
    numero: DIFERENCA_DO_CARTAO,
    titulo: "O olho cansa",
    texto: `Depois da centésima linha, ${CARTAO.valorBanco} e ${CARTAO.valorSistema} parecem o mesmo número.`,
    linha: CARTAO.desc,
  },
  {
    rotulo: "O que escapa",
    numero: TARIFA_BANCO.valorBanco!,
    titulo: "Só aparece no saldo",
    texto: "A tarifa que o banco cobrou e ninguém lançou só aparece quando o saldo não fecha, e aí a procura recomeça.",
    linha: TARIFA_BANCO.desc,
  },
];

// o que o mascote faz sozinho: no Cap. II, cansado da conferência à mão; no Cap. III, à vontade
const CANSADO_DE_CONFERIR: Reacao[] = ["linha", "pilha", "relogio", "cansar"];
const A_VONTADE: Reacao[] = ["pensar", "espreguicar", "disfarcar", "contar", "cansar"];

// O formato de cada arquivo vai numa etiqueta; no passo III, as categorias vão nos selos do app, com o
// rótulo e o tom do relatório (seloDoStatus), em vez de uma frase com as cinco por extenso.
const PASSOS: { num: string; titulo: string; texto: string; formatos?: string[]; selos?: boolean }[] = [
  {
    num: "I",
    titulo: "Suba o extrato do banco",
    texto: "OFX ou CSV, direto do internet banking. Quando os dois lados discordam, vale o que está nesse extrato.",
    formatos: ["OFX", "CSV"],
  },
  {
    num: "II",
    titulo: "Suba o extrato do sistema",
    texto:
      "Exporte os lançamentos do seu sistema de gestão no mesmo período, em CSV. Só tem o PDF do relatório? A IA que você já usa, como o ChatGPT ou o Claude, o transforma no arquivo do Ledgr, e você confere as linhas antes de confirmar.",
    formatos: ["CSV", "PDF via IA"],
  },
  {
    num: "III",
    titulo: "Receba as divergências",
    texto: `Relatório nas ${DIVERGENCIAS.length} categorias:`,
    selos: true,
  },
];

const PERGUNTAS = [
  {
    pergunta: "Preciso instalar algo no meu banco?",
    resposta:
      "Não. O Ledgr lê o arquivo que o internet banking já exporta, em OFX ou CSV, e não pede nenhuma credencial bancária.",
  },
  {
    // só o que a política de privacidade (seção Segurança e "Por quanto tempo") já afirma
    pergunta: "É seguro subir os meus extratos?",
    resposta: (
      <>
        O Ledgr não pede nenhuma credencial bancária, e o arquivo que você sobe não fica guardado: ficam os
        lançamentos lidos dele, que só a sua empresa vê. Os registros do servidor não guardam o valor nem a
        descrição completa dos lançamentos. Os detalhes estão na{" "}
        <Link href="/privacidade#seguranca">política de privacidade</Link>.
      </>
    ),
  },
  {
    pergunta: "E se o CSV do meu sistema vier em outro formato?",
    resposta:
      "Funciona também: na importação você aponta qual coluna é data, descrição e valor, e o Ledgr ajusta o arquivo. No mesmo navegador, ele lembra essa escolha: no próximo arquivo com o mesmo cabeçalho, as colunas já vêm preenchidas e você só confere.",
  },
  {
    pergunta: "Quem decide o que é divergência?",
    resposta:
      "Você. O Ledgr mostra cada caso com a categoria e o motivo provável, mas aceitar o valor do banco ou corrigir no sistema é decisão sua.",
  },
  {
    pergunta: "O contador consegue acessar?",
    resposta:
      "Sim, com convites para a equipe. Em qualquer plano, você pode convidar o contador até o limite de usuários. Como analista, ele vê as conciliações e justifica as diferenças. Como gestor, também fecha o mês. O relatório do mês fechado sai em PDF. Se a opção de compartilhar por link estiver disponível, quem tiver o link vê o relatório sem conta nem senha. Você escolhe se ele vence em 7, 30 ou 90 dias e pode revogar o acesso antes.",
  },
  {
    pergunta: "Consigo achar um lançamento de meses atrás?",
    resposta:
      "Sim. A busca do topo (Ctrl K, ou ⌘K no Mac) procura por valor, data ou palavras da descrição em todas as conciliações da empresa, e abre a linha na comparação.",
  },
  {
    pergunta: "Consigo conciliar mais de um banco ao mesmo tempo?",
    resposta:
      "Sim, uma conta por vez: cada conciliação cruza o extrato de uma conta com o do sistema no mesmo período, então exporte do sistema só os lançamentos daquela conta. Em Fechamentos, as conciliações do mesmo mês aparecem juntas.",
  },
  {
    pergunta: "Existe fidelidade ou taxa de implantação?",
    resposta:
      "Não. Você paga um plano mensal pelo tamanho do seu mês, sem contrato de fidelidade, taxa de implantação ou cobrança por usuário adicional.",
  },
  {
    pergunta: "Posso cancelar quando quiser?",
    resposta: respostaDoCancelamento,
  },
];

// lida na hora do render: o teste liga NEXT_PUBLIC_LEDGR_COBRANCA depois de importar a página
function respostaDoCancelamento() {
  // com a cobrança ligada, o cancelamento é o do app (portal da Stripe, período já pago até o fim)
  // e o encerramento da conta continua o dos Termos (pedido por e-mail)
  return cobrancaNoSite()
    ? "Sim, sem multa. O administrador cancela em Assinatura, no portal da Stripe, e o período já pago vale até o fim. O encerramento da conta e a exclusão dos dados podem ser pedidos por e-mail, como dizem os Termos."
    : `Sim, sem multa nem aviso prévio: é só pedir em ${CONTATO}. E por enquanto ninguém paga nada, porque a cobrança ainda não está no ar.`;
}

const RODAPE_COLUNAS = [
  {
    titulo: "Produto",
    itens: [
      { rotulo: "Por que o Ledgr", href: "#por-que" },
      { rotulo: "Como funciona", href: "#como" },
      { rotulo: "Regra de ouro", href: "#regra" },
      { rotulo: "Avaliações", href: "#depoimentos" },
      { rotulo: "Perguntas", href: "#perguntas" },
    ],
  },
  {
    titulo: "Empresa",
    itens: [
      { rotulo: "Assinatura", href: "#preco" },
      { rotulo: "Contato", href: escreverPara(CONTATO) },
      { rotulo: CONTATO, href: escreverPara(CONTATO) },
      { rotulo: "Segurança", href: "/privacidade#seguranca" },
    ],
  },
  {
    titulo: "Legal",
    itens: [
      { rotulo: "Termos de uso", href: "/termos" },
      { rotulo: "Privacidade", href: "/privacidade" },
      { rotulo: "LGPD", href: "/privacidade#direitos" },
    ],
  },
];

export const metadata: Metadata = {
  title: "Ledgr · Conciliação bancária para escritórios de contabilidade",
};

export default async function LandingPage() {
  const depoimentos = depoimentosDaLanding();
  // o preço mensal de cada plano, do catálogo da Stripe (10 minutos em cache); null sem cobrança ou com o backend fora
  // Em cache eles chegam na hora e vão no HTML. Com o cache vazio e o backend lento (até 3 s), a página não espera:
  // a régua dos planos recebe a promessa e se completa sozinha quando eles chegarem (precos.tsx)
  const chegando = carregarPrecos(true);
  const aTempo = await Promise.race([chegando, new Promise<"demorou">((ok) => setTimeout(ok, 100, "demorou"))]);
  const precos = aTempo === "demorou" ? chegando : aTempo;
  return (
    <main className={`landing ${fonteDestaque.variable}`}>
      <DadosEstruturados />
      <MotionRoot>
        <AbrirAosPoucos />
        <PausaForaDaTela />
      <CabecalhoSite />

      {/* hero */}
      <section style={{ position: "relative", overflow: "hidden" }}>
        {/* Silhueta do adesivo em escala original, já no HTML. A marca d'água a 5%
            dispensa a textura e a transferência da imagem grande atrás do título. */}
        <svg className="hero-marca" viewBox="0 0 1237 998" aria-hidden="true" focusable="false">
          <path
            fill="currentColor"
            d="M190 83 Q405 73 610 75 C750 75 761 281 613 281 Q427 280 244 295 C39 308 35 92 190 83Z
               M209 391 Q515 405 1047 390 C1196 390 1195 614 1052 611 Q719 599 297 622 C22 643 61 382 209 391Z
               M194 715 Q538 718 889 713 C1036 712 1043 920 889 918 Q575 913 220 919 C51 921 53 714 194 715Z"
          />
        </svg>
        <div
          aria-hidden="true"
          style={{
            position: "absolute",
            inset: 0,
            pointerEvents: "none",
            backgroundImage:
              "linear-gradient(to right, var(--color-divider) 1px, transparent 1px)",
            backgroundSize: "25% 100%",
            opacity: 0.55,
          }}
        />
        <Hero
          vitrine={<Vitrine banco={EXTRATO_BANCO} sistema={EXTRATO_SISTEMA} destaque="Pagamento fornecedor #1082" />}
        />
      </section>

      {/* em números: o título diz o assunto e os três números vêm como prova, em lista (modelo I, decidido em 04/11) */}
      <section
        className="onda onda-papel grao"
        style={{ position: "relative", overflow: "hidden", backgroundColor: "var(--faixa-escura)" }}
      >
        <div style={{ position: "relative", maxWidth: 1600, margin: "0 auto", padding: "clamp(52px, 7vw, 72px) clamp(20px, 4.2vw, 56px)" }}>
          <div className="numeros-dois">
            <Reveal>
              <h2 className="titulo-misto numeros-titulo">
                <span style={{ display: "block" }}>O sistema que você já usa,</span> <em>o mês que você já fecha.</em>
              </h2>
            </Reveal>
            <div className="numeros-grade">
              {NUMEROS.map((numero, i) => (
                <Reveal key={numero.rotulo} delay={0.1 + i * 0.08} className="numeros-item">
                  <span className="numero-destaque">{numero.valor}</span>
                  <span className="numeros-rotulo">{numero.rotulo}</span>
                </Reveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* o problema é só a dor: as duas telas de agosto como chegam à mão, as três dores numeradas
          nelas, e uma frase-ponte para o Cap. III, onde o Ledgr aparece conferindo as mesmas telas */}
      {/* overflow-x: clip, e não overflow: o mascote entra de fora da tela, e o da borda passa da seção para baixo */}
      <section id="problema" className="onda onda-escura" style={{ overflowX: "clip" }}>
        <div style={{ maxWidth: 1600, margin: "0 auto", padding: "clamp(64px, 9vw, 96px) clamp(20px, 4.2vw, 56px)" }}>
          <Reveal>
            {/* título e texto empilhados: um recado só, lido de cima para baixo */}
            <InkHover clip={false} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "18px 48px", marginBottom: 30 }}>
              <div style={{ flex: "1 1 360px", minWidth: 0, display: "flex", flexDirection: "column", gap: 18 }}>
              <div>
                <p className="eyebrow" style={{ margin: "0 0 12px", color: "var(--color-accent-700)" }}>Cap. II · O jeito de hoje</p>
                <h2 className="titulo-misto" style={{ margin: 0, fontSize: "clamp(30px, 2.8vw, 46px)" }}>
                  Fechar o mês ainda é procurar <em>linha por linha.</em>
                </h2>
              </div>
              <p
                style={{
                  margin: 0,
                  maxWidth: "62ch",
                  fontSize: 15.5,
                  lineHeight: 1.75,
                }}
              >
                O extrato do banco de um lado, o do sistema do outro, e os olhos indo e voltando entre os dois até o saldo fechar.
              </p>
              </div>
              <MascoteVivo
                figura={{ src: "/mascotes/mascote-lupa.png", alt: "Mascote Ledgr procurando com a lupa" }}
                className="problema-mascote"
                antesDaPuxada
                chegada="cafe"
                passatempos={CANSADO_DE_CONFERIR}
              />
            </InkHover>
          </Reveal>
          <Reveal delay={0.1}>
            <ConferenciaAMao banco={EXTRATO_BANCO} sistema={EXTRATO_SISTEMA} total={LANCAMENTOS_DE_AGOSTO} dores={DORES} />
          </Reveal>
        </div>
        {/* atrás da borda de baixo: ele puxa a folha de "Como funciona" */}
        <PuxadaDaPagina alvo="#como" />
      </section>

      {/* como funciona. overflow: clip, e não hidden: hidden faria da seção o contêiner do sticky, e a faixa da
          seleção da janela não grudaria no pé da tela */}
      <section id="como" className="onda onda-papel" style={{ position: "relative", overflow: "clip", background: "var(--color-surface)" }}>
        {/* marca d'água no canto de baixo à esquerda, oposto ao mascote visível (como na FAQ),
            saindo pelas bordas: atrás do título ela competia com ele */}
        <Image
          src="/mascotes/mascote-explicando.png"
          alt=""
          aria-hidden="true"
          width={1000}
          height={1000}
          sizes="(max-width: 760px) 280px, 480px"
          className="como-marca"
          style={{ position: "absolute", bottom: -170, left: -70, width: 480, height: "auto", opacity: 0.04, pointerEvents: "none" }}
        />
        <div style={{ position: "relative", maxWidth: 1600, margin: "0 auto", padding: "clamp(64px, 9vw, 96px) clamp(20px, 4.2vw, 56px)" }}>
          <Reveal>
            <InkHover
              // o mascote entra andando da borda da tela: aqui dentro ele seria cortado no meio da página
              clip={false}
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "24px 48px",
                marginBottom: 42,
              }}
            >
              <div style={{ flex: "1 1 360px", minWidth: 0 }}>
                <p className="eyebrow" style={{ margin: "0 0 12px", color: "var(--color-accent-700)" }}>Cap. III · Como funciona</p>
                <h2 className="titulo-misto" style={{ margin: 0, fontSize: "clamp(30px, 2.8vw, 46px)" }}>
                  Três passos. A conferência linha por linha fica <em>com o Ledgr.</em>
                </h2>
              </div>
              <MascoteVivo
                figura={{ src: "/mascotes/mascote-explicando.png", alt: "Mascote Ledgr explicando" }}
                className="como-mascote"
                passatempos={A_VONTADE}
                passos="#como .passos-grade > *"
              />
            </InkHover>
          </Reveal>
          <div className="grade-colunas passos-grade" style={{ borderTop: "1px solid var(--color-divider)" }}>
            {PASSOS.map((passo, i) => (
              <Reveal
                key={passo.num}
                delay={i * 0.06}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                  <span
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 40,
                      fontWeight: 400,
                      lineHeight: 1,
                      color: "var(--color-accent)",
                    }}
                  >
                    {passo.num}
                  </span>
                  <span style={{ flex: 1, height: 1, background: "var(--color-divider)" }} />
                </div>
                <div style={{ fontFamily: "var(--font-heading)", fontSize: 22, fontWeight: 600, lineHeight: 1.2 }}>
                  {passo.titulo}
                </div>
                <div style={{ fontSize: 15, lineHeight: 1.72 }}>
                  {passo.texto}
                </div>
                {passo.formatos && (
                  <ul className="passo-formato" aria-label="Formatos aceitos">
                    {passo.formatos.map((formato) => (
                      <li key={formato}>{formato}</li>
                    ))}
                  </ul>
                )}
                {passo.selos && (
                  <Cena as="ul" className="passo-selos" margem="0px 0px -6% 0px">
                    {DIVERGENCIAS.map((status) => {
                      const selo = seloDoStatus(status);
                      return (
                        <li key={status}>
                          <span className={`selo selo-${selo.tom}`}>{selo.rotulo}</span>
                        </li>
                      );
                    })}
                  </Cena>
                )}
              </Reveal>
            ))}
          </div>
          {/* na prática: o resultado do terceiro passo, as mesmas duas telas do Cap. II, agora
              conferidas pelo Ledgr (os selos e os motivos são dele) */}
          <Reveal className="pratica">
            <p className="rotulo-parte rotulo-parte-ledgr">Na prática</p>
            <h3 className="pratica-titulo titulo-misto">
              As mesmas duas telas, <em>conferidas pelo Ledgr.</em>
            </h3>
            <p className="pratica-texto">
              Os dois extratos de agosto lado a lado, como na conferência à mão. A diferença é que cada
              linha já vem marcada, e as que não batem vêm com o motivo.
            </p>
          </Reveal>
          <div className="pratica-janela">
          <Reveal delay={0.1}>
            <JanelaDaConciliacao
              banco={[...EXTRATO_BANCO, ...OUTRAS_BATIDAS]}
              sistema={[...EXTRATO_SISTEMA, ...OUTRAS_BATIDAS]}
              saldo={SALDO_DO_BANCO}
              saldoSistema={SALDO_DO_SISTEMA}
              diferencaSaldo={DIFERENCA_DOS_SALDOS}
              destaque="Pagamento fornecedor #1082"
            />
          </Reveal>
          <MascoteQueClica
            janela="#como .janela-conciliacao"
            linha="tr[data-situacao]"
          />
          </div>
          <Reveal delay={0.15}>
            {/* dica de hover: as linhas da janela levam o lançamento ao painel */}
            <DicaDoMouse style={{ justifyContent: "center", margin: "22px 0 0" }}>
              <span className="so-mouse">Passe o mouse sobre as linhas</span>
              <span className="so-toque">Toque nas linhas</span> para ver os detalhes
            </DicaDoMouse>
          </Reveal>
        </div>
      </section>

      {/* por dentro do ledgr: o que chega depois do terceiro passo, contado pela vida de uma
          linha, a #1082 de "O problema", até o mês fechado, e a tela inteira do app embaixo.
          overflow: clip, e não hidden: hidden faria da seção o contêiner de rolagem do título
          parado (sticky), e ele deixaria de grudar */}
      <section
        id="por-dentro"
        className="onda onda-superficie grao-claro"
        style={{ position: "relative", overflow: "clip", backgroundColor: "var(--faixa-clara)" }}
      >
        <div style={{ position: "relative", maxWidth: 1600, margin: "0 auto", padding: "clamp(64px, 9vw, 96px) clamp(20px, 4.2vw, 56px)" }}>
          <div className="por-dentro">
            <PorDentro>
              <h2 className="titulo-misto por-dentro-intro">
                Cada lançamento, do extrato <em>ao mês fechado.</em>
              </h2>
            </PorDentro>
          </div>
        </div>
      </section>

      {/* por que o Ledgr: as saídas de hoje e o Ledgr, pergunta por pergunta, depois que o produto
          já foi explicado. O link "Por que o Ledgr" do rodapé desce até aqui */}
      <PorQueOLedgr />

      {/* a conexão com o ChatGPT e o Claude, o diferencial, numa faixa escura antes da regra de ouro */}
      <ConexaoIa />

      {/* regra de ouro */}
      <section id="regra" className="onda onda-escura">
        {/* o respiro de cima cabe o mascote sentado na borda do cartão */}
        <div style={{ maxWidth: 1600, margin: "0 auto", padding: "clamp(124px, 13vw, 176px) clamp(20px, 4.2vw, 56px) clamp(64px, 9vw, 96px)" }}>
          <Reveal>
            <Cena className="regra-cena">
            <MascoteSentado mostra="#regra h2 em" />
            <InkHover
              className="regra-card"
              style={{
                border: "1px solid var(--color-accent)",
                borderRadius: "var(--radius-md)",
                padding: "42px 46px",
                display: "grid",
                gridTemplateColumns: "auto 1fr auto",
                alignItems: "start",
                textAlign: "center",
                columnGap: 24,
              }}
            >
              <div
                className="font-display regra-icon"
                style={{
                  fontSize: 82,
                  fontWeight: 400,
                  lineHeight: 1,
                  color: "var(--color-accent)",
                }}
              >
                §
              </div>
              <div>
                <h2 className="titulo-misto" style={{ margin: "0 0 12px", fontSize: "clamp(26px, 2.4vw, 42px)" }}>
                    O extrato do banco é sempre{" "}
                  <em className="kin-sublinha">
                    a fonte da verdade.
                    <span className="kin-traco" aria-hidden="true" />
                  </em>
                </h2>
                <p
                  style={{
                    margin: 0,
                    fontSize: 15.5,
                    lineHeight: 1.75,
                  }}
                >
                  O Ledgr aponta toda divergência do mesmo lado: é o sistema que difere do banco.
                  Assim ninguém discute qual número vale, e fica claro o que corrigir no seu
                  sistema de gestão.
                </p>
              </div>
              <div className="font-display regra-icon regra-icon-mirror" aria-hidden style={{ fontSize: 82, lineHeight: 1, visibility: "hidden" }}>
                §
              </div>
            </InkHover>
            </Cena>
          </Reveal>
        </div>
      </section>

      {/* depoimentos, onde o export do Claude Design os punha: no site publicado só aparece quando há
          depoimento real; os de exemplo, só no preview e no local (lib/depoimentos.ts) */}
      <Depoimentos depoimentos={depoimentos} />

      {/* para quem é (#233): os perfis que o Ledgr atende, logo antes do preço e do "Começar agora".
          Superfície, no lugar que a FAQ ocupava entre a Regra de ouro (papel) e o preço. A onda de
          cima é a cor da seção anterior: a faixa escura dos depoimentos, ou a Regra de ouro */}
      <section
        id="para-quem"
        className={depoimentos.length > 0 ? "onda onda-escura" : "onda onda-papel"}
        style={{ background: "var(--color-surface)" }}
      >
        <div style={{ maxWidth: 1600, margin: "0 auto", padding: "clamp(64px, 9vw, 96px) clamp(20px, 4.2vw, 56px)" }}>
          <ParaQuem />
        </div>
      </section>

      {/* preço: o que vem em todo plano, numa trilha vertical como a de "Por dentro", até a régua dos
          planos, e o convite embaixo. overflow: clip, e não hidden: hidden faria da seção o contêiner
          de rolagem do título parado (sticky), e ele deixaria de grudar */}
      <section
        id="preco"
        className="onda onda-superficie grao"
        style={{ position: "relative", overflow: "clip", backgroundColor: "var(--faixa-escura)" }}
      >
        {/* marca d'água atrás dos botões, saindo pela borda de baixo: no meio da seção ela ficaria
            atrás dos cards */}
        <Image
          src="/mascotes/mascote-comemorando.png"
          alt=""
          aria-hidden="true"
          width={1000}
          height={1000}
          sizes="(max-width: 760px) 300px, 480px"
          className="preco-mascote"
        />
        <div className="preco-conteudo">
          <Precos banco={EXTRATO_BANCO} destaque="Pagamento fornecedor #1082" resumo={AGOSTO} precos={precos}>
            <span className="eyebrow preco-capitulo">Cap. V · Começar</span>
            <h2 className="titulo-misto preco-titulo">
              Preço fechado, <em>pelo tamanho do mês.</em>
            </h2>
            <div className="preco-filete" aria-hidden="true" />
            <p className="preco-texto">
              Um plano mensal pelo tamanho do seu mês. Não tem fidelidade, taxa de implantação nem
              cobrança por usuário.
            </p>
            {!cobrancaNoSite() && (
              <p className="preco-texto">A cobrança ainda não está no ar.</p>
            )}
          </Precos>
          <div className="preco-acoes">
            <Link
              href="/cadastro"
              className="btn btn-primary"
              style={{
                fontSize: 15.5,
                padding: "13px 24px",
                borderColor: "var(--color-accent-400)",
                color: "var(--color-accent-300)",
              }}
            >
              Começar agora
            </Link>
            <a href="#telas" className="btn btn-ghost" style={{ fontSize: 15, color: "var(--color-neutral-300)" }}>
              Ver o sistema por dentro
            </a>
          </div>
        </div>
      </section>

      {/* perguntas, depois do preço: o mascote que lia o panfleto no antigo convite. Papel, para
          alternar com a faixa escura do preço e com a superfície do rodapé */}
      <section
        id="perguntas"
        className="onda onda-escura"
        style={{ position: "relative", overflow: "hidden", background: "var(--color-bg)" }}
      >
        <Image
          src="/mascotes/mascote-sentado.png"
          alt=""
          aria-hidden="true"
          width={1000}
          height={1000}
          sizes="(max-width: 760px) 280px, 480px"
          className="perguntas-marca"
          style={{ position: "absolute", bottom: 20, right: 24, width: 480, height: "auto", opacity: 0.04, pointerEvents: "none" }}
        />
        <div style={{ position: "relative", maxWidth: 1600, margin: "0 auto", padding: "clamp(64px, 9vw, 96px) clamp(20px, 4.2vw, 56px)" }}>
          <div className="perguntas-topo" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "24px 40px", marginBottom: 34 }}>
            <MascoteVivo
              figura={{ src: "/mascotes/mascote-sentado.png", alt: "Mascote Ledgr sentado lendo um panfleto" }}
              className="perguntas-mascote"
              lado="esquerda"
              perguntas="#perguntas .faq-item"
            />
            <Reveal
              className="perguntas-titulo"
              style={{ flex: "1 1 320px", minWidth: 0, paddingLeft: 32, borderLeft: "1px solid var(--color-accent)" }}
            >
              <h2 className="titulo-misto" style={{ margin: 0, fontSize: "clamp(26px, 2.4vw, 40px)" }}>
                Perguntas que <em>sempre aparecem</em>
              </h2>
              <span
                style={{
                  display: "block",
                  marginTop: 12,
                  fontSize: 14,
                  color: "color-mix(in srgb, var(--color-text) 68%, transparent)",
                }}
              >
                Qualquer outra dúvida: <a href={escreverPara(CONTATO)}>{CONTATO}</a>
              </span>
            </Reveal>
          </div>
          <div style={{ maxWidth: "72ch", margin: "0 auto", borderTop: "1px solid var(--color-divider)" }}>
            {PERGUNTAS.map((item, i) => (
              <Reveal key={item.pergunta} delay={i * 0.05}>
                <details className="faq-item">
                  <summary className="faq-question">{item.pergunta}</summary>
                  <p className="faq-answer">{typeof item.resposta === "function" ? item.resposta() : item.resposta}</p>
                </details>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* rodapé */}
      <footer className="onda onda-papel" style={{ background: "var(--color-surface)" }}>
        <div
          style={{
            maxWidth: 1600,
            margin: "0 auto",
            padding: "56px clamp(20px, 4.2vw, 56px) 28px",
            display: "flex",
            flexWrap: "wrap",
            gap: "32px 56px",
            justifyContent: "space-between",
          }}
        >
          <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
              <Image src="/mascotes/logo-barras.png" alt="Ledgr" width={1237} height={998} sizes="30px" style={{ height: 24, width: "auto" }} />
              <span style={{ fontFamily: "var(--font-heading)", fontSize: 19, fontWeight: 600 }}>Ledgr</span>
            </div>
            <span style={{ fontSize: 14, lineHeight: 1.7, maxWidth: "40ch", color: "color-mix(in srgb, var(--color-text) 68%, transparent)" }}>
              Conciliação bancária sem planilha, para quem fecha o mês com o extrato na mão. Passo
              Fundo, RS.
            </span>
            <RedesSociais />
          </div>
          {RODAPE_COLUNAS.map((coluna) => (
            <div key={coluna.titulo} style={{ flex: "0 1 170px", display: "flex", flexDirection: "column", gap: 10 }}>
              <span style={{ fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: "color-mix(in srgb, var(--color-text) 68%, transparent)" }}>
                {coluna.titulo}
              </span>
              {coluna.itens.filter((link) => link.href !== "#depoimentos" || depoimentos.length > 0).map((link) => (
                <a key={link.rotulo} href={link.href} style={{ fontSize: 14.5, paddingBlock: 3 }}>
                  {link.rotulo}
                </a>
              ))}
            </div>
          ))}
        </div>
        <div style={{ maxWidth: 1600, margin: "0 auto", padding: "24px clamp(20px, 4.2vw, 56px) 48px" }}>
          <div
            style={{
              borderTop: "1px solid var(--color-divider)",
              paddingTop: 16,
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "8px 24px",
              fontSize: 13,
              color: "color-mix(in srgb, var(--color-text) 68%, transparent)",
            }}
          >
            <span>© Ledgr · Passo Fundo, RS</span>
            <span>Lemos apenas os arquivos que você envia · nenhuma credencial bancária</span>
          </div>
        </div>
      </footer>
      </MotionRoot>
    </main>
  );
}
