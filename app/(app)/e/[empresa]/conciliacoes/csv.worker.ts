import { analisarCsv } from "@/lib/csv-extrato";

// Somente dados locais. As regras e a precisão são as mesmas da prévia.
self.onmessage = (evento: MessageEvent<Uint8Array>) => {
  self.postMessage(analisarCsv(evento.data));
};
