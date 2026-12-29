import { apiEstaBem, REUSO_DA_SAUDE_MS } from "@/lib/saude";

/**
 * Saúde do site e da API para um único monitor de uptime (#71). Pública, sem sessão e sem
 * redirecionar ao login: o matcher do proxy já deixa `/api` de fora. Corpo mínimo; falha da
 * API vira 503, sem URL, versão nem detalhe do erro. Não relança: o Sentry não recebe um
 * evento a cada checagem que falha.
 */
export const dynamic = "force-dynamic";

const SEGUNDOS_DE_REUSO = Math.round(REUSO_DA_SAUDE_MS / 1000);

function resposta(ok: boolean): Response {
  return Response.json(
    { ok },
    {
      status: ok ? 200 : 503,
      headers: {
        "Cache-Control": ok
          ? `public, max-age=0, s-maxage=${SEGUNDOS_DE_REUSO}, must-revalidate`
          : "no-store",
      },
    },
  );
}

export async function GET(): Promise<Response> {
  try {
    return resposta(await apiEstaBem());
  } catch {
    return resposta(false);
  }
}
