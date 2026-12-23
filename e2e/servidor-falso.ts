// As chamadas diretas dos testes criam dados e enviam tokens. Só o simulador local
// pode recebê-las, mesmo se LEDGR_API_URL no terminal apontar para outro servidor.
export const portaDoSimulador = Number(process.env.LEDGR_FAKE_PORT ?? 8000);
if (!Number.isInteger(portaDoSimulador) || portaDoSimulador < 1 || portaDoSimulador > 65535) {
  throw new Error("LEDGR_FAKE_PORT deve ser uma porta local entre 1 e 65535.");
}
export const apiDoSimulador = `http://localhost:${portaDoSimulador}`;
