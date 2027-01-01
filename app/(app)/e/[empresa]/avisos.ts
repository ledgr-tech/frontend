import { caminhoDaConciliacao, EXTRATOS_COM_PROBLEMA } from "@/lib/caminhos";
import { resumo } from "@/lib/chave-do-dono";
import type { Tom } from "@/lib/mock-data";
import type { ConciliacaoRecente } from "./conciliacoes/acoes";
import { formatarDataHora, formatarMoedaCurta, pedeDecisao, plural, valorEmAberto } from "./dashboard/resumo";
import { pendencias } from "./visao-geral/pendencias";

const NAO_LIDAS = "linhas-nao-lidas:";

export type Aviso = {
  /** Estável para o mesmo fato: é por ele que o "já li" é lembrado. */
  id: string;
  titulo: string;
  texto: string;
  quando: string;
  tom: Tom;
  href: string;
};

/**
 * A conciliação mais recente tem detalhe. As demais compartilham um aviso com a contagem
 * da tela Conciliações. Sem a leitura completa, o sino sinaliza a limitação.
 *
 * ponytail: o backend não tem notificações. Quando tiver (extrato novo no banco,
 * prazo do contador), elas entram aqui ao lado destas.
 */
export function avisosDoMes(visao: ConciliacaoRecente): Aviso[] {
  if (!visao.recente) return [];
  const { execucao, conciliacao } = visao.recente;
  const quando = `Conciliação de ${formatarDataHora(execucao.executadaEm)}`;
  const avisos: Aviso[] = [];

  if (visao.limitacao) {
    avisos.push({
      id: `leitura-incompleta-${execucao.id}`,
      titulo: "Leitura do mês incompleta",
      texto: visao.limitacao,
      quando,
      tom: "atencao",
      href: "/visao-geral",
    });
  }

  // a mesma regra das pendências: a justificada já tem o motivo no registro e não pede decisão
  const emAberto = conciliacao.linhas.filter(pedeDecisao);
  if (!visao.limitacao && emAberto.length > 0) {
    const maisComum = [...pendencias(conciliacao)].sort((a, b) => b.quantidade - a.quantidade)[0];
    const valor = valorEmAberto(emAberto);
    avisos.push({
      id: `divergencias-${execucao.id}`,
      titulo: plural(emAberto.length, "divergência aguardando decisão", "divergências aguardando decisão"),
      texto:
        valor > 0
          ? `${formatarMoedaCurta(valor)} em aberto, a maior parte em “${maisComum.rotulo}”.`
          : `A maior parte em “${maisComum.rotulo}”.`,
      quando,
      tom: "risco",
      href: caminhoDaConciliacao(conciliacao.id, conciliacao.extratoSistemaId),
    });
  }

  if (!visao.limitacao && visao.pendenciasEmOutras) {
    avisos.push({
      id: `outras-${execucao.id}-${visao.pendenciasEmOutras}`,
      titulo: plural(visao.pendenciasEmOutras, "pendência nas demais conciliações", "pendências nas demais conciliações"),
      texto: "Confira as outras conciliações do mês antes de fechar.",
      quando,
      tom: "atencao",
      href: "/dashboard",
    });
  }

  for (const [posicao, arquivo] of visao.arquivosComLinhasNaoLidas.entries()) {
    const repetido = visao.arquivosComLinhasNaoLidas.findIndex(({ nome }) => nome === arquivo.nome) < posicao;
    avisos.push({
      // o id fica no navegador depois de Sair: o nome do arquivo, que pode citar a empresa ou o banco, vai em resumo
      id: `${NAO_LIDAS}${execucao.id}:${resumo(arquivo.nome)}${repetido ? `:${posicao}` : ""}`,
      titulo: `${plural(arquivo.linhas, "linha não lida", "linhas não lidas")} em ${arquivo.nome}`,
      texto: "Ficaram fora da conciliação. Confira o arquivo antes de fechar o mês.",
      quando,
      tom: "atencao",
      href: EXTRATOS_COM_PROBLEMA,
    });
  }

  return avisos;
}

const LIDOS = "ledgr_avisos_lidos";

function chaveLidos(empresaId?: string | null): string {
  return empresaId ? `${LIDOS}:${empresaId}` : LIDOS;
}

/** O id com o nome do arquivo escrito, o formato até 01/01/2027: o da conciliação (um UUID) e o nome. */
const COM_NOME = /^nao-lidas-([0-9a-f-]{36})-(.+)$/;

/** O que ficou guardado com o nome do arquivo, de qualquer empresa neste navegador, passa a levar só o resumo dele. */
function tirarNomes(): void {
  for (const chave of Object.keys(window.localStorage)) {
    if (chave !== LIDOS && !chave.startsWith(`${LIDOS}:`)) continue;
    const texto = window.localStorage.getItem(chave);
    if (!texto?.includes('"nao-lidas-')) continue;
    const ids: unknown = JSON.parse(texto);
    if (!Array.isArray(ids)) continue;
    const semNome = ids.map((id) =>
      typeof id === "string" ? id.replace(COM_NOME, (_, execucao: string, nome: string) => `${NAO_LIDAS}${execucao}:${resumo(nome)}`) : id,
    );
    window.localStorage.setItem(chave, JSON.stringify(semNome));
  }
}

/** Os ids já lidos neste navegador para a empresa. Guardado vazio, estragado ou sem acesso: nenhum. */
export function idsLidos(empresaId?: string | null): string[] {
  try {
    tirarNomes();
    const proprio = window.localStorage.getItem(chaveLidos(empresaId));
    // antes de separar por empresa, tudo ficava na chave sem empresa: ela vale até a empresa gravar a sua.
    // Ler a lista inteira é seguro, porque o id de cada aviso leva o id da conciliação, que é de uma empresa só
    const guardado: unknown = JSON.parse(proprio ?? (empresaId ? window.localStorage.getItem(LIDOS) : null) ?? "[]");
    return Array.isArray(guardado) ? guardado.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Guarda só os avisos que existem agora na empresa: o id de uma conciliação refeita não
 * volta, então a lista não cresce para sempre, e os lidos das outras empresas ficam intactos.
 */
export function marcarLidos(ids: string[], empresaId?: string | null): void {
  try {
    window.localStorage.setItem(chaveLidos(empresaId), JSON.stringify(ids));
  } catch {
    // aba anônima ou armazenamento bloqueado: o aviso só volta a contar como novo
  }
}
