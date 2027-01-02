# Extratos em maços — desenho

Aprovado em 22/12/2026 sobre o protótipo C (`?prototipo=c`), depois de recusados A (tabela por mês: "visualmente horrível, confuso") e B (duas colunas com eixo).

## Por quê

Na galeria de folhas a pessoa "não se achava": cada arquivo era uma folha igual às outras, o par banco ↔ sistema e as versões só apareciam escritos no painel, e no agrupamento por ano o banco e o sistema do mesmo mês ficavam longe. A tela tem de levar, sem pensar, à conciliação final do mês e deixar claro qual arquivo vale.

## O desenho

- **Um maço por conciliação** (o extrato do banco e os do sistema de todas as rodadas dele, por `ligados`), numa grade agrupada por ano (Agrupar por Ano / Nenhum). Arquivo sem par vira um maço incompleto.
- **A capa do maço** é a folha de calendário de Fechamentos: o mês grande, o ano (ou o nome do banco quando o mês tem mais de um maço), o sumário (Banco e Sistema com os lançamentos, "+N" de versões anteriores, "falta") e quanto bateu com a barra. Embaixo, um selo: problema de leitura do banco ou do sistema em uso, o lado que falta, "N pendências", "Conciliado" ou "Mês fechado" (sem a borda de atenção).
- **O clique no maço** abre logo abaixo da fileira dele uma faixa que cresce em altura (300ms; fecha em 220ms), com as folhas espalhadas em linha do tempo: o banco à parte; as versões do sistema da primeira à em uso, ligadas pelo fio em onda das rodadas (`.rodadas-fio`), com "R1 · 02/09" embaixo. A em uso tem um fio verde na borda e o selo "Em uso"; as substituídas, papel escurecido, canto dobrado e carimbo "Substituída".
- **As folhas dizem o que são**: o banco desenhado como extrato (data, descrição, valor), o sistema como planilha (a grade do CSV); a linha não lida segue em dourado.
- **O painel tem dois modos.** Maço: a conciliação do mês (quanto bateu, pendências, banco, sistema em uso, versões, tolerância), "Abrir a conciliação" (sempre a em uso) e "Enviar nova versão do sistema" só com o mês sabidamente aberto (fechado: a nota com o caminho para Fechamentos; sem saber: nada, #457); incompleto: conciliar o arquivo que existe. Folha: o painel do arquivo de hoje, com "← Conciliação de <mês>" no alto e, na substituída, "Substituída pela R2 em 04/09. A conciliação usa a R3. Ver a versão em uso →"; o "Ver a rodada N" dela é secundário.
- **Clique duplo**: no maço abre a conciliação; na folha, a rodada dela. Clicar no maço com a faixa aberta e o painel num arquivo volta o painel à conciliação (não fecha a faixa); fecha no clique seguinte.
- **O painel troca** com o `useTrocaSuave` (160ms) e o resto da casa: menos movimento, só o fade.

## Filtros

Todos · Com pendência · Com problema (leitura do banco ou do sistema em uso, ou arquivo rejeitado) · Incompletos (falta um lado ou ainda não conciliado), contando maços.

## Fora daqui (para o construtor)

Teclado: Esc fecha a faixa e devolve o foco ao maço. Celular: a linha do tempo empilha banco e sistema; a grade já é `auto-fill`. A Central de ajuda (texto e gravações) e o tutorial do mascote acompanham.
