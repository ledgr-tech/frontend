/**
 * A conexão do Ledgr com o ChatGPT e o Claude (backend #136): o que o painel de Conexões, a Central de ajuda
 * e a landing dizem igual.
 */
export type IaDaConexao = "chatgpt" | "claude";

export const NOME_DA_IA: Record<IaDaConexao, string> = { chatgpt: "ChatGPT", claude: "Claude" };

/** A autorização e a Política de privacidade descrevem a mesma leitura por empresa. */
export const DADOS_DA_CONEXAO = [
  "A razão social e o CNPJ das empresas escolhidas e o nome de exibição de cada uma, se houver. Na empresa individual, a razão social pode ser o nome do dono",
  "Os meses com conciliação, os totais de cada mês e a data e os números de cada conciliação",
  "O período de cada extrato, as entradas, as saídas e o saldo final do banco e do sistema, quando disponível",
  "Todos os lançamentos do mês, inclusive os conciliados, com data, valor, tipo, origem (banco ou sistema), situação e categoria da divergência, se houver",
  "Os meses fechados e se houve ressalva",
];

export const RESUMO_DA_CONEXAO =
  "Os dados das empresas escolhidas, os lançamentos do mês (inclusive os conciliados), as entradas, as saídas, os saldos finais, as conciliações, as divergências e os fechamentos.";

// a ajuda oficial de quem desenha esses menus, para quando o caminho dos passos mudar
export const DOCUMENTACAO_DA_IA: Record<IaDaConexao, string> = {
  chatgpt: "https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-apps-in-chatgpt",
  claude: "https://support.claude.com/en/articles/11175166-get-started-with-custom-connectors-using-remote-mcp",
};

/** O erro do 402 `plano_sem_mcp` e o aviso das telas quando o plano não inclui a conexão (backend #323). */
export const PLANO_SEM_MCP = "O plano da conta não inclui a conexão com o ChatGPT e o Claude. Ela vem no Padrão e no Avançado.";

/** A linha da conexão pausada pelo plano: ela não foi revogada (backend #323). */
export const VOLTA_COM_O_PLANO = "Volta sozinha quando o plano mudar para o Padrão ou o Avançado.";

/** O que aparece no lugar do endereço quando o servidor não sabe a API (um preview, um teste). */
export const ENDERECO_SEM_BASE = "<endereço do conector>";

/**
 * O endereço do conector montado pelo `LEDGR_API_URL`. É só a reserva: o que as telas mostram é o que o
 * backend publica (`enderecoPublicoDoConector` em `lib/endereco-do-conector.ts`), porque o host por onde
 * o app fala com o backend pode não ser o público.
 */
export function enderecoDoConector(base: string | undefined = process.env.LEDGR_API_URL): string | null {
  return base ? `${base.replace(/\/+$/, "")}/mcp` : null;
}
