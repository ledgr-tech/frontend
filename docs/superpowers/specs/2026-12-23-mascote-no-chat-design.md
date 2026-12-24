# Mascote animado na barra e no chat "Fale com o Ledgr"

Aprovado pelo Eduardo em 23/12/2026, sobre a prova animada da mesma data.

## Intenção

O mascote já vive na landing, no login e no cadastro. No app ele é uma figura parada em que só a luva acena. Ele passa a ser o mesmo personagem no cartão "Fale com o Ledgr" e no topo do chat, sem pesar no aplicativo e sem chamar atenção de quem está conciliando.

## O que ele é

- **Arco duplo.** Duas linhas de 1 px nascem da borda de cima do cartão (na barra) e da linha de baixo do topo (no chat), com um fundo de papel dentro. Ele se apoia na borda e a mão passa por cima da moldura. Só o filete do sistema, sem dourado.
- **Um só por vez.** Ao abrir o chat, o arco e ele descem para trás do cartão e ele surge no topo do chat. Ao fechar, volta para o cartão.

## Um gesto para cada momento

| Momento | Gesto |
|---|---|
| Entrar no app (uma vez por sessão do navegador) | acena |
| Recarregar a página na mesma sessão | só aparece |
| Mouse no cartão, depois de 0,35 s e no máximo a cada 6 s | reveza entre tentar sair e se esconder |
| Mouse no cartão, com ele cochilando | leva um sustinho e disfarça |
| Abrir o chat | surge e se debruça sobre a conversa |
| Escrever, ou mouse e foco numa pergunta sugerida | só os olhos acompanham |
| Esperar a resposta | tamborila ou se embala, revezando |
| Resposta | olha para o balão |
| Falha | preocupado, e volta ao normal |
| Clicar nele, no chat | cai na risada |
| Fechar o chat | volta à borda, sem gesto |
| Extrato lido | joinha |
| Mês fechado | comemora com as duas mãos para cima |

Sozinho ele só pisca (a cada 7 a 13 s) e descansa: mão no queixo com 25 s sem nada acontecer, cochilo com 75 s. No cochilo não há piscada nem temporizador.

## Metas e limites

- Parado, nenhum desenho. O motor desenha a 24 quadros/s, cadência em que o borrão do gesto reaproveita as poses já calculadas (44% menos cálculo que a 30).
- Nada do mascote entra nos arquivos iniciais da página: motor e comportamento baixam depois do `load`, na folga do navegador.
- Computador que não acompanha fica com a pose parada pelo resto da página.
- Até 900 px de largura valem as figuras de hoje e o motor não é baixado. Com o menu recolhido ou em janela baixa, o cartão mostra o ícone de hoje e só o chat tem o arco.
- "Mascote no app: Parado" e a redução de movimento do dispositivo mostram a mesma pose, parada (`mascote-no-cartao.webp`, 16 KB).
- É enfeite: `aria-hidden`, sem foco, e nenhum texto digitado chega a ele, só a quantidade de letras.
- A landing e o login não mudam: o motor novo desenha neles exatamente os mesmos quadros.

## Fora daqui

Ficaram para depois: palmas em "tudo conciliado", olhar para o sino num aviso novo e tapar os olhos ao trocar para o tema claro. Não fazer: seguir o mouse pela tela, reagir a cada linha conciliada, ficar triste com divergência. Os rostos nos balões e o mascote das boas-vindas e da assinatura continuam como estão.

## Abordagens

1. **Motor vivo, o do login (escolhida).** Um arquivo que o login já deixou no cache, gestos emendados sem corte e olhos que acompanham o texto. Custa processamento enquanto ele se mexe, por isso o descanso, os 24 quadros/s e a pose parada em máquina lenta.
2. **WebP animado por gesto, como nas boas-vindas.** Leve no processador, mas cerca de 90 KB por gesto, com corte entre eles e sem acompanhar o texto. Com treze momentos, passaria de 1 MB.
3. **Só CSS sobre a figura atual.** O mais leve, mas é o que já existe: uma luva que acena.
