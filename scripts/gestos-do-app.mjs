// Uso na raiz do frontend: node scripts/gestos-do-app.mjs <caminho para ledgr-videos>
// Ferramenta local de autoria. O build e o navegador recebem apenas os WebPs.
import { chromium } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import sharp from "sharp";

if (!process.argv[2]) throw new Error("Informe a pasta do repositório ledgr-videos.");
const oficina = pathToFileURL(resolve(process.argv[2], "noite/index.html"));
const tamanho = 192;
// Enquadramento fixo durante o gesto inteiro, incluindo o alcance das luvas e o salto.
const gestos = { acenar: "60 10 1040 1040", comemorar: "0 -100 1100 1100" };

const navegador = await chromium.launch({ channel: "chrome" });
try {
  const pagina = await navegador.newPage();
  await pagina.goto(oficina.href);
  for (const [gesto, caixa] of Object.entries(gestos)) {
    const quadros = await pagina.evaluate(async ({ gesto, caixa, tamanho }) => {
      const ator = MascoteLedgr.criar(document.body.appendChild(document.createElement("div")));
      const cena = LedgrAtor.gesto(gesto);
      const tela = document.createElement("canvas");
      tela.width = tela.height = tamanho * 2;
      const ctx = tela.getContext("2d");
      const imagens = [];
      // A oficina conta 12 tempos por segundo. Amostramos a trajetória inteira em 1,8 s.
      for (let i = 0; i < 20; i++) {
        const tempo = Math.round(i * (cena.total - 1) / 19) / 12;
        const svg = ator.quadro(tempo, { movimento: "sequencia", cena });
        const copia = svg.cloneNode(true);
        copia.setAttribute("viewBox", caixa);
        copia.setAttribute("width", tela.width);
        copia.setAttribute("height", tela.height);
        const imagem = new Image();
        imagem.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copia));
        await imagem.decode();
        ctx.clearRect(0, 0, tela.width, tela.height);
        ctx.drawImage(imagem, 0, 0);
        imagens.push(tela.toDataURL().split(",")[1]);
      }
      return imagens;
    }, { gesto, caixa, tamanho });

    const pixels = await Promise.all(quadros.map((png) =>
      sharp(Buffer.from(png, "base64")).resize(tamanho).ensureAlpha().raw().toBuffer()
    ));
    const webp = await sharp(Buffer.concat(pixels), {
      raw: { width: tamanho, height: tamanho * pixels.length, channels: 4, pageHeight: tamanho },
    }).webp({ loop: 1, delay: pixels.map(() => 90), quality: 70, alphaQuality: 55, effort: 3 }).toBuffer();
    const meta = await sharp(webp, { animated: true }).metadata();
    if (meta.loop !== 1 || !meta.pages || meta.pages < 2 || meta.delay.reduce((a, b) => a + b, 0) !== 1800) {
      throw new Error("Duração ou repetição inválida: " + gesto);
    }
    if (webp.length > 100_000) throw new Error("Gesto acima de 100 kB: " + gesto);
    await writeFile("public/mascotes/app-" + gesto + ".webp", webp);
    console.log(gesto, meta.pages, webp.length);
  }
} finally {
  await navegador.close();
}
