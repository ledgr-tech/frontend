/* eslint-disable */
// Gerado por ledgr-visual (scripts/empacotar-mascote-landing.mjs). Não edite aqui: mude lá e gere de novo.
const Raiz = {};
let GestosLedgr, pecasComemoracao, MovimentosLedgr, MecanicaLedgr, LedgrAtor, LedgrGiro, LedgrLuvas, LedgrRosto, LedgrMaos, LedgrDesenho, LedgrMovimento, LedgrTraco, LedgrCartoon, LedgrNovos, LedgrLanding;
(() => {
  'use strict';
  const gestos = {
    maleta: {
      id:'acenar', nome:'Acenar', caixa:[-36,-67,923,840], borda:17,
      camadas:{braco:42, livro:0, luva:0},
      animar({mover,ligar,k}) {
        const onda = [[0,0],[9,13],[23,-26],[37,25],[52,-27],[66,23],[81,-21],[94,14],[107,-4],[116,0]];
        const giro = k(onda), pulso = k(onda,-3);
        const erguido = k([[0,0],[8,-.2],[21,1],[82,1],[99,.35],[112,0]]);
        const corpo = mover('livro',302,682,0,0,.036*pulso-.65*erguido);
        const mao = mover('luva',633,200, .88*pulso+8*erguido, -26*erguido+.009*pulso*pulso,giro);
        ligar('braco',corpo(552,276),[624+.8*pulso,259-10*erguido],mao(632,194));
        return .26*erguido;
      }
    },
    apresenta: {
      id:'apontar', nome:'Apontar', caixa:[-152,-50,1150,1076], borda:18,
      camadas:{pernaE:60,pernaD:59,tenisE:0,tenisD:0,livro:0,braco:57,luva:0},
      animar({mover,ligar,k}) {
        const gesto = [[0,0],[12,-.25],[27,1],[35,.89],[52,.89],[61,.65],[71,1.02],[79,.91],[93,.91],[112,0]];
        const dedo = k(gesto), tronco = k(gesto,4);
        const corpo = mover('livro',483,651,-11*tronco,-14*tronco,-2*tronco);
        const mao = mover('luva',150,438,-46*dedo,-79*dedo,-18*k(gesto,-2));
        ligar('braco',corpo(276,430),[190-28*dedo,580-50*dedo],mao(149,433));
        ligar('pernaE',corpo(397,645),[375,723],[367,774]);
        ligar('pernaD',corpo(590,625),[598,711],[589,773]);
        return -k([[0,0],[13,1],[93,1],[112,0]]);
      }
    },
    joinha: {
      id:'joinha', nome:'Joinha', caixa:[-32,-65,1190,1276], borda:25,
      camadas:{pernaE:80,pernaD:79,tenisE:0,tenisD:0,braco:65,livro:0,luva:0},
      animar({mover,ligar,k}) {
        const gesto = [[0,0],[13,-.3],[28,1],[37,.85],[52,.85],[60,.73],[69,1],[77,.89],[90,.89],[112,0]];
        const sinal = k(gesto);
        const sim = k([[0,0],[12,1],[27,-.45],[39,0],[48,1],[56,0],[65,.8],[74,0]]);
        const corpo = mover('livro',490,763,10*sinal,30*sim,2.1*sinal+sim);
        const mao = mover('luva',868,485,34*sinal,-121*sinal, -10*k(gesto,-3)+5*sim);
        ligar('braco',corpo(738,468),[810+34*sinal,563-32*sinal],mao(881,473));
        ligar('pernaE',corpo(395,760),[355-18*sim,825],[320,900]);
        ligar('pernaD',corpo(625,735),[670+18*sim,807],[681,880]);
        return 0;
      }
    },
    comemorando: {
      id:'comemorar', nome:'Comemorar', caixa:[-96,-190,1192,1160], borda:16,
      camadas:{pernaE:46,pernaD:46,tenisE:0,tenisD:0,bracoD:46,livro:0,bracoE:46,luvaE:0,luvaD:0},
      animar({q,mover,ligar,k,forca}) {
        const arco = (a,b) => {
          const u = Math.max(0,Math.min(1,(q-a)/(b-a)));
          return 4*u*(1-u)*forca;
        };
        const alto = arco(20,56), pulo = arco(69,91);
        const sobe = alto+.46*pulo;
        const agacha = k([[0,0],[6,0],[15,1],[20,0],[56,0],[61,.92],[69,0],[91,0],[96,.55],[106,-.08],[115,0]]);
        const angulo = k([[0,0],[15,3],[35,-5],[60,3],[80,4],[96,-2],[111,0]]);
        const corpo = mover('livro',505,660, -13*alto+7*pulo, 43*agacha-137*sobe,angulo);
        const abre = k([[0,0],[17,-.84],[33,1],[47,.82],[63,-.82],[79,.68],[96,-.42],[107,.12],[119,0]]);
        for (const lado of ['E','D']) {
          const e = lado==='E', s = e ? -1 : 1;
          const quadril = e ? corpo(490,668) : corpo(603,643);
          const x = (e?409:641) + s*(54*alto+22*pulo);
          const y = (e?757:750) - (e?151:132)*sobe;
          mover('tenis'+lado,e?409:641,e?757:750,s*(54*alto+22*pulo),-(e?151:132)*sobe,s*17*sobe);
          ligar('perna'+lado,quadril,[quadril[0]+s*(e?22:79)+s*41*agacha,y-(e?42:70)+20*agacha],[x,y]);
          const ombro = e ? corpo(334,425) : corpo(705,397);
          const punho = e ? corpo(234,302) : corpo(782,303);
          const px = e?234:782, py = e?302:303;
          const mao = mover('luva'+lado,px,py,punho[0]-px+s*32*abre,punho[1]-py-44*abre,angulo-s*12*abre);
          const fim = mao(px,py);
          ligar('braco'+lado,ombro,[(ombro[0]+fim[0])/2+s*(7+52*agacha), (ombro[1]+fim[1])/2+39*agacha],fim);
        }
        return 0;
      }
    },
    lupa: {
      id:'investigar', nome:'Investigar', caixa:[-184,-45,1240,1218], borda:26,
      camadas:{livro:0,braco:62,lupa:0},
      animar({mover,ligar,k,lente}) {
        const busca = [[0,0],[11,.09],[29,-.65],[43,-.65],[66,1],[77,1],[87,.84],[94,1],[117,0]];
        const lado = k(busca), olha = k(busca,4);
        const levanta = k([[0,0],[12,14],[29,-56],[43,-56],[65,-113],[77,-113],[88,-82],[94,-99],[117,0]]);
        const corpo = mover('livro',624,995,0,0,1.4*olha);
        const mao = mover('lupa',168,645,128*lado+55*lado*lado,levanta, 13*lado);
        ligar('braco',corpo(238,512),[213+96*lado,668+levanta*.46],mao(171,644));
        lente(mao(182,435),lado);
        return olha;
      }
    }
  };
  let serial = 0;
  function montar(pose,destino,curva,modelo=gestos[pose]) {
    const {caixa,borda,camadas,animar} = modelo;
    const partes = modelo.pecas || Raiz.partesLedgr[pose];
    const prefixo = 'gesto'+(++serial)+'-';
    const ordem = Object.keys(camadas);
    const defs = ordem.map(p => partes[p]
      ? '<g id="'+prefixo+p+'">'+partes[p]+'</g>'
      : '<path id="'+prefixo+p+'" fill="none"/>').join('');
    const camada = (cor,espessura) => ordem.map(p =>
      '<use href="#'+prefixo+p+'" stroke="'+cor+'" stroke-width="'+(espessura+camadas[p])+'"/>').join('');
    destino.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ledgr · '+
      (modelo.nome||gestos[pose].nome)+'" width="'+caixa[2]+'" height="'+caixa[3]+'" viewBox="'+caixa.join(' ')+
      '" stroke-linejoin="round" stroke-linecap="round"><defs>'+defs+'</defs>'+
      camada('#d9d9d9',borda*2+4)+camada('#fafafa',borda*2)+camada('#020202',0)+'</svg>';
    const el = Object.fromEntries(ordem.map(p=>[p,destino.querySelector('#'+prefixo+p)]));
    const luvas = modelo.prepararLuvas?.(el);
    const mecanismo = modelo.preparar?.(el, destino.querySelector('svg'));
    let lente;
    if (pose==='lupa' && !mecanismo) {
      const id = prefixo+'vidro';
      destino.querySelector('svg').insertAdjacentHTML('beforeend',
        '<clipPath id="'+id+'"><circle r="115"/></clipPath>'+
        '<g clip-path="url(#'+id+')"><use href="#'+prefixo+'livro"/>'+
        '<path d="M-93 -42 Q-78 -75 -45 -89" fill="none" stroke="#fafafa" stroke-width="9"/></g>');
      const centro = destino.querySelector('circle');
      const janela = destino.querySelector('[clip-path]');
      lente = ([x,y],lado) => {
        centro.setAttribute('cx',x);
        centro.setAttribute('cy',y);
        janela.setAttribute('opacity',Math.max(0,Math.min(1,(lado-.07)*2.1)));
        janela.firstElementChild.setAttribute('transform','translate('+(x-55*lado)+' '+(y-19*lado)+') scale(1.31) translate('+(-x)+' '+(-y)+')');
        janela.lastElementChild.setAttribute('transform','translate('+x+' '+y+')');
      };
    }
    function mover(p,px,py,dx,dy,graus) {
      el[p].setAttribute('transform', 'translate('+dx+' '+dy+') rotate('+graus+' '+px+' '+py+')');
      const a = graus*Math.PI/180, c = Math.cos(a), s = Math.sin(a);
      return (x,y) => [px+dx+(x-px)*c-(y-py)*s, py+dy+(x-px)*s+(y-py)*c];
    }
    function ligar(p,inicio,controle,fim) {
      el[p].setAttribute('d','M'+inicio+'Q'+controle+' '+fim);
    }
    return (q,intensidade=1,opcoes={}) => {
      const forca = Math.max(0,Math.min(1,intensidade));
      const k = (pontos,adianto=0) => curva(Math.max(0,q+adianto*Math.min(1,q/8)),pontos)*forca;
      return animar({q,k,forca,mover,ligar,lente,luvas,mecanismo,opcoes});
    };
  }
  GestosLedgr = {gestos,montar};
})();
pecasComemoracao = {
  "livro": "<path fill=\"#020202\" transform=\"translate(0 1000) scale(1 -1)\" d=\"M625 844.98c-19.05 -4.13 -38.02 -8.54 -57 -12.95c-19 -4.34 -37.99 -8.66 -57 -13.03c-17.91 -4.5 -36.16 -7.73 -54 -12.55c-12 -3.16 -24.34 -5.56 -36.42 -8.47c-19.51 -4.43 -38.88 -9.35 -58.33 -14c-18.99 -4.27 -37.8 -9.49 -56.75 -13.98c-10.35 -2.62 -20.69 -5.27 -31 -8.02c-6.71 -1.9 -9.17 -4.87 -12.37 -10.85c-0.03 -4.51 -0.82 -25.32 0.37 -27c1.65 -2.07 -0.38 -5.61 0.98 -7.9c1.34 -2.44 -0.28 -5.71 1.05 -8.13c1.33 -2.56 0.06 -5.95 1.02 -8.67c0.9 -4.8 1.17 -9.71 1.85 -14.55c2.75 -17.75 4.43 -35.64 7.13 -53.38c2.55 -17.42 4.41 -34.95 7 -52.37c1.53 -11.7 3.35 -23.4 4.6 -35.13c0.28 -2.46 1.55 -1.52 1.92 -3.62c3.13 -19.6 5.71 -39.28 8.7 -58.88c3.03 -18.29 5.62 -36.68 8.38 -55c2.29 -17.18 4.87 -34.38 7.57 -51.5c2.01 -13.92 4.28 -27.84 6.28 -41.75c1.7 -12.6 5.89 -19.81 16.37 -27.22c3.24 -2.16 9.98 -6.4 13.65 -6.6c18.87 0.32 37.61 3.02 56.38 4.57c13.89 1.14 27.67 3.43 41.5 5.13c3.53 0.41 6.95 0.86 10.52 0.87c3.73 0 4.05 0.03 4.48 0.5c1.87 1.53 5.11 -0.52 7 1c2.13 1.68 5.86 -0.68 8 1c1.88 1.52 5.11 -0.52 7 1c1.88 1.52 5.11 -0.52 7 1c2.13 1.68 5.86 -0.68 8 1c1.88 1.52 5.11 -0.52 7 1c1.87 1.51 5.07 -0.49 6.97 0.98c0.35 0.25 34.22 6.5 35.15 6.65c11.02 1.97 22.06 4.15 33.03 6.4c1.31 0.32 2.8 -0.91 3.85 -0.03c1.47 1.07 3.61 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.39 1.17 3.6 -0.17 5 1c1.05 0.91 2.46 0.24 3.55 1.25c2 1.83 27.84 5.86 32.82 6.98c13.83 2.82 27.68 5.37 41.5 8.27c16.65 3.31 15.72 1 14.28 18.63c-0.67 7.18 -1.66 14.63 -4.65 21.25c-1.05 2.22 -1.05 2.5 0.02 3.8c2.71 3.11 7.53 8.78 11.8 9.47c12.46 1.86 9.64 4.57 8.68 15.6c-1.24 14.74 -3.69 29.39 -5 44.13c-1.71 16.93 -4.18 33.81 -5.88 50.75c-1.38 15.04 -3.76 30.01 -5 45.07c-1.85 18.31 -4.22 36.56 -6.02 54.88c-1.57 17.76 -4.34 35.41 -6 53.17c-0.74 7.42 -2.27 14.74 -2.98 22.18c-1.86 19.4 -4.69 38.71 -7 58.07c-1.51 11.81 -2.93 23.66 -4.12 35.5c-0.8 8.4 -1.18 9.5 -3.43 10.65c-1.99 1.01 -2.99 0.3 -5.17 -0.15c-4.65 -0.95 -9.41 -1.48 -14 -2.62c-0.93 -0.35 -3.85 -0.58 -4.73 -0.35c-4.63 1.39 -11.35 3.77 -15.07 6.9c-4.5 3.7 -13.27 1.39 -17.23 5.95c-0.63 4.09 -0.23 8.29 -0.75 12.4c-1.45 10.37 1.3 14.86 -8.75 20.97c-2.72 1.53 -6.85 1.78 -11.75 0.73z\"/><g stroke=\"none\"><path fill=\"#eaeaea\" transform=\"translate(0 1000) scale(0.025 -0.025)\" d=\"M25120 33548c-734 -184 -1474 -340 -2212 -508c-763 -173 -1527 -343 -2290 -519c-753 -181 -1509 -353 -2263 -532c-743 -188 -1495 -341 -2240 -520c-742 -194 -1492 -355 -2235 -549c-641 -159 -1281 -315 -1919 -480c-316 -77 -660 -160 -965 -269c-44 -19 -48 -19 -42 -66c163 -584 822 -976 1391 -1065c393 -67 776 -95 1170 -10c261 66 -86 60 -144 60c-669 6 -1630 211 -2080 777c-82 125 -124 216 49 256c434 94 863 215 1295 317c742 174 1478 373 2220 548c753 188 1511 345 2265 532c740 177 1481 352 2225 515c608 152 1225 271 1835 420c720 172 1445 328 2165 500c535 104 1064 239 1595 360c63 15 440 90 460 147c-69 63 -186 112 -280 86zM25460 33230c-402 -97 -811 -180 -1215 -270c-479 -104 -955 -217 -1432 -326c-557 -136 -1128 -230 -1683 -380c-230 -57 -464 -102 -694 -159c-733 -170 -1466 -329 -2199 -504c-340 -79 -684 -146 -1022 -236c-738 -166 -1473 -346 -2210 -514c-396 -86 -783 -213 -1180 -290c-377 -59 -739 -197 -1110 -277c-238 -48 -478 -119 -713 -183c-137 -50 -305 -44 -429 -128c48 -133 175 -52 271 -39c149 32 297 71 446 106c339 87 678 170 1020 244c233 60 460 130 698 176c352 79 708 159 1057 256c746 183 1494 352 2243 518c548 128 1093 265 1643 381c641 143 1282 290 1924 434c639 143 1280 271 1914 427c236 67 482 92 718 160c416 104 841 180 1258 279c74 32 202 29 269 74c50 34 121 2 166 -29c0 -29 235 -281 303 -325c39 -25 45 -12 36 75c-14 173 9 362 -37 531c-4 3 -23 3 -42 -1zM24976 32665c-531 -133 -1069 -232 -1601 -360c-471 -116 -948 -203 -1420 -316c-600 -121 -1195 -272 -1795 -393c-462 -91 -918 -215 -1380 -310c-768 -171 -1535 -345 -2300 -526c-731 -172 -1459 -353 -2192 -519c-639 -148 -1272 -315 -1908 -476c-380 -96 -386 -99 -342 -137c609 -303 1336 -330 2001 -273l206 200c751 130 1502 264 2250 406c775 140 1548 295 2325 429c746 131 1490 274 2235 410c756 141 1512 283 2270 410c689 112 1371 269 2060 381c385 69 770 154 1157 209c141 22 -138 146 -177 181c-72 58 -124 35 -205 20c-704 -125 -1401 -300 -2102 -442c-264 -53 -1678 -357 -1811 -305c413 140 850 213 1273 324c525 131 1060 226 1585 357c244 63 499 94 740 166c-68 62 -147 76 -225 124c-131 79 -292 -47 -445 -8c464 96 226 73 -38 360c-52 55 -85 116 -161 88zM24950 32420c-100 -14 -193 -54 -293 -81c-717 -188 -1447 -357 -2177 -494c-159 -22 -1058 -238 -1100 -185c45 78 619 185 720 209c499 121 1007 213 1510 314c152 31 1225 277 1340 237zM25165 32180c-161 -43 -41 39 0 0zM24257 31994c51 -23 -90 -34 -113 -45c-426 -125 -867 -205 -1299 -310c-760 -175 -1514 -375 -2275 -550c-770 -177 -1537 -364 -2310 -529c-488 -97 -970 -232 -1460 -315c-153 -19 -616 -148 -734 -117c43 42 1960 501 2167 547c757 192 1525 344 2280 542c332 90 673 148 1004 241c569 148 1152 239 1727 359c272 55 545 100 816 156c61 18 133 34 197 21zM20540 31501c-34 -44 -2008 -520 -2305 -580c-681 -134 -1350 -329 -2028 -476c-695 -176 -1406 -297 -2102 -470c-222 -51 -446 -99 -666 -152c-68 -25 -254 -17 -82 12c229 51 455 128 683 185c654 187 1321 346 1985 494c624 152 1250 304 1876 446c770 176 1540 371 2319 510c97 17 225 64 320 31zM27835 31735c-628 -147 -1273 -226 -1905 -355c-766 -151 -1537 -281 -2305 -420c-743 -142 -1489 -279 -2235 -405c-786 -138 -1570 -298 -2358 -430c-735 -134 -1473 -260 -2207 -404c-642 -126 -1288 -247 -1934 -351c-452 -75 -309 -18 -291 -386c57 -597 170 -1189 245 -1784c89 -653 194 -1305 270 -1960c102 -762 226 -1522 320 -2285c97 -748 226 -1491 320 -2240c73 -559 171 -1115 240 -1675c73 -562 172 -1122 240 -1685c101 -771 230 -1539 335 -2310c22 -162 45 -323 66 -485c28 -209 -6 -241 184 -210c761 131 1515 302 2275 440c780 135 1553 313 2334 440c676 115 1352 236 2026 360c720 123 1442 246 2159 386c332 73 671 124 1006 185c770 143 1538 302 2310 434c136 25 663 119 712 177c-21 491 -113 979 -157 1468c-63 677 -173 1350 -239 2027c-72 667 -134 1337 -221 2003c-77 652 -126 1307 -215 1957c-42 585 -158 1164 -205 1748c-45 474 -114 946 -165 1420c-75 780 -195 1555 -275 2335c-69 646 -156 1290 -233 1935c-11 91 -17 95 -97 70zM23398 25474c475 -168 629 -663 484 -1124c-39 -96 -210 -459 -352 -410c-212 119 0 273 70 407c324 774 -520 1278 -982 546c-59 -124 -147 -160 -222 -89c-160 198 256 540 412 622c187 85 392 112 590 48zM10756 29761c-62 -100 190 -1498 210 -1753c50 -502 151 -998 200 -1500c50 -500 150 -996 200 -1496c48 -507 150 -1008 200 -1514c50 -510 150 -1016 203 -1526c23 -262 90 -520 121 -782c51 -434 129 -867 189 -1300c104 -723 217 -1446 322 -2170c108 -767 225 -1534 341 -2300c58 -247 70 -505 119 -755c76 -444 115 -893 204 -1335c75 -369 53 -417 319 -685c111 -108 229 -191 365 -264c48 61 67 151 95 224c254 638 795 1143 1403 1445c166 82 327 151 508 195c154 36 132 34 115 170c-91 740 -205 1477 -310 2215c-95 673 -202 1346 -290 2020c-96 775 -223 1545 -319 2320c-37 283 -96 565 -121 849c-19 182 -59 361 -74 543c-27 284 -93 563 -122 846c-24 274 -90 545 -119 818c-45 368 -123 733 -161 1102c-49 469 -151 931 -200 1400c-9 100 -33 196 -40 296c-16 189 -64 375 -81 564c-16 189 -64 376 -80 565c-16 187 -64 369 -80 555c-8 98 -31 216 -50 314c-627 -213 -1295 -178 -1918 34c-470 177 -884 481 -1129 924c-2 0 -11 -9 -20 -19zM14210 29113c-114 -148 -119 -75 -95 -274c90 -689 221 -1374 295 -2066c107 -672 183 -1352 300 -2023c103 -638 162 -1283 270 -1920c70 -391 92 -789 163 -1180c116 -772 206 -1549 327 -2320c106 -651 184 -1308 280 -1960c88 -538 139 -1082 230 -1620c74 -412 111 -831 174 -1245c21 -109 -8 -156 128 -165c64 0 68 1 74 25c-1 310 -80 622 -121 930c-94 738 -217 1473 -320 2210c-106 757 -221 1513 -320 2270c-94 748 -225 1492 -320 2240c-96 761 -222 1519 -320 2280c-90 666 -189 1330 -280 1995c-84 649 -179 1297 -269 1945c-19 131 -82 879 -146 935c-4 0 -27 -26 -50 -57zM28850 16323c-785 -137 -1566 -302 -2350 -444c-649 -121 -1296 -267 -1950 -364c-576 -89 -1143 -228 -1719 -320c-714 -115 -1422 -267 -2136 -386c-709 -127 -1414 -281 -2125 -400c-605 -122 -1216 -218 -1820 -346c-269 -53 -546 5 -815 -58c-616 -147 -1240 -586 -1593 -1102c-179 -268 -85 -197 153 -188c792 37 1585 156 2370 265c450 71 901 129 1350 205c172 29 358 32 525 83c324 270 177 209 -75 167c-392 -58 -782 -133 -1175 -185c-142 -18 -284 -50 -428 -44c-80 26 137 41 163 49c504 115 1020 178 1526 286c212 42 424 67 630 138c305 100 650 62 969 111c752 124 1495 308 2245 444c418 57 832 170 1252 201c341 26 814 201 1115 -21c63 -36 1031 196 1201 225c726 153 1457 310 2189 445c55 10 68 35 61 115c-7 87 -14 92 -105 74c-541 -102 -1077 -249 -1625 -313c-53 -9 -568 -83 -320 3c631 157 1274 265 1912 386c182 42 140 9 180 208c-4 73 -163 10 -209 3c-500 -69 -996 -185 -1491 -280c-736 -142 -1474 -273 -2209 -416c-428 -92 -865 -141 -1291 -244c-352 -66 -710 -132 -1066 -175c-91 -10 -210 -57 -299 -26c138 44 284 74 426 111c570 152 1160 233 1739 340c691 124 1380 262 2068 401c745 148 1491 296 2242 409c145 22 136 16 200 146c39 79 54 119 47 126c-72 24 -1588 -262 -1767 -293c-768 -134 -1530 -305 -2300 -423c-184 -27 -1178 -208 -1261 -178c-57 36 302 106 485 137c653 121 1306 248 1961 359c737 134 1474 269 2210 407c156 30 747 101 830 179c4 5 194 167 126 188c-6 0 -27 -3 -46 -5zM20175 14471c-74 -57 -1030 -227 -1150 -251c-723 -142 -1448 -280 -2175 -400c-35 -6 -945 -178 -442 -25c389 70 772 172 1163 239c500 93 997 212 1502 286c294 43 590 92 882 148c53 13 212 15 220 3zM19878 14028c-70 -53 -1134 -254 -1238 -273c-448 -71 -889 -186 -1340 -238c-325 -44 -2215 -406 -2265 -339c773 190 1556 327 2340 467c696 116 1389 277 2090 355c97 9 337 73 413 28zM28833 15668c-134 -211 -110 -474 -111 -714c-116 -171 -261 -123 -440 -182c-634 -121 -1261 -266 -1897 -377c-335 -66 -668 -139 -1005 -200c-103 -15 -103 -24 2 -123c99 -95 83 -78 214 -51c319 65 638 133 960 189c586 114 1168 252 1756 360c200 34 399 88 597 136c140 30 97 54 83 214c-19 152 -35 302 -50 455c-25 99 -51 200 -72 300c0 21 -13 19 -37 -7zM23770 14386c-157 -42 -321 -78 -480 -110c-684 -126 -1372 -261 -2050 -415c-135 -38 -803 -129 -841 -182c-11 -28 139 -94 173 -121c40 -33 49 -39 100 -28c676 141 1361 248 2033 406c203 53 743 109 850 214c108 102 249 152 365 240c0 15 -121 11 -150 -4zM23143 13750c-493 -118 -993 -221 -1493 -305c-192 -32 -379 -89 -570 -122c-101 -3 -196 -35 -295 -51c-94 -21 -52 -119 -75 -192c-4 -52 161 1 195 5c270 28 553 118 825 160c487 77 970 188 1452 283c24 57 20 123 42 181c27 51 11 59 -81 41zM18420 12940c-715 -126 -1437 -208 -2155 -320c-431 -61 -867 -112 -1301 -145c-92 -8 -181 -32 -273 -36c-163 -7 -329 -37 -491 -30c-106 8 -94 3 -130 -74c-34 -66 -31 -66 273 -46c604 54 1210 97 1812 172c266 38 533 54 800 84c446 59 892 126 1338 177c194 22 174 65 257 214c0 16 -88 18 -130 4z\"/><path fill=\"#959595\" transform=\"translate(0 1000) scale(0.025 -0.025)\" d=\"M25410 33216c-236 -62 -478 -94 -713 -162c-242 -53 -481 -94 -720 -160c-537 -114 -1072 -237 -1606 -359c-572 -100 -1131 -272 -1701 -381c-171 -29 -335 -93 -507 -119c-299 -52 -589 -146 -886 -201c-466 -95 -927 -227 -1394 -319c-342 -57 -674 -172 -1013 -240c-318 -57 -633 -149 -948 -218c-592 -125 -1177 -296 -1770 -427c-341 -93 -695 -142 -1032 -255c-390 -104 -785 -188 -1175 -299c-106 -17 -332 -84 -358 -105c-37 -40 62 -89 108 -85c455 123 920 221 1378 341c315 65 621 153 935 223c352 79 708 159 1057 256c746 183 1494 352 2243 518c548 128 1093 265 1643 381c641 143 1282 290 1924 434c639 143 1280 271 1914 427c236 67 482 92 718 160c416 104 841 180 1258 279c74 32 202 29 269 74c50 34 122 2 166 -30c0 -25 188 -231 274 -300c64 -52 74 -43 65 53c-14 168 11 354 -40 515c-14 17 -57 16 -89 -1zM10751 29756c-30 -75 10 -473 62 -467c47 23 30 -47 13 -68c-66 -77 56 -518 64 -645c55 -490 148 -977 196 -1468c49 -500 150 -996 200 -1496c38 -403 123 -801 159 -1204c51 -505 151 -1005 201 -1510c25 -310 95 -616 123 -926c23 -262 90 -520 121 -782c51 -434 129 -867 189 -1300c104 -723 217 -1446 322 -2170c108 -767 225 -1534 341 -2300c58 -247 70 -505 119 -755c54 -283 79 -571 129 -855c6 -37 11 -237 60 -205c55 35 38 -79 15 -105c-58 -60 13 -225 20 -300c12 -78 2 -109 73 -112c35 -53 -54 -76 -14 -127c24 -17 28 25 52 8c42 -47 -45 -30 -1 -97c89 -129 196 -236 307 -347c29 37 101 66 56 -4c-27 -36 162 -124 191 -141c39 49 42 105 69 159c29 47 -67 82 -8 169c80 131 43 -30 130 114c116 217 267 412 437 590c93 93 95 97 74 109c-44 42 3 60 39 34c35 -17 233 174 289 210c303 204 615 392 976 480c126 32 39 41 92 83c55 44 -8 294 -17 367c-52 385 -110 770 -160 1155c-40 339 -55 405 -85 380c-49 -18 -25 51 -9 71c26 27 26 28 16 106c-104 748 -225 1494 -322 2243c-96 774 -231 1544 -319 2320c-8 58 -30 386 -85 381c-40 -33 -50 72 -11 109c43 45 11 126 -1 180c-67 380 -92 765 -158 1145c-83 450 -112 911 -201 1360c-89 559 -147 1124 -241 1683c-56 277 -64 564 -120 841c-31 193 -45 388 -81 579c-34 185 -45 375 -80 560c-45 182 -30 379 -80 560c-20 110 -23 222 -51 330c-11 145 -61 121 -165 78c-587 -160 -1201 -115 -1772 80c-451 170 -838 453 -1095 862c-29 51 -41 59 -59 38zM14177 29070c-82 -105 -9 -32 -15 -111c-24 -43 34 -64 -17 -139c-39 -41 -17 -108 -3 -157c57 -264 61 -539 119 -803c72 -430 117 -865 185 -1295c111 -754 234 -1508 325 -2265c94 -744 214 -1486 314 -2230c94 -763 222 -1523 320 -2285c79 -614 178 -1227 265 -1840c107 -785 230 -1569 335 -2355c49 -398 122 -794 165 -1192c16 -67 128 -80 180 -43c38 91 -287 2068 -319 2370c-85 644 -187 1286 -276 1930c-93 740 -211 1476 -314 2215c-108 757 -224 1513 -327 2270c-91 711 -185 1422 -298 2130c-112 774 -207 1551 -326 2325c-36 212 -53 427 -84 640c-30 212 -46 341 -52 430c-25 218 -71 57 -84 174c7 75 53 58 41 155c-12 59 -18 100 -71 121c-15 14 -21 10 -63 -45zM28828 15663c-127 -218 -105 -464 -106 -709c-116 -171 -261 -123 -440 -182c-634 -121 -1261 -266 -1897 -377c-333 -66 -664 -140 -999 -199c-105 -17 -106 -28 -10 -120c101 -97 87 -81 219 -55c240 48 479 100 720 144c670 116 1328 283 1997 405c200 34 399 88 597 136c140 30 97 54 83 214c-19 152 -35 302 -50 455c-13 45 -62 343 -114 288zM23143 13750c-493 -118 -993 -221 -1493 -305c-294 -49 -581 -133 -876 -175c-35 0 -47 -26 -54 -113c-9 -105 0 -117 62 -94c217 45 438 76 654 125c540 109 1086 201 1624 315c168 31 121 52 163 204c26 49 6 60 -80 43zM18420 12940c-715 -126 -1437 -208 -2155 -320c-431 -61 -867 -112 -1301 -145c-92 -8 -181 -32 -273 -36c-163 -7 -329 -38 -491 -29c-105 7 -109 -29 -148 -111c87 -55 538 15 673 22c513 27 1020 108 1530 153c155 9 306 41 460 50c529 29 1052 141 1578 198c189 21 150 46 243 189c37 30 -50 52 -116 29z\"/><g data-rosto=\"\"><g data-parte=\"olho-e\"><path fill=\"#020202\" transform=\"translate(462 417) scale(0.05 -0.05)\" d=\"M590 2201c-187 -43 -334 -268 -394 -606c-64 -353 -32 -786 80 -1121c31 -93 35 -134 14 -134c-5 0 -42 -27 -83 -59c-109 -87 -140 -147 -97 -186c34 -31 72 -23 124 25c287 269 812 354 1195 193c73 -30 107 -25 129 20c29 60 -50 120 -203 157c-27 7 -63 16 -80 21l-30 9l-1 192c0 238 -16 366 -48 378c-11 4 -84 13 -161 20c-190 16 -279 32 -282 50c-3 15 60 87 304 353c59 64 63 71 63 117c0 27 -4 52 -10 55c-5 3 -10 15 -10 26c0 10 -4 27 -9 37c-5 9 -24 51 -42 92c-118 259 -294 398 -459 361z\"/></g><g data-parte=\"olho-d\"><path fill=\"#020202\" transform=\"translate(601 399) scale(0.05 -0.05)\" d=\"M509 2227c-148 -49 -293 -247 -359 -487c-7 -25 -16 -56 -20 -70c-12 -37 -28 -150 -41 -283c-24 -250 31 -642 131 -922c50 -140 52 -125 -34 -207c-83 -80 -94 -110 -56 -148c30 -30 63 -25 115 20c241 209 655 355 907 321c96 -13 131 -24 216 -68c74 -38 95 -40 122 -13c52 52 2 117 -140 178c-21 9 -83 25 -189 48c-19 4 -22 9 -17 32c25 108 13 504 -16 540c-6 7 -34 12 -67 12c-67 0 -389 28 -413 36c-33 10 -34 9 195 288c196 238 191 229 161 302c-80 196 -194 348 -300 400c-60 29 -143 38 -195 21z\"/></g><g data-parte=\"sobrancelha-e\"><path fill=\"#020202\" transform=\"translate(455 294) scale(0.05 -0.05)\" d=\"M705 586c-234 -47 -439 -172 -583 -354c-46 -59 -54 -98 -24 -125c40 -37 72 -23 154 67c176 191 359 284 562 288c45 1 100 -2 123 -6c38 -7 45 -5 69 19c29 29 27 68 -4 91c-44 32 -188 42 -297 20z\"/></g><g data-parte=\"sobrancelha-d\"><path fill=\"#020202\" transform=\"translate(600 269) scale(0.05 -0.05)\" d=\"M395 435c-5 -2 -44 -10 -85 -20c-81 -17 -90 -21 -161 -55c-68 -32 -86 -80 -46 -118c28 -27 46 -27 89 -4c115 63 357 91 493 57c57 -15 69 -19 133 -47c57 -26 139 -79 182 -117c51 -46 76 -50 114 -20c38 30 35 67 -12 111c-110 105 -220 164 -382 204c-48 12 -295 19 -325 9z\"/></g><g data-parte=\"boca\"><path fill=\"#020202\" transform=\"translate(508 477) scale(0.05 -0.05)\" d=\"M2280 1465c-19 -20 -46 -42 -60 -49c-202 -104 -262 -130 -409 -177c-287 -92 -459 -119 -741 -119c-223 0 -418 25 -595 76c-64 18 -70 23 -79 59c-17 72 -63 95 -115 59c-20 -14 -22 -22 -16 -53c25 -129 -6 -214 -117 -323c-72 -71 -80 -94 -48 -123c41 -37 89 -17 168 69c23 25 44 46 46 46c2 0 32 -56 65 -125c71 -145 113 -213 190 -310c237 -299 555 -446 879 -406c94 11 154 24 200 42c186 74 359 225 471 412c44 73 121 230 121 246c0 6 4 19 9 29c34 64 79 283 88 427c3 55 11 103 17 107c6 4 26 -2 44 -12c41 -25 64 -25 85 -2c25 28 21 65 -10 94c-88 80 -139 88 -193 33zm-76 -224c8 -13 -11 -149 -34 -247c-19 -76 -29 -110 -60 -189c-19 -50 -96 -195 -130 -245c-48 -69 -149 -172 -164 -167c-6 2 -14 37 -18 78c-3 41 -11 121 -17 179c-41 409 -41 413 -24 432c9 10 24 18 34 18c10 0 28 4 41 9c13 5 50 19 83 31c87 32 131 50 215 89c50 23 66 25 74 12zm-1694 -180c92 -23 196 -40 305 -52c66 -7 125 -16 131 -21c6 -4 14 -41 17 -81c5 -65 17 -178 47 -438c11 -94 13 -179 4 -179c-12 0 -102 54 -154 92c-164 120 -329 357 -419 601c-11 32 -21 67 -21 79c0 22 -5 22 90 -1zm1114 -38c3 -16 11 -82 16 -148c6 -66 15 -163 20 -215c5 -52 14 -147 20 -210c6 -63 12 -120 14 -125c9 -27 -42 -56 -169 -96c-59 -19 -290 -17 -337 3l-36 16l-7 79c-3 43 -13 130 -21 193c-21 174 -44 398 -44 435l0 33l88 6c107 7 254 25 347 42c101 18 103 18 109 -13z\"/></g><g data-parte=\"queixo\"><path fill=\"#020202\" transform=\"translate(549 497) scale(0.05 -0.05)\" d=\"M1070 414c-135 -139 -280 -199 -480 -199c-139 0 -208 18 -358 93c-89 44 -94 46 -120 31c-36 -19 -41 -63 -12 -94c20 -22 151 -91 215 -114c123 -43 306 -54 440 -27c168 35 260 84 373 197c71 71 81 96 57 133c-27 41 -63 34 -115 -20z\"/></g></g></g>"
};
(() => {
  'use strict';
  const {sin,cos,PI,min,max}=Math, rad=PI/180;
  const piso=930, meio=508, caixa=[-142,-245,1300,1220];
  const tinta='#020202', papel='#eaeaea';
  const num=x=>+x.toFixed(3);
  const lerp=(x,y,t)=>x+(y-x)*t;
  const limitar=x=>max(0,min(1,x));
  const nomes={comemorando:'comemorar',maleta:'acenar',apresenta:'apontar',joinha:'joinha',lupa:'investigar'};
  const modelos={};
  function criar(pai,tag,atributos={}) {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [chave,v] of Object.entries(atributos))el.setAttribute(chave,v);
    pai.append(el);
    return el;
  }
  const d=(el,traco)=>el.setAttribute('d',traco);
  const tr=(el,valor)=>el.setAttribute('transform',valor);
  const caminho=(pai,attrs={})=>criar(pai,'path',attrs);
  function curva(chaves,t){
    const n=chaves.length;
    if(t<=chaves[0][0])return chaves[0][1];
    if(t>=chaves[n-1][0])return chaves[n-1][1];
    const taxa=i=>(chaves[i+1][1]-chaves[i][1])/(chaves[i+1][0]-chaves[i][0]);
    const tang=i=>{
      if(!i||i===n-1)return 0;
      const a=taxa(i-1),b=taxa(i);
      return a*b<=0?0:2*a*b/(a+b);
    };
    let i=0;
    while(chaves[i+1][0]<t)i++;
    const [a,v]=chaves[i],[b,w]=chaves[i+1],h=b-a,u=(t-a)/h;
    return lerp(v,w,u*u*(3-2*u))+h*u*(1-u)*((1-u)*tang(i)-u*tang(i+1));
  }
  function prepararTraco(p,medir,eixo='y') {
    const {a,d:vertical,e,f}=p.transform.baseVal.consolidate().matrix;
    const partes=p.getAttribute('d').match(/[a-z]|-?(?:\d+\.)?\d+/ig);
    let i=0,x=0,y=0,x0=0,y0=0,cmd,contorno=-1;
    const pontos=[],texto=[];
    while(i<partes.length){
      if(/^[a-z]$/i.test(partes[i]))cmd=partes[i++];
      if(cmd==='z'){texto.push('Z');x=x0;y=y0;continue}
      if(!['M','m','c','l'].includes(cmd))throw Error('Traço desconhecido '+cmd);
      const abs=cmd==='M',tipo=cmd.toUpperCase();
      if(tipo==='M')contorno++;
      texto.push(tipo);
      let px,py;
      for(let j=0;j<(cmd==='c'?3:1);j++){
        px=(abs?e:x)+Number(partes[i++])*a;
        py=(abs?f:y)+Number(partes[i++])*vertical;
        texto.push(num(px),' ',num(py),' ');
        const deslocar=medir(px,py,contorno);
        if(deslocar)pontos.push(eixo==='x'?[texto.length-4,px,deslocar]:[texto.length-2,py,deslocar]);
      }
      x=px;y=py;
      if(tipo==='M'){x0=x;y0=y;cmd='l'}
    }
    p.removeAttribute('transform');
    d(p,texto.join(''));
    return pose=>{
      for(const [i,base,deslocar] of pontos)texto[i]=num(base+deslocar(pose));
      d(p,texto.join(''));
    };
  }
  function prepararPaginas(livro) {
    const linhas=[...livro.querySelectorAll('path')].filter(p=>!p.closest('[data-rosto]')).map(p=>
      prepararTraco(p,(x,y)=>{
        const dist=265-.18*(x-356)-y;
        const peso=limitar((x-260)/360)*limitar((dist+6)/54);
        return peso>0 ? abertura=>-abertura*peso : null;
      }));
    return abertura=>{for(const atualizar of linhas)atualizar(abertura)};
  }
  function prepararExpressao(livro,boca,queixo,id){
    const olhos=['e','d'].map((lado,i)=>{
      const traco=livro.querySelector('[data-parte=olho-'+lado+'] path');
      const centro=i?642:504,base=i?375:394;
      const palpebra=caminho(traco.parentNode,{fill:'none',stroke:tinta,'stroke-width':7.4});
      const retrair=prepararTraco(traco,(x,y)=>{
        const u=(x-centro)/33;
        const borda=base-5.5*u+10*u*u;
        const fechar=borda-y;
        return pose=>(1-pose.abertura)*(fechar-16)+pose.arco*(u*u-1)+pose.foco;
      });
      return pose=>{
        if(pose.piscada){
          const aperto=max(0,(i?1:-1)*pose.piscada);
          pose={...pose,abertura:pose.abertura*(1-aperto),arco:lerp(pose.arco,13,aperto)};
        }
        retrair(pose);
        traco.setAttribute('opacity',suave(limitar(pose.abertura*12)));
        const nivel=base+10-16*(1-pose.abertura)+pose.foco;
        d(palpebra,'M'+[centro-33,nivel+5.5]+' Q'+[centro,nivel-20-2*pose.arco,centro+33,nivel-5.5]);
        palpebra.setAttribute('opacity',suave(limitar(3*(1-pose.abertura))));
      };
    });
    if(id==='apresenta'||id==='lupa'){
      boca.replaceChildren();
      queixo.replaceChildren();
      const labio=caminho(boca,{d:'M518 432 Q528 428 527 417 M527 426 C548 449 599 447 618 416',
        fill:'none',stroke:tinta,'stroke-width':7.3});
      return pose=>{
        for(const ajustar of olhos)ajustar(pose);
        const {sorriso:s,canto}=pose;
        const x=527-5*s,y=426-5*s+canto;
        d(labio,'M'+[x-9,y+6]+' Q'+[x+1,y+2,x,y-9]+
          ' M'+[x,y]+' C'+[x+21,449+18*s,599,447+17*s,618+6*s,416-7*s-canto]);
      };
    }
    const sorriso=prepararTraco(boca.querySelector('path'),(x,y,contorno)=>{
      const u=(x-573)/50;
      const topo=424-6*u-12*u*u;
      const altura=max(0,y-topo);
      return pose=>altura*pose.sorriso+(contorno?-.58*max(0,altura-3):.74*altura)*pose.riso;
    });
    const lingua=caminho(boca,{fill:'#959595',stroke:'none',
      d:'M555 -2 C559 -22 591 -24 601 -8 Q582 5 555 -2Z'});
    return pose=>{
      for(const ajustar of olhos)ajustar(pose);
      sorriso(pose);
      const queda=48*(pose.sorriso+.74*pose.riso);
      const largura=1+.085*pose.riso+.12*pose.sorriso;
      tr(boca,'translate(573 418) scale('+[largura,1]+') translate(-573 -418)');
      tr(queixo,'translate(0 '+queda+')');
      const ponta=suave(limitar((pose.riso-.16)/.84));
      tr(lingua,'translate(578 '+(465+queda)+') scale('+[Math.sqrt(ponta),ponta]+') translate(-578 0)');
    };
  }
  const esq=-60,dir=142,raio=18,y=-3.5;
  const suave=t=>t*t*(3-2*t);
  function apoioDoTenis(angulo){
    const c=cos(angulo*rad),r=sin(angulo*rad);
    const extremo=r>=0?dir-raio:esq+raio;
    const t=Math.abs(r)/(c+Math.abs(r));
    const px=extremo+Math.sign(r)*raio*(2*t-t*t),py=y-raio*t*t;
    return {c,r,dx:extremo-(px*c-py*r),dy:px*r+py*c-y};
  }
  const voos={
    comemorando:{fim:12,trilha:[
      [5,34,106],[6,31,170],[7,24,215],[8,21,237],[9,23,230],[10,20,163],[11,7,75]]},
    joinha:{fim:10,trilha:[
      [5,17,51],[6,24,79],[7,28,89],[8,21,65],[9,9,23]]}
  };
  function posicionarPe(pe,s,id,t,f,impulso){
    const {c,r,dx,dy}=apoioDoTenis(pe.angulo);
    const voo=voos[id];
    const tornozelo=-143;
    let deslocamento=dx,altura=0;
    if(impulso){
      const saida=apoioDoTenis(impulso.angulo);
      const inicial=-143;
      const inicialX=saida.dx-saida.r*inicial;
      const inicialY=saida.dy-(saida.c-1)*inicial;
      const apoioDireito=id==='joinha'&&s===1;
      const lateral=f*(apoioDireito ? .47 : 1),vertical=f*(apoioDireito ? .87 : 1);
      const trilha=[[3,0,0],[4,inicialX,inicialY],
        ...voo.trilha.map(([q,x,h])=>[q,x*lateral,h*vertical]),[voo.fim,0,0]];
      const canal=i=>curva(trilha.map(p=>[p[0],p[i]]),t);
      const balanco=pe.balanco||0;
      const subida=canal(2)+s*balanco;
      deslocamento=canal(1)+s*balanco*.35+r*tornozelo;
      altura=max(0,subida-dy+(c-1)*tornozelo);
    }
    return {...pe,x:pe.x+s*deslocamento,altura,tornozelo};
  }
  function prepararTenis(raiz,s,passo=false){
    raiz.replaceChildren();
    const base=caminho(raiz,{fill:tinta});
    const arte=criar(raiz,'g',{stroke:tinta,'stroke-width':7,fill:papel});
    const cima=caminho(arte);
    const sola=caminho(arte,{fill:'#cecece','data-sola':''});
    const fundo=caminho(arte,{'stroke-width':5.5});
    const frisos=[11,78].map(x=>[x,caminho(arte,{fill:'none','stroke-width':5})]);
    const cano=caminho(arte,{fill:'none'});
    const encaixe=passo?null:caminho(arte,{fill:tinta,'stroke-width':2});
    const chao='M'+[esq,y-raio]+' Q'+[esq,y,esq+raio,y]+' H'+(dir-raio)+
      ' Q'+[dir,y,dir,y-raio];
    return ({x,altura,angulo,pressao,tornozelo})=>{
      const {c,r,dy}=apoioDoTenis(angulo);
      const z=suave(limitar(-r/sin(36*rad)));
      const vinco=pressao*7;
      const solaY=-34-z*22;
      const bota='M-52 -20 C'+[-57,-54,-54,-78,-43,-95]+
        ' C'+[-65,-112,-54,-143,-26,-145]+
        ' Q'+[1,-150,29,-142]+
        ' C'+[49,-137,55,-120,47,-105]+
        ' C'+[91,-125,145,-93,134,-31]+' L126 -13 H-44 Z';
      const banda=chao+' Q'+[dir,solaY-9,133,solaY-4]+
        ' C'+[99,solaY+11,7,solaY+10,-52,solaY-5]+
        ' Q'+[esq,solaY-7,esq,y-raio]+'Z';
      d(base,bota+' '+banda);
      d(cima,bota);
      d(sola,banda);
      d(cano,'M-43 -95 q6 '+(6+vinco)+' 16 '+(8+vinco)+' M47 -105 q-20 '+(8+vinco)+' -29 23 M'+
        [6,-94+vinco]+' q10 -10 28 -12');
      if(encaixe)d(encaixe,'M-22 -145 q21 -7 43 1 l2 10 c3 14 -47 14 -46 1Z');
      const u=.82*Math.sqrt(z),borda=raio*(2*u-u*u),recuo=raio*u*u;
      const inicio=esq+raio,fim=dir-raio,topo=y-24*z;
      d(fundo,'M'+[inicio-borda,y-recuo]+' Q'+[inicio-raio*u,y,inicio,y]+
        ' H'+fim+' Q'+[fim+raio*u,y,fim+borda,y-recuo]+
        ' C'+[fim+borda,topo-6*z,inicio-borda,topo-6*z,inicio-borda,y-recuo]+'Z');
      frisos.forEach(([u,f])=>{
        d(f,'M'+[u,y]+' Q'+[u+z,y-11*z,u+5*z,topo]);
      });
      const oy=piso-altura-dy;
      tr(raiz,'translate('+[num(x),num(oy)]+') scale('+s+' 1) rotate('+angulo+')');
      return [x-s*r*tornozelo,oy+c*tornozelo];
    };
  }
  const salto={
    y:[0,19,59,-27,-124,-184,-214,-224,-224,-190,-111,5,60,-6,0],
    altura:[1,.981,.891,1.057,1.067,1.026,1.002,.993,.993,1.009,1.049,.982,.881,1.012,1],
    inclina:[0,1.1,3.5,1.8,-1.6,-3.6,-3.1,-1.4,-1.4,.8,2.5,1.9,-2.6,.55,0],
    paginas:[0,2,-8,-14,-11,5,22,30,30,28,21,16,-14,3,0],
    olho:[1,.68,0,.64,1,1,.63,0,0,.32,.94,.72,.02,.82,1],
    foco:[0,4,5,-3,-6,-5,-3,0,0,2,6,6,4,-2,0],
    arco:[0,-2,-6,-2,0,0,5,17,17,9,0,-1,-4,1,0],
    sobrancelha:[0,12,39,12,-7,-12,-4,16,16,9,0,10,34,-4,0],
    giroSobrancelha:[0,-6,-16,-5,4,8,10,12,12,8,2,-3,-9,5,0],
    olhar:[0,.16,.11,-.05,-.22,-.21,-.12,0,0,.06,.25,.18,.04,-.04,0],
    sorriso:[0,-.11,-.38,-.16,.02,.05,.05,.05,.05,.04,.02,0,-.16,.04,0],
    riso:[0,0,0,.09,.36,.64,.89,1,1,.97,.82,.58,.25,.09,0],
    abertura:[.2,.31,.47,.33,.04,.18,.6,1,1,.8,.43,.12,.035,.14,.2],
    leque:[0,-.04,-.1,-.06,.08,.13,.04,0,0,.02,.06,.1,.06,-.05,0],
    ponta:[0,0,0,12,19,4,-15,-28,-25,-11,0,0,0,0,0],
    pressao:[0,.34,.91,-.14,-.29,-.1,.08,.18,.13,-.09,-.19,.46,1,-.13,0]
  };
  const amostras=Object.fromEntries(Object.entries(salto).map(([nome,vetor])=>
    [nome,vetor.map((valor,i)=>[i+1,valor])]));
  function pulo(t,f){
    const ler=(nome,atraso=0)=>{
      const vetor=amostras[nome];
      return lerp(vetor[0][1],curva(vetor,t-atraso*Math.sin((t-1)*PI/14)),f);
    };
    const gesto={y:ler('y'),sy:ler('altura'),r:ler('inclina'),folhas:ler('paginas'),
      abertura:ler('olho'),elevacao:ler('sobrancelha'),olhar:ler('olhar'),
      foco:ler('foco'),arco:ler('arco'),giroSobrancelha:ler('giroSobrancelha'),
      sorriso:ler('sorriso'),riso:ler('riso')};
    for(const s of [-1,1]){
      const balanço=curva([[1,0],[4,0],[5,2],[6,10],[7,15],[8,9],[9,-8],[10,-13],[11,0],[15,0]],t)*f;
      gesto[s]={
        dedos:ler('abertura'),leque:ler('leque'),
        pe:{x:meio+s*139,balanco:balanço,angulo:ler('ponta')+s*.37*balanço,
            pressao:ler('pressao')*(s>0?.95:1)}
      };
    }
    return gesto;
  }
  const par=(e,d)=>Object.freeze({E:Object.freeze(e),D:Object.freeze(d)});
  const quadris=par([491,677],[609,657]);
  const ombros=par([337,425],[706,404]);
  const encaixe=s=>s<0?quadris.E:quadris.D;
  const quadrilNaCapa=(ponto,s)=>ponto(...encaixe(s));
  function torso(el,pose){
    const sy=pose.sy,sx=1/Math.sqrt(sy),a=pose.r*rad;
    const base=662,px=meio+(pose.x||0),py=base+pose.y;
    const xx=cos(a)*sx,xy=-sin(a)*sy,yx=sin(a)*sx,yy=cos(a)*sy;
    const tx=px-xx*meio-xy*base,ty=py-yx*meio-yy*base;
    if(el)tr(el,'translate('+[px,py]+') rotate('+pose.r+') scale('+[sx,sy]+') translate('+[-meio,-base]+')');
    return (x,y)=>[xx*x+xy*y+tx,yx*x+yy*y+ty];
  }
  const hasteLupa=171.36;
  function deslocamentoDaPega(x,raio,angulo){
    const a=angulo*rad;
    const relevo=.54*raio*max(0,1-(x/raio)**2);
    return x*(Math.hypot(cos(a),.74*sin(a))-1)+relevo*sin(a);
  }
  function acessorio(tipo,el,svg){
    if(tipo==='lupa'){
      const luva=[...el.luvaE.querySelectorAll('path')].map(p=>prepararTraco(p,(x,y)=>{
        const peso=suave(limitar((y-601)/55));
        return peso?angulo=>peso*deslocamentoDaPega(x-182,98,angulo):null;
      },'x'));
      const id=el.livro.id+'-vidro';
      const mascara=criar(svg.querySelector('defs'),'clipPath',{id});
      const circulo=criar(mascara,'circle',{r:82});
      const vidro=criar(svg,'g',{'clip-path':'url(#'+id+')'});
      const aumento=criar(vidro,'use',{href:'#'+el.livro.id});
      const brilho=caminho(vidro,{d:'M-64 -29 Q-48 -61 -20 -65',stroke:'#fafafa','stroke-width':7,fill:'none'});
      return ([x,y],a,{foco=0,pega=0})=>{
        for(const atualizar of luva)atualizar(pega);
        const r=a*rad;
        const cx=x+hasteLupa*sin(r),cy=y-hasteLupa*cos(r);
        tr(el.luvaE,'translate('+[x,y]+') rotate('+a+') scale(.72) translate(-182 -673)');
        circulo.setAttribute('cx',cx);circulo.setAttribute('cy',cy);
        tr(aumento,'translate('+[cx,cy]+') scale(1.32) translate('+[-cx-13*foco,-cy]+')');
        tr(brilho,'translate('+[cx,cy]+') rotate('+a+')');
      };
    }
    if(tipo!=='maleta'&&tipo!=='apresenta')return null;
    const bolsa=tipo==='maleta';
    const elemento=el.objeto;
    let atualizarPega;
    const borda=bolsa?'M-94 11H-68V-33Q-68 -62 -40 -62H40Q68 -62 68 -33V11H94Q110 11 110 27V145Q110 158 94 158H-94Q-110 158 -110 145V27Q-110 11 -94 11Z':
      'M-84 -226H61L89 -206V92H-62L-84 66Z';
    caminho(elemento,{d:borda,fill:tinta});
    const material=criar(elemento,'g',{stroke:tinta,'stroke-width':7,fill:papel});
    if(bolsa){
      caminho(material,{d:'M-56 13V-30Q-56 -46 -36 -46H36Q56 -46 56 -30V13Z',fill:'#959595'});
      criar(material,'rect',{x:-108,y:10,width:215,height:147,rx:14,fill:'#959595'});
      caminho(material,{d:'M-108 66Q-108 78 -95 78H82Q94 78 94 66V19 M94 66V151',fill:'none'});
      for(const x of [-57,39])criar(material,'rect',{x,y:65,width:18,height:28,rx:2});
    }else{
      caminho(material,{d:borda,fill:'#959595'});
      caminho(material,{d:'M-78 69L-63 84H74V-212M-84 -226H58V68H-84Z',fill:'#fafafa'});
      caminho(material,{d:'M-84 -226H58V68H-84Z M-48 -205Q-48 -184 -66 -184V28Q-48 28 -48 48H23Q23 28 40 28V-184Q23 -184 23 -205Z',fill:'#cecece','fill-rule':'evenodd'});
      caminho(material,{d:'M-91 -104H60L92 -83V-31L59 -51H-91Z',fill:'#fafafa'});
      const fundo=caminho(el.luvaD,{fill:papel});
      const luva=criar(el.luvaD,'g',{stroke:tinta,'stroke-width':7,fill:'none'});
      const linha=caminho(luva);
      atualizarPega=angulo=>{
        const pt=(x,y)=>[num(x+deslocamentoDaPega(x+14,55,angulo)),y];
        const forma='M'+pt(-16,-66)+' C'+[pt(23,-67),pt(45,-42),pt(34,-17)]+
          ' Q'+[pt(43,5),pt(24,24)]+' C'+[pt(22,49),pt(-6,62),pt(-40,49)]+
          ' C'+[pt(-60,42),pt(-67,19),pt(-58,6)]+' Q'+[pt(-75,-9),pt(-55,-32)]+
          ' Q'+[pt(-59,-67),pt(-16,-66)]+'Z';
        d(fundo,forma);
        d(linha,forma+' M'+pt(-55,-32)+' C'+[pt(-39,-47),pt(-4,-40),pt(9,-21)]+
          ' M'+pt(-58,6)+' C'+[pt(-45,-13),pt(-14,-11),pt(-3,7)]+
          ' M'+pt(-56,12)+' Q'+[pt(-46,33),pt(-21,31)]);
      };
    }
    return ([x,y],a,{pega=0})=>{
      const pos='translate('+[x,y]+') rotate('+a+')';
      tr(elemento,pos+' translate('+(bolsa?'0 136':'-72 60')+')');
      if(!bolsa){tr(el.luvaD,pos);atualizarPega(pega)}
    };
  }
  function preparar(el,svg,id){
    const boca=el.livro.querySelector('[data-parte=boca]');
    const queixo=el.livro.querySelector('[data-parte=queixo]');
    const maos=MovimentosLedgr.montarLuvas?.(el,id);
    const luvas=maos?null:ComemoracaoLedgr.prepararLuvas(el,true);
    if(id==='lupa')el.luvaE.innerHTML=Raiz.partesLedgr.lupa.lupa;
    const expressao=prepararExpressao(el.livro,boca,queixo,id);
    let personagem;
    if(id==='caminhando'){
      personagem=criar(svg,'g',{id:'personagem'});
      personagem.append(...svg.querySelectorAll(':scope > use'));
      const frente=personagem.querySelector('use[stroke="#020202"][href="#'+el.pernaE.id+'"]');
      const filete=frente.cloneNode(false);
      filete.setAttribute('stroke',papel);
      filete.setAttribute('stroke-width',MecanicaLedgr.tubo+8);
      filete.setAttribute('stroke-linecap','butt');
      personagem.querySelector('use[stroke="#020202"][href="#'+el.tenisE.id+'"]').before(filete);
    }
    return {el,personagem,expressao,objeto:acessorio(id,el,svg),id,atualizarPaginas:prepararPaginas(el.livro),
      tenis:{E:prepararTenis(el.tenisE,personagem?1:-1,!!personagem),D:prepararTenis(el.tenisD,1,!!personagem)},
      luvas,maos};
  }
  const trilhas={
    joinha:{
      D:[[4,151],[5,141],[6,111],[7,77],[8,54],[10,61],[11,65],[13,77],[16,72],
         [20,74],[23,73],[24,78],[26,120],[28,156],[30,151]],
      E:[[4,151],[5,119],[6,86],[7,81],[9,89],[10,92],[11,105],[12,137],[13,171],
         [14,203],[15,220],[17,214],[22,216],[24,207],[27,146],[30,151]]},
    maleta:{
      D:[[4,151],[5,114],[6,65],[7,22],[8,30],[9.2,52],[11.4,14],[13.4,46],[15.4,20],
         [18,61],[21,25],[23,32],[26,31],[29,32],[30,36],[31,54],[32,92],[33,135],[34.3,156],[36,151]],
      E:[[4,179],[7,172],[9,174],[12,180],[15,175],[18,178],[22,186],[25,179],[29,181],[34,176],[36,179]]},
    apresenta:{
      E:[[4,151],[5,123],[6,89],[7,55],[8,21],[9,-13],[10,-35],[11,-11],[12,23],[13,57],
         [14,90],[16,83],[19,85],[22,84],[23,82],[26,123],[28,155],[30,151]],
      D:[[4,106],[8,113],[12,101],[15,108],[22,104],[26,111],[30,106]]},
    comemorando:{
      D:[[4,151],[5,124],[6,90],[7,56],[8,22],[9,23],[10,29],[11,37],[12,60],[13,95],[14,130],[15,151]],
      E:[[4,151],[5,119],[6,85],[7,51],[8,19],[9,20],[10,26],[11,34],[12,56],[13,91],[14,126],[15,151]]},
    lupa:{
      E:[[4,330],[6,337],[10,303],[13,272],[15.5,242],[17,235],[19,240],[23,239],[24,240],
         [26,254],[29,304],[32,334],[36,330]],
      D:[[4,151],[6,147],[12,221],[14,217],[21,219],[28,207],[33,147],[36,151]]}
  };
  function cadeia(id,s,t,f,inercia=0){
    const {limite,braco,massa}=MecanicaLedgr;
    const lado=s<0?'E':'D',chaves=trilhas[id][lado],base=chaves[0][1];
    const lente=id==='lupa'&&s<0;
    const ler=k=>(curva(chaves,t+k)-base)*f;
    const elos=[ler(3),ler(2),ler(1),ler(0)];
    const [ombro,cotovelo,pulso,mao]=elos;
    const carga=inercia*(id==='joinha'?.72:1);
    const preparo=curva([[1,0],[2,11],[3,19],[4.6,0]],t)*f;
    const impulso=.125*ombro+.10*cotovelo+.045*pulso+preparo+29*carga;
    const saida=lente?130+limite(-.31*ombro-.12*cotovelo,-33,35):
      98+37*Math.tanh(impulso/37);
    const janela=suave(limitar(chaves.at(-1)[0]-t));
    const velocidade=(.54*(pulso-mao)+.46*(mao-ler(-1)))*janela;
    const guia=base+mao;
    const pega=lente?limite(-22-.54*mao,-22,22):0;
    const desvioAlvo=lente?limite(pega+.45*velocidade,-23,23):
      12*Math.tanh((velocidade+31*carga)/30);
    const final=guia+desvioAlvo;
    const angulo=a=>s*a-90;
    const local=braco([0,0],angulo(saida),angulo(final));
    const desvio=s*(guia-final);
    const orientacao=local.tangente+desvio;
    const palma=lente?118:id==='apresenta'&&s>0?104:id==='maleta'&&s<0?136:162;
    return {elos,saida,final,desvio,guia,orientacao,
      centro:massa(local,orientacao,palma),pulso:local.fim};
  }
  function cano(pe,s){
    const {c,r,dy}=apoioDoTenis(pe.angulo);
    return [pe.x-s*r*pe.tornozelo,piso-pe.altura-dy+c*pe.tornozelo];
  }
  const extensoes={
    maleta:[1,[[1,0],[3,0],[6,11],[9,5],[15,9],[18,0],[21,10],[30,6],[34,0]]],
    apresenta:[-1,[[1,0],[10,0],[13,19],[16,16],[22,15],[27,0]]],
    joinha:[1,[[1,0],[4,0],[7,12],[10,5],[14,10],[23,8],[28,0]]],
    lupa:[-1,[[1,0],[4,10],[8,6],[14,0],[26,0],[32,8],[36,0]]]
  };
  function avancoDoOmbro(id,t,f,pose){
    if(!extensoes[id])return 0;
    const [s,trilha]=extensoes[id];
    const [x,y]=pose[s].braco.pulso;
    const pedido=x+s*f*curva(trilha,t);
    const alcance=Math.sqrt(max(0,MecanicaLedgr.L**2-y*y));
    return s*max(0,s*pedido-alcance);
  }
  function equilibrar(id,t,f,pose,impulso,inercia){
    const {P}=MecanicaLedgr;
    let momento=0;
    for(const s of [-1,1]){
      const p=pose[s],a=cadeia(id,s,t,f,inercia);
      momento+=(a.centro-cadeia(id,s,1,0).centro)/2;
      p.braco=a;
      p.giro=(a.saida+a.final)/2;
      p.pulso=s*(a.orientacao+90);
      if(id==='maleta'&&s<0)p.objeto=180-a.guia;
      if(id==='apresenta'&&s>0)p.objeto=a.guia-90;
      if(id==='lupa'&&s<0)p.objeto=270-a.guia;
    }
    pose.momento=momento;
    pose.contrapeso=-momento*.052;
    pose.r+=pose.contrapeso;
    pose.x=(pose.x||0)+avancoDoOmbro(id,t,f,pose)-momento*.10;
    const ponto=torso(null,pose);
    const voo=voos[id];
    const livre=voo?suave(limitar(min(t-4,voo.fim-t))):0;
    let elevar=7;
    for(const s of [-1,1]){
      const p=pose[s];
      p.pe.x=s<0?429:643;
      p.pe.pressao-=s*momento*.005;
      p.pe=posicionarPe(p.pe,s,id,t,f,impulso?.[s].pe);
      const [x,y]=cano(p.pe,s),[hx,hy]=quadrilNaCapa(ponto,s);
      const maximo=Math.sqrt(Math.max(0,P*P-(x-hx)**2));
      const folga=hy+maximo-y;
      if(p.pe.altura>0){
        p.pe.altura+=livre*max(0,7-folga);
        elevar=min(elevar,folga+livre*max(0,7-folga));
      }else elevar=min(elevar,folga);
    }
    pose.y-=elevar;
    return pose;
  }
  function desenhar(m,pose,ligar,mover,t,forca){
    const {el,atualizarPaginas,tenis,luvas}=m;
    const ponto=torso(el.livro,pose);
    atualizarPaginas(pose.folhas);
    m.expressao(pose);
    for(const s of [-1,1]){
      const e=s<0,id=e?'E':'D',p=pose[s];
      const quadril=quadrilNaCapa(ponto,s);
      const tornozelo=tenis[id](p.pe);
      const {arco,braco,P}=MecanicaLedgr;
      const perna=p.perna??arco(quadril,tornozelo,P,s).caminho;
      d(el['perna'+id],perna);
      const ombro=ponto(...ombros[id]);
      const curvaB=braco(ombro,s*p.braco.saida-90,s*p.braco.final-90,pose.medidas?.braco);
      const pulso=curvaB.fim;
      d(el['braco'+id],curvaB.caminho);
      const x=e?235:786,y=e?300:303;
      if(m.maos)m.maos(id,pulso,p,t,forca);
      else{
        mover('luva'+id,x,y,pulso[0]-x,pulso[1]-y,s*(p.pulso-24));
        luvas(id,p.dedos,p.leque,p.sinal,p.extensao);
      }
      if(p.objeto!=null)m.objeto(pulso,p.objeto,p);
    }
    return {abertura:1,elevacao:pose.elevacao,assimetria:pose.assimetria,
      giroSobrancelha:pose.giroSobrancelha,olhar:pose.olhar};
  }
  function registrar(id,total,acao,etapas=[]){
    function calcular(t,forca=1){
      const pose=acao(t,forca);
      const impulso=t>4 && t<voos[id]?.fim && forca>0 ? acao(4,forca) : null;
      let inercia=0;
      if(voos[id] && t>3 && t<voos[id].fim+3){
        const altura=p=>p.y+248*(1-p.sy);
        const v=(altura(acao(t+.35,forca))-altura(acao(t-1.35,forca)))/1.7;
        const janela=suave(limitar(t-3))*suave(limitar((voos[id].fim+2.4-t)/2.4));
        inercia=-Math.tanh(v/82)*janela;
      }
      return equilibrar(id,t,forca,pose,impulso,inercia);
    }
    modelos[id]=modeloComum(id,total,calcular,etapas);
  }
  function modeloComum(id,total,calcular,etapas=[]){
    const pecas={livro:pecasComemoracao.livro,tenisE:'<g/>',tenisD:'<g/>',luvaE:'<g/>',luvaD:'<g/>'};
    const objeto=id==='maleta'||id==='apresenta';
    if(objeto)pecas.objeto='<g/>';
    return {id:nomes[id],caixa,borda:14.2,pecas,total,calcular,
      preparar:(el,svg)=>preparar(el,svg,id),
      fase:n=>etapas.find(([fim])=>n<=fim)?.[1]||'Repouso',
      get camadas(){
        const {tubo}=MecanicaLedgr;
        if(id==='caminhando')return {bracoD:tubo,luvaD:0,livro:0,tenisD:0,pernaD:tubo,
          tenisE:0,pernaE:tubo,bracoE:tubo,luvaE:0};
        return {bracoD:tubo,livro:0,pernaE:tubo,pernaD:tubo,tenisE:0,tenisD:0,
          bracoE:tubo,...(objeto?{objeto:0}:{}),luvaE:0,luvaD:0};
      },
      animar({q,forca,mecanismo,mover,ligar,opcoes}){
        const t=mecanismo.personagem?1+q*12/30:min(total,1+q*12/30);
        const pose=calcular(t,forca,opcoes.ajustes);
        if(mecanismo.personagem){
          const x=pose.deslocamento||0;
          if(esquerda(opcoes.direcao))tr(mecanismo.personagem,'translate('+(2*meio-x)+' 0) scale(-1 1)');
          else if(pose.deslocamento!=null)tr(mecanismo.personagem,'translate('+x+' 0)');
          else mecanismo.personagem.removeAttribute('transform');
        }
        return desenhar(mecanismo,pose,ligar,mover,t,forca);
      }};
  }
  registrar('comemorando',15,pulo);
  const esquerda=d=>d==='esquerda'||d<0;
  const avanco=37;
  function passo(q,s,ajuste){
    const f=(q+(s<0?6:0))%12,base=encaixe(s)[0]-(s>0?7:0);
    const angulo=curva([[-.65,-24],[0,-14],[1.25,0],[4.3,0],[5.3,s>0?5.7:3.7],[6,s>0?12:10],[6.5,s>0?14.5:12.75],
      [7.2,14.5],[8,13],[8.9,0],[10.65,-25],[11.35,-24],[12,-14],[13.25,0]],f)+ajuste;
    const a=apoioDoTenis(angulo);
    const voo=f>6.5;
    let x=base+(3-f)*avanco+a.dx,altura=0;
    if(voo){
      const apoio=giro=>apoioDoTenis(giro+ajuste);
      const borda=(f,a)=>(3-f)*avanco+a.dx+143*a.r;
      const dx=curva([[6.2,-88],[6.5,borda(6.5,apoio(s>0?14.5:12.75))],[7.1,s>0?-88:-94],[7.82,-74],[8.9,3],[10.25,98],
        [10.85,108],[11.37,s<0?101:95],[12,borda(0,apoio(-14))],[12.4,72]],f);
      x=base+dx-143*a.r;
      altura=curva([[6.5,0],[7.4,5],[8.25,15],[9.45,25],[10.75,s<0?38.8:40],[11.4,s<0?27:23],[12,0]],f);
    }
    const pressao=curva([[0,.3],[1,1],[5,.6],[7,0],[11,0],[12,.3]],f);
    const perfil=curva([[0,.62],[1,.78],[3,.44],[5,.81],[6.5,1],[8.4,1],
      [9.2,.86],[10.8,.42],[12,.62]],f);
    return {x,altura,angulo,pressao,tornozelo:-143,perfil};
  }
  function passada(n,ajustes,fator){
    const {limite,braco,massa}=MecanicaLedgr;
    const q=(n-1)%12,onda=k=>cos(PI*(q+2.4-k)/6);
    const pose={sy:1,folhas:2*onda(2),sorriso:0,riso:0,foco:0,arco:0,
      abertura:curva([[1,1],[15.4,1],[16.2,0],[17.4,1],[49,1]],n),
      elevacao:1.5*onda(2),olhar:.24,assimetria:0,giroSobrancelha:0};
    let carga=0;
    for(const s of [-1,1]){
      const lado=s<0?'e':'d',ajuste=id=>(ajustes[id+'-'+lado]||0)*fator;
      const elos=[0,1,2,3].map(k=>(s>0?26:66)*onda(k));
      const giro=s*ajuste('braco'),saida=118+.20*elos[0]+.098*elos[1]+giro;
      const repouso=s>0?165:196,final=repouso+elos[2]+giro;
      const guia=final+.31*(elos[3]-elos[2])+s*limite(ajuste('luva'),-3,3);
      const centro=(a,b,c)=>massa(braco([0,0],s*a-90,s*b-90),s*c-90,162);
      carga+=centro(saida,final,guia)-centro(118,repouso,repouso);
      const pe=passo(q,s,ajuste('tenis'));
      pe.x+=143*sin(ajuste('perna')*rad);
      pose[s]={pe,braco:{saida,final,guia,elos},pulso:guia,
        dedos:.92+.06*s*onda(3),giro:12*s*onda(3)};
    }
    pose.momento=carga/2;
    pose.contrapeso=-pose.momento*.052;
    pose.x=5+5*onda(3)-pose.momento*.018+2.7*curva([[5,0],[6,1],[7,0]],q);
    pose.r=9.4+1.6*sin((q+.6)*PI/6)-1.2*cos(PI*q/3)+pose.contrapeso*.24+(ajustes.livro||0)*fator;
    const t=q%6;
    pose.y=curva([[0,-11],[.8,-5],[2.6,-23],[3.7,-28],[5,-19],[6,-11]],t);
    return assentar(pose);
  }
  function assentar(pose){
    const P=pose.medidas?.perna??MecanicaLedgr.P;
    const ponto=torso(null,pose);
    let ceder=0;
    const pernas=[];
    for(const s of [-1,1]){
      const pe=pose[s].pe,[x,y]=cano(pe,1);
      const [hx,hy]=quadrilNaCapa(ponto,s);
      const horizontal=(x-hx)**2;
      if(horizontal>=(P-.5)**2)return null;
      const alcance=Math.sqrt((P-.5)**2-horizontal);
      ceder=max(ceder,y-hy-alcance);
      pernas.push({s,pe,x,y,hx,hy});
    }
    pose.y+=ceder;
    for(const {s,pe,x,y,hx,hy} of pernas){
      pose[s].perna=MecanicaLedgr.pernaPasso([hx,hy+ceder],[x,y],pe.angulo,pe.perfil,P);
      if(!pose[s].perna)return null;
    }
    return pose;
  }
  function andar(n,forca,ajustes={}){
    const pedido=passada(n,ajustes,1);
    if(pedido)return pedido;
    let a=0,b=1,aceita=passada(n,ajustes,0);
    if(!aceita)throw new RangeError('Encaixe da caminhada fora do limite no quadro '+n);
    for(let i=0;i<12;i++){
      const meio=(a+b)/2,p=passada(n,ajustes,meio);
      if(p){a=meio;aceita=p}else b=meio;
    }
    return aceita;
  }
  const caminhada=Object.assign(modeloComum('caminhando',48,andar),{id:'caminhar',nome:'Caminhada',
    deslocamento:(segundos,direcao)=>segundos*12*avanco*(esquerda(direcao)?-1:1),
    fase:(n,direcao)=>{
    const p=(n-1)%12;
    const direita=(p<6)!==esquerda(direcao);
    return ['Contato','Absorção','Apoio','Passagem','Elevação','Balanço'][p%6]+(direita?' · D':' · E');
  }});
  const estrutura=Object.freeze({ombros,quadris,assentar,torso,cano,apoioDoTenis,avanco,
    criarSequencia:(total,calcular)=>modeloComum('caminhando',total,calcular)});
  MovimentosLedgr={modelos,caminhada,caixa,piso,meio,curva,estrutura,registrar,criarSVG:criar};
})();
(() => {
  'use strict';
  const {registrar,curva,meio}=MovimentosLedgr;
  const {sin,cos,PI}=Math;
  const mesclar=(a,b,v)=>a+(b-a)*v;
  function atuar(id,total,etapas,acao){
    registrar(id,total,(t,f)=>{
      const u=t===total?0:(t-1)/(total-1);
      const envelope=sin(PI*u)**2;
      const respira=envelope*sin(4*PI*u)*f;
      function valor(pontos,atraso=0){
        const origem=pontos[0][1];
        return mesclar(origem,curva(pontos,t-atraso*envelope),f);
      }
      function base({inclina,abaixa,olha,pisca,expressao,folhas,apoio}){
        const y=valor(abaixa)+respira*3;
        const r=valor(inclina);
        const abertura=valor(pisca),alegria=valor(expressao,-.45);
        const pose={x:valor(apoio),y,r,sy:1-.00092*y,
          folhas:valor(folhas,.45)+respira*1.7,
          abertura,olhar:valor(olha),elevacao:24*(1-abertura)-9*alegria+.9*respira,
          sorriso:valor(expressao,.2)+.07*respira,giroSobrancelha:alegria*9,
          foco:0,arco:0,assimetria:0,piscada:0,canto:0,riso:0};
        for(const s of [-1,1]){
          const carga=y*.013+.05*respira;
          pose[s]={leque:.03*respira,dedos:.04+.035*respira,
            pe:{x:meio+s*139,altura:0,angulo:0,pressao:carga}};
        }
        return pose;
      }
      return acao({valor,base,respira});
    },etapas);
  }
  atuar('maleta',36,[[2,'Preparação'],[5,'Subida'],[16,'Aceno'],[19,'Recuo'],
    [29,'Dois dedos'],[34,'Descida']],({valor:v,base,respira})=>{
    const b=base({
      inclina:[[1,0],[3,2.4],[6.6,-5.8],[8.8,-2.1],[10.9,-5.9],[13,-2.5],[15.1,-5.2],
        [18,-1.6],[21,4.6],[23,3.4],[29,3],[33,-1.6],[36,0]],
      apoio:[[1,0],[3,6],[6.7,-10],[8.9,0],[11.1,-10],[13.2,-2],[15.3,-9],[18,-2],[21,9],[24,6],[30,5],[33,-4],[36,0]],
      abaixa:[[1,0],[3,28],[6,-14],[9,6],[11,-5],[13,4],[15,-4],[18,24],[21,-10],[24,3],[30,1],[34,11],[36,0]],
      olha:[[1,0],[4,.48],[8,.14],[16,0],[19,.6],[23,.25],[28,0],[36,0]],
      pisca:[[1,1],[15,1],[17,0],[19,1],[31,1],[32,.35],[34,1],[36,1]],
      expressao:[[1,0],[3,-.5],[6,1],[15,.65],[18,-.32],[21,.94],[31,.58],[36,0]],
      folhas:[[1,0],[3,-4],[6,8],[10,-2],[14,4],[18,-6],[22,7],[26,2],[34,-3],[36,0]]
    });
    b.foco=v([[1,0],[3,5],[6,-6],[12,-3],[17,3],[20,-5],[27,-1],[34,4],[36,0]]);
    b.arco=v([[1,0],[14,0],[17,8],[19,0],[32,3],[36,0]]);
    b.piscada=v([[1,0],[18,0],[20,-1],[22,-1],[24,0],[36,0]]);
    b.assimetria=v([[1,0],[7,5],[13,-3],[17,0],[21,-15],[24,2],[29,-4],[36,0]]);
    b.riso=v([[1,0],[3,0],[6,.66],[10,.88],[15,.59],[18,.1],[21,.68],[25,.55],[32,.11],[34,0],[36,0]]);
    b.sorriso*=.12;
    Object.assign(b[1],{
      dedos:v([[1,.03],[3,.37],[4,.58],[6,.12],[14,.05],[17,.32],[20,.85],[29,.8],[32,.48],[34,.09],[36,.03]]),
      aberta:v([[1,0],[4,0],[6,.87],[7,1],[15,1],[18,.6],[21,.9],[29,1],[31,.71],[33,0],[36,0]]),
      leque:v([[1,0],[3,-.17],[7,.13],[10,-.07],[15,.15],[20,0],[30,0],[33,.08],[36,0]]),
      sinal:'dois',extensao:v([[1,0],[17,0],[19,.41],[21,1],[29,1],[31,.36],[33,0],[36,0]]),
    });
    Object.assign(b[-1],{dedos:1,leque:0});
    return b;
  });
  atuar('apresenta',30,[[3,'Atenção'],[9,'Perto do rosto'],[13,'Extensão'],[22,'Apontar'],[28,'Retorno']],
    ({valor:v,base,respira})=>{
    const b=base({
      inclina:[[1,0],[5,2.2],[9,3.6],[10,3.2],[13.6,-5.5],[16,-3.6],[22,-4],[26,.3],[28,1],[30,0]],
      apoio:[[1,0],[5,4],[10,9],[14,-8],[17,-5],[22,-6],[27,4],[30,0]],
      abaixa:[[1,0],[4,12],[7,-6],[10,18],[13,-10],[16,4],[23,0],[27,9],[30,0]],
      olha:[[1,0],[3,-.54],[6,-.36],[8,-.65],[10,-1],[13,-.97],[21,-.92],[25,-.47],[29,0],[30,0]],
      pisca:[[1,1],[6,.84],[8,0],[10,1],[23,1],[25,.32],[27,1],[30,1]],
      expressao:[[1,0],[5,-.45],[10,-.74],[13,.92],[21,.5],[26,-.25],[30,0]],
      folhas:[[1,0],[5,-6],[7,3],[10,-5],[13,7],[17,-1],[21,3],[27,-3],[30,0]]
    });
    b.foco=v([[1,0],[4,5],[7,-5],[10,-4],[13,2],[18,0],[23,3],[28,1],[30,0]]);
    b.assimetria=v([[1,0],[5,10],[8,15],[10,9],[14,12],[20,7],[25,-4],[30,0]]);
    b.giroSobrancelha=v([[1,0],[4,-7],[8,-16],[10,-10],[14,6],[20,3],[25,-4],[30,0]]);
    b.canto=v([[1,0],[5,3],[9,7],[13,-5],[20,-3],[25,2],[30,0]]);
    b.arco=-5*(1-b.abertura);
    Object.assign(b[-1],{
      dedos:v([[1,.04],[3,.37],[5,.7],[6,.98],[8,1],[23,1],[25,.95],[27,.42],[29,.07],[30,.04]]),
      sinal:'apontar',extensao:v([[1,0],[4,0],[6,.49],[8,.89],[10,.68],[13,1],[22,1],[24,.82],[27,0],[30,0]])});
    Object.assign(b[1],{dedos:1,leque:0,
      pega:v([[1,0],[4,-6],[8,11],[12,-12],[15,3],[22,0],[26,7],[30,0]],.38)});
    return b;
  });
  atuar('joinha',30,[[3,'Preparação'],[6,'Impulso'],[8,'Polegar'],[11,'Pouso'],[22,'Confirmação'],[28,'Retorno']],
    ({valor:v,base,respira})=>{
    const b=base({
      inclina:[[1,0],[3,2.7],[6,-4.8],[8,-3.9],[11,-1.3],[13,2.2],[16,7.8],[19,6.6],[23,6.9],[26,1],[28,-1.2],[30,0]],
      apoio:[[1,0],[3,5],[6,-9],[9,-6],[11,-4],[15,7],[18,4],[23,5],[27,-3],[30,0]],
      abaixa:[[1,0],[3,45],[4,-16],[6,-85],[7,-90],[9,-32],[10,12],[11,45],[14,-7],[17,6],[20,2],[23,3],[28,12],[30,0]],
      olha:[[1,0],[4,.45],[7,.53],[12,0],[18,.07],[22,.21],[28,0],[30,0]],
      pisca:[[1,1],[3,0],[5,1],[9,1],[11,0],[13,1],[19,.84],[23,1],[30,1]],
      expressao:[[1,0],[3,-.4],[6,1],[10,.56],[12,.47],[15,.95],[22,.67],[27,.16],[30,0]],
      folhas:[[1,0],[3,-7],[5,-3],[7,12],[10,3],[12,-7],[15,5],[19,0],[24,2],[28,-2],[30,0]]
    });
    b.foco=v([[1,0],[3,5],[6,-6],[10,3],[14,-2],[17,2],[21,-3],[27,3],[30,0]]);
    b.arco=v([[1,0],[3,-5],[5,0],[9,0],[11,10],[13,0],[30,0]]);
    b.riso=v([[1,0],[3,0],[5,.52],[7,.97],[10,.67],[12,.32],[16,.05],[19,.36],[23,.15],[27,0],[30,0]]);
    b.sorriso=b.sorriso*(b.sorriso<0?.54:.09);
    b.assimetria=v([[1,0],[7,4],[11,0],[16,-7],[19,-12],[23,-7],[27,2],[30,0]]);
    b.olhar=v([[1,0],[5,.48],[7,.33],[12,0],[16,.16],[18,.96],[22,.87],[26,0],[30,0]]);
    const voo=v([[1,0],[4,0],[6,70],[7,79],[9,23],[10,0],[30,0]]);
    for(const s of [-1,1]){
      const e=s<0;
      b[s].pe.angulo=v([[1,0],[3,0],[4,9],[5,11],[7,e?-19:-7],[9,0],[30,0]]);
      b[s].pe.pressao+=voo*.012;
    }
    Object.assign(b[1],{
      dedos:v([[1,.04],[3,.30],[4,.56],[5,.88],[5.6,1],[25.6,1],[26,.88],[27,.56],[28,.30],[29,.14],[30,.04]]),
      sinal:'polegar',extensao:v([[1,0],[4,0],[5,.06],[6,.41],[7,.89],[8,1],[23,1],[25,.63],[26,.12],[27,0],[30,0]])});
    const quadril=v([[1,0],[11,0],[15,1],[23,1],[28,0],[30,0]]);
    Object.assign(b[-1],{
      dedos:.04+.65*quadril,
      aberta:v([[1,0],[3,0],[5,.78],[6,.96],[8,.94],[10,.83],[11,.55],[13,0],[30,0]]),dorso:quadril,
      leque:voo*.001+.03*respira
    });
    return b;
  });
  atuar('lupa',36,[[4,'Procurar'],[11,'Erguer a lupa'],[17,'Aproximação'],[24,'Descoberta'],[32,'Afastar']],
    ({valor:v,base,respira})=>{
    const b=base({
      inclina:[[1,0],[4,-3.1],[8,.8],[12,1.2],[16,-5.8],[18,-6.6],[20,-5.2],[24,-5.4],[28,1.3],[33,-1.2],[36,0]],
      apoio:[[1,0],[4,-6],[9,2],[12,4],[17,-9],[20,-6],[24,-7],[29,5],[33,-3],[36,0]],
      abaixa:[[1,0],[5,18],[9,-6],[14,12],[17,16],[20,-12],[24,-4],[28,8],[33,13],[36,0]],
      olha:[[1,0],[3,-1],[7,-.75],[10,-1],[14,-.24],[17,0],[21,.21],[25,-.65],[30,-.8],[35,0],[36,0]],
      pisca:[[1,1],[4,.7],[6,0],[8,1],[14,.72],[17,.63],[19,1],[26,1],[28,.18],[30,1],[36,1]],
      expressao:[[1,0],[5,-.58],[11,-.32],[16,-.8],[19,1],[23,.78],[29,-.32],[36,0]],
      folhas:[[1,0],[5,-5],[9,7],[14,-3],[18,-4],[21,6],[24,2],[29,-3],[33,-2],[36,0]]
    });
    b.piscada=v([[1,0],[11,0],[15,.36],[17,.9],[18,.76],[20,0],[24,0],[27,.18],[31,0],[36,0]]);
    b.assimetria=v([[1,0],[5,-8],[9,4],[13,10],[17,20],[19,12],[24,6],[29,-6],[36,0]]);
    b.canto=v([[1,0],[5,-5],[10,4],[16,8],[20,-3],[25,2],[30,-5],[36,0]]);
    b.foco=v([[1,0],[4,6],[9,-2],[13,1],[17,5],[19,-3],[23,0],[27,6],[36,0]]);
    b.arco=-3*(1-b.abertura);
    Object.assign(b[-1],{
      foco:v([[1,0],[15,0],[17,.95],[19,1],[24,1],[26,.27],[28,0],[36,0]]),
      pega:v([[1,0],[4,-9],[9,13],[13,19],[17,-4],[20,0],[25,3],[28,15],[33,-6],[36,0]],.28)});
    const quadril=v([[1,0],[5,.22],[12,.96],[21,1],[28,.79],[34,.08],[36,0]]);
    Object.assign(b[1],{dedos:.04+.63*quadril,dorso:quadril});
    return b;
  });
  function dividirPonta(p){
    const fim=p.slice(4),meio=(a,b)=>(a+b)/2;
    const reduzir=v=>v.slice(2).map((x,i)=>meio(x,v[i]));
    const a=reduzir(fim),b=reduzir(a),c=reduzir(b);
    return [...p.slice(0,6),...a.slice(0,2),...b.slice(0,2),...c,
      ...b.slice(-2),...a.slice(-2),...p.slice(-2)];
  }
  function luva(polegar,indicador,medio,menor,palma,vincos){
    const segmento=linha=>linha.trim().split(/\s+/).map(Number);
    const partes=[polegar,indicador,medio,menor,palma,...vincos].map(segmento);
    if(partes[1].length===12)partes[1]=dividirPonta(partes[1]);
    return partes;
  }
  const maos={
    rasante:luva(
      '35 -61 55 -70 76 -70   99 -70 120 -63 119 -47   119 -40 116 -34 110 -31',
      '129 -34 142 -23 141 -7   140 6 132 12 122 14',
      '135 22 133 37 125 44   118 50 111 52 103 51',
      '101 66 90 75 75 72   61 70 55 68 47 62',
      '36 60 27 52 22 42',
      ['96 -28 85 -32 74 -25   64 -19 60 -11 48 -11',
       '112 13 107 13 98 15   94 16 90 17 87 18',
       '96 50 91 49 86 49   83 49 81 49 79 49']),
    festa:luva(
      '26 -59 40 -73 61 -74   79 -75 93 -65 96 -53   97 -49 97 -46 97 -44',
      '112 -47 125 -39 126 -26   127 -17 123 -10 118 -7',
      '130 2 128 19 120 26   116 30 111 33 105 33',
      '109 51 93 66 79 67   72 68 65 65 60 61',
      '44 63 29 56 22 42',
      ['98 -30 95 -12 82 -10  68 -7 58 -18 57 -34',
       '109 -11 102 -12 96 -12   93 -12 91 -12 89 -12',
       '92 35 74 33 73 20   72 8 80 -3 91 -10']),
    repouso:luva(
      '26 -58 40 -70 60 -75   83 -80 101 -64 92 -47   90 -43 86 -39 81 -36',
      '104 -45 131 -47 135 -27   139 -13 128 -3 115 0',
      '132 -2 147 6 145 23   143 39 126 43 110 40',
      '119 57 103 73 85 72   76 72 67 70 60 67',
      '43 64 28 57 22 42',
      ['73 -32 67 -28 63 -20   63 -20 63 -20 63 -20',
       '104 2 97 3 90 8   90 8 90 8 90 8',
       '103 38 98 37 91 37   91 37 91 37 91 37']),
    perfil:luva(
      '32 -62 48 -73 67 -73   86 -73 102 -60 102 -44   102 -39 100 -35 98 -32',
      '119 -37 141 -26 141 -8   142 4 134 13 123 16',
      '136 21 135 35 128 43   123 49 116 53 106 53',
      '104 68 89 75 74 74   63 74 55 70 48 65',
      '33 58 27 50 22 42',
      ['94 -26 87 -22 80 -22   75 -22 70 -23 68 -26',
       '114 14 108 13 102 14   96 15 91 17 88 19',
       '100 51 94 49 88 49   85 49 83 49 81 49']),
    fechado:luva(
      '30 -62 45 -70 60 -70   77 -70 89 -62 93 -49   94 -46 94 -42 94 -39',
      '112 -44 124 -32 124 -21   124 -12 120 -6 115 -2',
      '124 5 125 19 118 27   115 30 111 33 105 35',
      '105 52 89 64 76 64   69 64 64 63 60 60',
      '43 63 27 54 22 42',
      ['93 -27 88 -16 77 -16  66 -16 59 -23 56 -34',
       '107 -6 96 -7 88 -5  81 -3 77 0 75 5',
       '97 31 88 29 79 31  72 33 68 39 67 44']),
    dorso:luva(
      '28 -56 45 -70 63 -70   79 -70 94 -63 100 -53   103 -49 104 -44 104 -40',
      '116 -35 127 -25 127 -9   127 1 123 9 118 12',
      '122 29 114 45 97 55   89 60 81 62 74 62',
      '66 63 61 63 56 61   50 60 46 59 42 56',
      '33 53 25 48 22 42',
      ['97 -44 90 -46 84 -46   81 -46 79 -45 77 -44',
       '115 5 111 0 105 -3   99 -6 94 -7 90 -7',
       '74 62 74 62 74 62   74 62 74 62 74 62']),
    polegar:luva(
      '14 -66 31 -78 22 -101   6 -141 55 -152 69 -117   76 -101 64 -82 77 -83',
      '100 -92 125 -87 130 -70   134 -60 132 -51 126 -45',
      '138 -37 140 -21 135 -10   134 -7 132 -4 129 -2',
      '138 19 120 43 97 46   87 47 78 46 70 43',
      '57 55 34 55 22 42',
      ['62 -79 51 -67 56 -53   62 -34 89 -36 126 -45',
       '104 -40 88 -34 72 -37   48 -22 63 26 129 -2',
       '109 7 91 10 72 4   57 16 61 36 75 44']),
    apontar:luva(
      '31 -57 44 -69 60 -72   82 -77 96 -66 100 -55   101 -52 102 -49 103 -47',
      '135 -48 158 -54 178 -51   207 -46 207 -10 179 -6   163 -4 138 -7 119 -6',
      '129 1 132 13 127 22   125 27 123 31 118 34',
      '126 53 107 71 88 70   79 70 72 68 68 65',
      '47 71 28 57 22 42',
      ['114 -33 114 -21 100 -18   86 -15 75 -25 70 -37',
       '103 -6 77 -6 77 14   77 33 104 41 118 34',
       '107 39 86 37 76 24   69 32 63 49 68 65']),
    concha:luva(
      '26 -67 48 -84 72 -84   88 -84 103 -75 104 -58   104 -54 103 -50 102 -46',
      '122 -52 143 -41 144 -24   145 -14 139 -7 129 -3',
      '142 1 146 15 139 25   136 30 130 33 123 35',
      '126 55 113 67 96 69   82 71 76 69 69 66',
      '47 69 31 60 22 42',
      ['91 -44 80 -42 77 -34   74 -26 80 -21 87 -21',
       '111 1 92 -2 89 5   87 9 90 13 96 14',
       '108 37 94 34 88 34   82 35 80 38 80 42']),
    aberta:luva(
      '34 -54 43 -64 60 -78   83 -99 112 -80 102 -57   100 -50 95 -44 89 -39',
      '111 -49 147 -73 157 -43   165 -20 140 -10 123 -4',
      '146 -8 174 -5 170 22   167 43 143 45 120 39',
      '139 47 144 63 135 77   124 94 104 87 88 78',
      '62 66 40 65 22 42',
      ['83 -36 75 -33 70 -27   70 -27 70 -27 70 -27',
       '117 -2 111 0 106 4   106 4 106 4 106 4',
       '113 37 107 36 101 36   101 36 101 36 101 36']),
    abertaDeLado:luva(
      '33 -58 52 -78 80 -80   99 -82 113 -66 111 -48   110 -42 108 -38 104 -34',
      '129 -42 154 -49 162 -27   168 -9 152 3 131 6',
      '152 4 170 13 163 34   158 50 141 52 118 48',
      '135 56 134 72 123 79   111 87 94 82 82 77',
      '58 70 37 62 22 42',
      ['94 -24 82 -27 77 -34   75 -37 74 -40 74 -43',
       '118 8 109 11 101 16   101 16 101 16 101 16',
       '110 45 102 44 97 44   97 44 97 44 97 44']),
    dois:luva(
      '33 -61 53 -71 74 -66   85 -63 93 -55 96 -48   97 -46 98 -44 99 -42',
      '135 -59 164 -86 180 -59   194 -34 163 -20 121 -2',
      '157 7 197 9 191 37   186 61 153 50 107 43',
      '109 63 92 76 72 70   60 68 55 64 47 58',
      '37 55 27 50 22 42',
      ['108 -32 113 -10 98 -6   85 -3 75 -11 69 -22',
       '117 1 113 3 109 5   109 5 109 5 109 5',
       '106 23 98 15 86 14   73 13 67 30 77 42']),
    alca:luva(
      '30 -57 50 -69 74 -69   96 -69 108 -57 106 -42   106 -40 106 -38 105 -36',
      '118 -35 128 -30 128 -15   128 -7 123 0 119 2',
      '127 12 126 27 117 33   113 36 110 37 104 37',
      '114 53 100 69 85 68   72 68 59 65 50 61',
      '38 57 27 50 22 42',
      ['97 -34 89 -33 81 -34  81 -34 81 -34 81 -34',
       '111 6 98 7 87 7   87 7 87 7 87 7',
       '97 39 89 40 78 40   78 40 78 40 78 40'])
  };
  const lateral=maos.polegar.slice();
  lateral[0]=[25,-62,41,-73,54,-78, 67,-84,82,-85,92,-76, 94,-74,96,-70,96,-66];
  lateral[1]=dividirPonta([114,-71,127,-63,129,-50, 131,-42,128,-35,123,-31]);
  lateral[2]=[133,-24,137,-12,131,-4, 130,-1,128,2,125,4];
  lateral[3]=[133,22,116,43,97,46, 87,47,78,46,70,43];
  lateral[4]=[55,68,33,64,22,42];
  lateral[5]=[77,-67,63,-60,64,-47, 65,-37,78,-22,123,-31];
  lateral[6]=[107,-28,91,-27,72,-30, 54,-20,62,25,125,4];
  lateral[7]=[109,10,91,11,70,5, 60,13,60,34,70,43];
  const recolhido=maos.apontar.slice();
  recolhido[1]=dividirPonta([118,-49,130,-40,131,-27, 132,-17,126,-9,119,-6]);
  const saturar=v=>Math.min(1,Math.max(0,v));
  const suave=t=>t*t*(3-2*t);
  const giros={
    joinha:{
      D:[[1,0,0],[3,39,-8],[3.85,77,-8],[5,34,12],[6,16,9],[7,6,0],[11,-12,7],
        [15,0,0],[19,7,8],[23,0,0],[25,21,12],[26,35,13],[27.1,73,-8],[29,12,-5],[30,0,0]],
      E:[[1,0,0],[3,22,-8],[5,57,12],[7,5,0],[10,19,9],[11.7,66,24],[14,0,0],
        [22,4,5],[25,49,15],[27,22,-4],[30,0,0]]},
    maleta:{
      D:[[1,0,0],[3,26,-16],[4.7,75,4],[6,29,21],[7,-14,1],[9.25,51,20],[11.35,-19,-4],
        [13.45,53,19],[15.45,-16,0],[17,25,13],[18.7,49,30],[21,0,0],[25,-13,7],
        [29,2,0],[31,29,15],[32.8,71,-3],[35,10,-5],[36,0,0]],
      E:[[1,0,0],[4,-5,1],[8,9,-3],[17,-6,2],[22,7,-2],[30,-5,1],[36,0,0]]},
    apresenta:{
      E:[[1,0,0],[3,15,-10],[4.8,61,11],[6,29,32],[8,-19,-14],[9,-24,-9],
        [10,-6,33],[11,12,54],[12,61,34],[13,24,-7],[14,0,0],[18,-9,7],[22,0,0],
        [24,32,18],[25,56,26],[26,30,11],[27.6,65,0],[30,0,0]]},
    lupa:{
      D:[[1,0,0],[4,15,-9],[7,58,18],[8,64,23],[11,21,7],[15,0,0],[21,-6,5],
        [25,6,2],[29,50,18],[31,54,8],[34,12,-5],[36,0,0]]},
    comemorando:{
      E:[[1,0,0],[3,29,-15],[4.2,53,-7],[5,34,4],[6,10,11],[7,24,21],[8,7,3],[9,5,2],
        [11,-14,9],[12,21,15],[13,46,-11],[14,28,-5],[15,0,0]],
      D:[[1,0,0],[3,24,-13],[4.35,55,-3],[5,38,7],[6,14,14],[7,27,20],[8,9,2],[9,6,1],
        [11,-11,8],[12,24,16],[13.2,48,-10],[14,29,-4],[15,0,0]]}
  };
  function projetor(giro,inclinacao,alca,apontar){
    const base=alca?20:apontar?116:56;
    const encurtamento=apontar?1.18:.92;
    const a=giro*PI/180,b=inclinacao*PI/180;
    const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b);
    const distancia=970;
    const projetar=pontos=>{
      const saida=[];
      for(let i=0;i<pontos.length;i+=2){
        const x=pontos[i],y=pontos[i+1];
        const ponta=suave(saturar((x-20)/102));
        const raio=1-(alca ? .50 : .065)*ponta;
        const largura=Math.hypot(ca,raio*sa);
        const z=y*(1-raio*raio)*sa*ca/largura;
        const profundidade=x*sb+z*cb;
        const perspectiva=Math.min(1.05,distancia/(distancia-profundidade));
        projetar.pico=Math.max(projetar.pico,perspectiva);
        const u=x-Math.max(0,x-base)*encurtamento*(1-cb)-z*sb;
        saida.push(+(u*perspectiva).toFixed(2),+(y*largura*perspectiva).toFixed(2));
      }
      return saida;
    };
    projetar.pico=1;
    return projetar;
  }
  const transicoes={
    livre:{perfil:maos.perfil,punho:maos.fechado},
    polegar:{perfil:maos.concha,punho:lateral,sinal:maos.polegar},
    apontar:{perfil:maos.perfil,punho:recolhido,sinal:maos.apontar},
    dois:{perfil:maos.perfil,punho:maos.fechado,sinal:maos.dois}
  };
  const vistas={
    palma:{nome:'Palma',pose:{aberta:1},gesto:'maleta',lado:'D',quadro:7},
    dorso:{nome:'Dorso',pose:{dorso:1},gesto:'lupa',lado:'D',quadro:14},
    perfil:{nome:'Perfil',pose:{dedos:.58},gesto:'maleta',lado:'D',quadro:4},
    tresQuartos:{nome:'Três quartos',pose:{aberta:1},volta:61,gesto:'maleta',lado:'D',quadro:9},
    punho:{nome:'Punho',pose:{dedos:1},salto:true,gesto:'comemorando',lado:'D',quadro:8},
    joinha:{nome:'Joinha',pose:{dedos:1,sinal:'polegar',extensao:1},gesto:'joinha',lado:'D',quadro:8},
    indicador:{nome:'Indicador',pose:{dedos:1,sinal:'apontar',extensao:1},gesto:'apresenta',lado:'E',quadro:14}
  };
  for(const vista of Object.values(vistas)){
    Object.freeze(vista.pose);
    Object.freeze(vista);
  }
  function forma(p,volta,avanco,salto,alca){
    const {dedos=0,sinal,dorso=0,leque=0}=p;
    const travar=sinal==='apontar'||sinal==='polegar';
    const extensao=(p.extensao||0)*(travar?suave(saturar((dedos-.4)/.29)):1);
    const aberta=p.aberta||0;
    const projetar=projetor(volta,avanco,alca,sinal==='apontar');
    const virar=suave(saturar((Math.abs(volta)-14)/47));
    const fechar=suave(saturar((dedos-.03)/.9));
    const joinha=sinal==='polegar';
    const caminho=transicoes[sinal]||transicoes.livre;
    const intermediaria=caminho.perfil;
    const perfil=saturar(dedos/(joinha ? .48 : .58));
    const punho=joinha?saturar((dedos-.45)/.5):saturar((dedos-.58)/.42);
    const rasante=joinha?0:virar*(1-extensao)*(1-dorso)*(1-punho)*.55;
    const sinalizado=caminho.sinal;
    const basePunho=caminho.punho;
    const partes=maos.repouso.map((pontos,j)=>{
      if(alca)return projetar(maos.alca[j]);
      const dedo=j<5?j:j-5;
      const atraso=(dedo-1.5)*.34;
      const passagem=perfil+atraso*perfil*(1-perfil);
      const fase=salto?fechar:punho;
      const dobra=fase+atraso*fase*(1-fase);
      return projetar(pontos.map((a,k)=>{
        const espalmada=mesclar(maos.aberta[j][k],maos.abertaDeLado[j][k],virar);
        let v;
        if(salto)v=mesclar(espalmada,maos.festa[j][k],dobra);
        else{
          v=mesclar(a,intermediaria[j][k],passagem);
          v=mesclar(v,basePunho[j][k],dobra);
          v=mesclar(v,maos.dorso[j][k],dorso);
          v=mesclar(v,maos.rasante[j][k],rasante);
          v=mesclar(v,espalmada,aberta);
          if(sinalizado)v=mesclar(v,sinalizado[j][k],extensao);
        }
        if(k%2===1)v+=v*Math.max(0,pontos[k-1]-93)/90*leque;
        return v;
      }));
    });
    return {partes,fechar,projetar};
  }
  function montarLuva(raiz,{salto=false,alca=false}={}){
    const criar=MovimentosLedgr.criarSVG;
    const base=criar(raiz,'path',{fill:'#eaeaea'});
    const grupo=criar(raiz,'g',{stroke:'#020202','stroke-width':7,fill:'none'});
    const borda=criar(grupo,'path');
    const vincos=[2,1,0].map(()=>criar(grupo,'path',{fill:'#eaeaea'})).reverse();
    const menor=salto?criar(grupo,'path'):null;
    const costura=criar(grupo,'path');
    return (p,volta=0,avanco=0)=>{
      const {partes,fechar,projetar}=forma(p,volta,avanco,salto,alca);
      const topo=projetar([20,-42]),fim=partes[4].slice(-2);
      const contorno='M'+topo+partes.slice(0,5).map(segmento=>'C'+segmento).join('')+
        'C'+projetar([-1,55,-15,36,-15,6,-16,-23,-8,-53,20,-42])+'Z';
      const torcao=sin(volta*PI/180);
      costura.setAttribute('d','M'+topo+' Q'+projetar([25,-34,29+6*torcao,-29+8*torcao])+
        ' M'+fim+' Q'+projetar([28,36,31-6*torcao,25+9*torcao]));
      base.setAttribute('d',contorno);
      borda.setAttribute('d',contorno);
      vincos.forEach((linha,i)=>linha.setAttribute('d','M'+partes[i].slice(-2)+'C'+partes[5+i]));
      if(menor){
        const origem=partes[3].slice(-2);
        const peso=suave(saturar((fechar-.48)/.52));
        const arco=projetar([57,52,59,32,74,23]).map((v,i)=>mesclar(origem[i%2],v,peso));
        menor.setAttribute('d','M'+origem+'C'+arco);
      }
      raiz.setAttribute('data-perspectiva',projetar.pico.toFixed(6));
    };
  }
  function montarLuvas(el,gesto){
    const desenhar={};
    for(const lado of ['E','D']){
      if((gesto==='lupa'&&lado==='E')||(gesto==='apresenta'&&lado==='D'))continue;
      const raiz=el['luva'+lado];
      raiz.setAttribute('data-mao',lado);
      const alca=gesto==='maleta'&&lado==='E';
      const desenharForma=montarLuva(raiz,{salto:gesto==='comemorando',alca});
      const passo=gesto==='caminhando';
      const chaves=passo?[]:giros[gesto][lado];
      const rolar=chaves.map(([t,r])=>[t,r]),inclinar=chaves.map(([t,,a])=>[t,a]);
      const s=lado==='E'&&!alca?-1:1;
      desenhar[lado]=([x,y],p,t,forca)=>{
        const giro=alca?90+p.objeto:s*(p.pulso-90);
        raiz.setAttribute('transform','translate('+[x,y]+') rotate('+giro+') scale('+s+' 1)');
        if(passo)desenharForma(p,p.giro);
        else desenharForma(p,curva(rolar,t)*forca,curva(inclinar,t)*forca);
      };
    }
    return (lado,pulso,p,t,forca)=>desenhar[lado]?.(pulso,p,t,forca);
  }
  MovimentosLedgr.luvas=Object.freeze({vistas:Object.freeze(vistas),montar:montarLuva});
  MovimentosLedgr.montarLuvas=montarLuvas;
})();
(() => {
  'use strict';
  const ns = 'http://www.w3.org/2000/svg';
  const { sin, cos, PI } = Math;
  const graus = PI / 180;
  const G=245.755, L=.49*G, P=L/.85, tubo=48;
  const limite=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mais=(a,b)=>[a[0]+b[0],a[1]+b[1]];
  const vetor=(a,d)=>[d*cos(a*graus),d*sin(a*graus)];
  const sinc=x=>Math.abs(x)<1e-7?1:sin(x)/x;
  function arco(a,b,comprimento,sentido){
    const dx=b[0]-a[0],dy=b[1]-a[1],d=Math.hypot(dx,dy);
    if(d>comprimento+.001)throw RangeError('Alvo fora do alcance '+d+' / '+comprimento);
    const direcao=Math.atan2(dy,dx)/graus;
    let inf=0,sup=PI;
    for(let i=0;i<32;i++){
      const u=(inf+sup)*.5;
      if(comprimento*sinc(u)>d)inf=u;else sup=u;
    }
    const u=sentido*(inf+sup)*.5;
    const saida=direcao-u/graus, tangente=direcao+u/graus;
    const ponto=t=>mais(a,vetor(saida+t*u/graus,t*comprimento*sinc(t*u)));
    const raio=comprimento/(2*Math.abs(u)),trecho='A'+[raio,raio,0,0,u>0?1:0]+' ';
    const caminho='M'+a+(Math.abs(u)<.001?'L'+b:trecho+ponto(.5)+trecho+b);
    return {caminho,saida,tangente,ponto,fim:b};
  }
  function braco(origem,inicio,fim,comprimento=L){
    const u=(fim-inicio)*graus/2;
    const alvo=mais(origem,vetor((inicio+fim)/2,comprimento*sinc(u)));
    return arco(origem,alvo,comprimento,Math.sign(u)||1);
  }
  function massa(curva,mao,palma){
    let soma=0;
    for(let i=0;i<12;i++)soma+=curva.ponto((i+.5)/12)[0]*L/12;
    return (soma+2*palma*(curva.fim[0]+vetor(mao,palma/2)[0]))/(L+2*palma);
  }
  function pernaPasso(a,b,inclinacao=0,perfil=1,comprimento=P){
    const dx=b[0]-a[0],dy=b[1]-a[1],dist=Math.hypot(dx,dy);
    const coxa=19+15*Math.tanh(dx/40),canela=58-coxa+(comprimento-P)*.4,joelho=comprimento-coxa-canela;
    const longitudinal=u=>(coxa+canela)*cos(u)+joelho*sinc(u);
    const transversal=u=>(canela-coxa)*sin(u);
    const corda=u=>Math.hypot(longitudinal(u),transversal(u));
    if(dist>comprimento+.001 || dist<corda(1.5))return null;
    if(comprimento-dist<.0001)return 'M'+a+'L'+b;
    let inf=0,sup=1.5;
    for(let i=0;i<28;i++){
      const u=(inf+sup)/2;
      if(corda(u)>dist)inf=u;else sup=u;
    }
    const u=(inf+sup)/2,raio=joelho/(2*u);
    const dir=Math.atan2(dy,dx)-Math.atan2(transversal(u),longitudinal(u));
    const entrada=90-(dir+u)/graus;
    if(Math.abs(entrada)>70 || Math.abs(entrada+inclinacao)>60 ||
       Math.abs(90-(dir-u)/graus)>85)return null;
    const inicio=mais(a,vetor((dir-u)/graus,coxa));
    const fim=mais(b,vetor((dir+u)/graus,-canela));
    if(perfil<1){
      const nx=dy/dist,ny=-dx/dist;
      const projetar=([x,y])=>{
        const recuo=(1-perfil)*((x-a[0])*nx+(y-a[1])*ny);
        return [x-recuo*nx,y-recuo*ny];
      };
      const arco=[raio,raio*perfil,Math.atan2(dy,dx)/graus,0,1];
      return 'M'+a+'L'+projetar(inicio)+'A'+arco+' '+projetar(fim)+'L'+b;
    }
    return 'M'+a+'L'+inicio+'A'+[raio,raio,0,0,1]+' '+fim+'L'+b;
  }
  MecanicaLedgr={G,L,P,tubo,limite,arco,braco,massa,pernaPasso};
})();

(() => {
  'use strict';
  const {estrutura,caminhada,curva}=MovimentosLedgr;
  const {assentar,avanco,criarSequencia}=estrutura;
  const {sin,PI}=Math;
  const misturar=(x,y,t)=>x+(y-x)*t;
  const fase=(q,a,b)=>{
    const u=Math.min(1,Math.max(0,(q-a)/(b-a)));
    return u*u*(3-2*u);
  };
  const etapas=[
    [0,'Repouso'],[10,'Preparação'],[14,'Primeiro passo'],[20,'Caminhada'],
    [38,'Parada'],[47,'Olhar'],[57,'Aceno'],[76,'Troca da mão'],
    [84,'Joinha'],[101,'Retorno'],[111,'Repouso final']
  ].map(([inicio,nome])=>Object.freeze({inicio,nome}));
  const total=120,inicio=14,fim=44,rampa=6,percurso=fim-inicio-rampa;
  function viagem(q){
    const t=Math.min(fim-inicio,Math.max(0,q-inicio));
    const acelerar=u=>u**3/rampa**2-.5*u**4/rampa**3;
    if(t<rampa)return acelerar(t);
    if(t>percurso)return percurso-acelerar(fim-inicio-t);
    return t-rampa/2;
  }
  const faseInicial=1.9;
  const apoioProximo=estrutura.quadris.E[0]+9;
  function pernas(p,q,marcha,peso){
    const apoio=marcha[1].pe;
    const livre=marcha[-1].pe;
    const sair=fase(q,inicio,inicio+5);
    const voltar=fase(q,fim-4,fim);
    const ar=sair*(1-voltar);
    const carga=(p.y+3)*.018;
    for(const s of [-1,1]){
      const pe={...(s>0?apoio:livre)};
      if(s<0){
        pe.perfil=misturar(.18,livre.perfil,fase(q,10,inicio)*(1-fase(q,fim,fim+5)));
        const primeiro=apoioProximo+curva([[14,0],[16,14],[17,36],[18,94],[19,194],[20,270]],q)-viagem(q)*avanco;
        const avancar=misturar(primeiro,livre.x,fase(q,inicio+3,inicio+5));
        pe.x=misturar(avancar,apoioProximo,voltar);
        pe.altura=livre.altura*ar+12*voltar*(1-voltar);
        pe.angulo=livre.angulo*ar*(1-fase(q,fim-4,fim-2));
      }else pe.perfil=misturar(1,apoio.perfil,peso);
      pe.pressao=misturar(.3+carga-s*p.momento*.005,pe.pressao,peso);
      p[s].pe=pe;
    }
    return assentar(p);
  }

  const guias={
    D:[[0,151],[10,151],[13,161],[18,151],[42,151],[46,160],[50,151],
       [58,151],[61,164],[65,76],[68,17],[70,32],[72,51],[74.5,13],
       [77,41],[79,30],[82,68],[84,90],[87,68],[90,74],[95,71],[99,75],
       [102,84],[107,157],[110,149],[113,151]],
    E:[[0,151],[10,151],[13,144],[18,151],[42,151],[47,139],[51,151],
       [59,151],[63,141],[68,167],[72,159],[76,164],[82,157],[86,181],
       [90,208],[94,204],[100,206],[104,193],[109,146],[113,151]]
  };
  function braco(q,s,marcha,peso,respira){
    const trilha=guias[s>0?'D':'E'];
    const ler=k=>curva(trilha,q+k)+1.7*respira;
    const ombro=ler(3),cotovelo=ler(2),punho=ler(1),mao=ler(0);
    const saida=102+33*Math.tanh((.22*(ombro-151)+.12*(cotovelo-151))/33);
    const atraso=10*Math.tanh((punho-mao)/21);
    const guia=misturar(mao,marcha.pulso,peso);
    const tubo={saida:misturar(saida,marcha.braco.saida,peso),
      final:misturar(mao+atraso,marcha.braco.final,peso),guia};
    const v=pontos=>curva(pontos,q);
    const dedos=s>0?v([[0,.08],[57,.08],[61,.4],[63,.54],[67,.08],[74,.03],
      [78,.09],[80,.28],[83,.8],[85,1],[101,1],[104,.64],[107,.10],[108.5,0],[109.5,0],[112,.08]]):
      v([[0,.08],[58,.08],[64,.35],[72,.25],[81,.2],[90,.65],[100,.61],[110,.08]]);
    const giro=s>0?v([[0,0],[58,0],[62,30],[63.5,69],[66,12],[68,-12],[72,22],
      [74.5,-14],[77,19],[80,45],[82,65],[85,14],[88,-5],[96,6],[102,0],
      [104,54],[107,21],[111,0]]):v([[0,0],[61,0],[68,14],[80,3],[90,22],[111,0]]);
    const estado={braco:tubo,pulso:guia,dedos:misturar(dedos,marcha.dedos,peso),
      giro:misturar(giro,marcha.giro,peso)};
    if(s>0){
      estado.aberta=v([[0,0],[63,0],[67,1],[78,1],[81,.48],[84,0]]);
      estado.leque=v([[0,0],[64,0],[68,.13],[72,-.07],[75,.1],[80,0]]);
      if(q>=76 && q<109){
        estado.sinal='polegar';
        estado.extensao=v([[76,0],[82,0],[84,.28],[87,1],[101,1],[104,.15],[105,0]]);
      }
    }
    return estado;
  }
  function momento(s,a,b,c){
    const {massa,braco}=MecanicaLedgr;
    return massa(braco([0,0],s*a-90,s*b-90),s*c-90,162);
  }
  function calcular(n){
    const q=Math.min(total,Math.max(0,n-1));
    const u=viagem(q);
    const marcha=caminhada.calcular(1+faseInicial+u);
    const peso=fase(q,11,19)*(1-fase(q,40,47));
    const v=pontos=>curva(pontos,q);
    const respira=q===total?0:sin(q*PI/15)*(1-peso);
    const p={deslocamento:(u-percurso/2)*avanco,momento:0};
    for(const s of [-1,1]){
      const mistura=fase(q,10,19)*(1-fase(q,39,48));
      p[s]=braco(q,s,marcha[s],mistura,respira);
      const a=p[s].braco;
      p.momento+=(momento(s,a.saida,a.final,a.guia)-momento(s,102,151,151))/2;
    }
    const base=(valor,canal)=>misturar(valor,marcha[canal],peso);
    p.x=base(v([[0,0],[9,0],[13,6],[43,2],[46,6],[50,0],[56,3],[61,4],[67,-5],
      [72,2],[75,-4],[81,0],[88,4],[96,1],[104,-2],[111,0]])-.055*p.momento,'x');
    p.r=base(2+v([[0,0],[10,0],[13,2],[43,0],[46,3],[50,-1],[55,2],
      [61,2],[67,-4],[72,-1],[75,-3],[82,1],[86,-2],[92,3],[99,2],[107,-1],[112,0]])
      -.035*p.momento,'r');
    p.y=base(-9.5+2*respira+v([[0,0],[9,0],[13,9],[17,0],[41,0],[45,10],[48,-2],[51,0],
      [58,0],[61,9],[67,-5],[71,3],[75,-3],[80,1],[83,8],[87,-6],[91,2],[95,0],
      [102,1],[106,5],[110,-1],[113,0]]),'y');
    p.sy=1;
    p.folhas=base(1.5*respira+v([[0,0],[12,-2],[16,4],[42,0],[45,-4],[49,3],[53,0],
      [62,-3],[68,6],[73,-2],[77,2],[84,-4],[89,5],[95,0],[107,-2],[111,1],[114,0]]),'folhas');
    p.olhar=base(v([[0,0],[8,0],[12,.42],[46,.28],[49,.96],[52,1],[56,0],[60,.04],
      [66,.26],[71,0],[80,0],[83,.55],[87,.45],[91,0],[99,0],[103,.22],[110,0]]),'olhar');
    p.abertura=base(v([[0,1],[5,1],[6,0],[7.6,1],[45,1],[46,.2],[48,1],[59,1],
      [61,.25],[64,1],[80,1],[82,0],[84,1],[105,1],[107,.1],[109,1]]),'abertura');
    const alegria=v([[0,0],[54,0],[59,.45],[62,.14],[67,1],[77,.62],[82,.17],[87,1],[95,.64],[101,.49],[110,0]]);
    p.elevacao=base(15*(1-p.abertura)-8*alegria,'elevacao');
    p.assimetria=v([[0,0],[47,0],[51,13],[56,3],[63,0],[69,-4],[80,0],[87,6],[94,0]]);
    p.arco=6*(1-p.abertura);p.foco=-2*alegria;
    p.giroSobrancelha=6*alegria;p.sorriso=.08*alegria;p.riso=.65*alegria;
    if(!pernas(p,q,marcha,peso))throw new RangeError('Apoio fora do alcance em '+q);
    return p;
  }
  MovimentosLedgr.sequencia=Object.assign(criarSequencia(total,calcular),{
    id:'sequencia',nome:'Sequência de gestos',caixa:[-542,-55,2100,1080],etapas:Object.freeze(etapas),
    fase:n=>etapas.findLast(e=>Math.max(0,n-1)>=e.inicio).nome,
    deslocamento:(t,direcao)=>caminhada.deslocamento((viagem(t*12)-percurso/2)/12,direcao)
  });
})();

(() => {
  'use strict';
  const M=MovimentosLedgr;
  const {sequencia:base,curva,estrutura:{assentar,avanco,criarSequencia}}=M;
  const medidas=Object.freeze({braco:134,perna:156});
  const desenho=q=>base.calcular(q+1);
  const neutro=desenho(0);
  const fase=(q,a,b)=>{
    const u=Math.min(1,Math.max(0,(q-a)/(b-a)));
    return u*u*(3-2*u);
  };
  const interpolar=(a,b,f)=>a+(b-a)*f;
  function encaixar(p,f){
    if(f===1)return p;
    if(f===0)return desenho(0);
    for(const k of Object.keys(neutro)){
      if(typeof neutro[k]==='number'&&k!=='deslocamento')p[k]=interpolar(neutro[k],p[k],f);
    }
    for(const s of [-1,1]){
      const a=neutro[s],b=p[s];
      for(const k of ['pulso','giro','dedos','aberta','leque','extensao']){
        if(k in b)b[k]=interpolar(a[k]??0,b[k],f);
      }
      for(const k of ['saida','final','guia'])b.braco[k]=interpolar(a.braco[k],b.braco[k],f);
      b.pe.pressao=interpolar(a.pe.pressao,b.pe.pressao,f);
    }
    return p;
  }

  function marcha(q,passos){
    const extra=(passos-4)*6;
    const ciclos=extra<0?(q<22?0:extra):Math.min(extra,12*Math.max(0,Math.floor((q-22)/12)));
    return {t:q-ciclos,dx:ciclos*avanco};
  }
  function andar(q,bloco){
    const {t,dx}=marcha(q+7,bloco.passos);
    const p=desenho(t);
    const delta=p.deslocamento+12*avanco+dx;
    if(t<10||dx<(bloco.passos-4)*6*avanco){p.abertura=1;p.arco=0;p.elevacao=0}
    const ajuste=1-fase(Math.min(t-7,51-t),4,10);
    return {pose:encaixar(p,fase(t,7,10)*(1-fase(t,47,51))),delta,ajuste};
  }
  function correr(q){
    const t=q*44/38,passo=andar(t,{passos:4}),p=passo.pose;
    const impulso=fase(t,4,13)*(1-fase(t,31,41));
    const voo=[13,19,25,31].reduce((h,pico)=>Math.max(h,1-((t-pico)/1.72)**2),0);
    p.y-=31*voo+3*impulso;p.r+=1.5*impulso;
    p.folhas+=5*voo;p.olhar+=.48*impulso;
    p.giroSobrancelha-=8*impulso;
    for(const s of [-1,1]){
      const a=p[s],balanco=k=>Math.cos((t-13-k)*Math.PI/6);
      a.pe.altura+=31*voo;a.pe.pressao*=1-voo;
      a.braco.saida=interpolar(a.braco.saida,122-17*balanco(-1),impulso);
      a.braco.final=interpolar(a.braco.final,146-41*balanco(0),impulso);
      a.pulso=a.braco.guia=interpolar(a.pulso,146-41*balanco(.55),impulso);
      a.dedos=interpolar(a.dedos,.94,impulso);
    }
    return passo;
  }
  function equilibrio(q,acao,ligado){
    const t=acao==='tropecar'?q:ligado?q+12:Math.max(0,q-6)+12;
    const p=desenho(0);
    const carga=k=>curva([[0,0],[3,-.14],[7,1.15],[10,.88],[12,1],[16,.4],
      [20,-.35],[24,.14],[28,-.04],[32,0]],t+k);
    const f=carga(0),susto=fase(t,3,8)*(1-fase(t,16,24));
    p.x=12*f;p.r+=20*f;
    p.y+=curva([[0,0],[3,5],[7,-3],[12,2],[16,7],[21,-3],[28,0]],t);
    p.folhas=6*carga(-1)*(1-fase(t,29,32));p.abertura+=.1*susto;
    p.elevacao=-12*susto;p.olhar=.8*susto;p.assimetria=9*susto;
    p.fechar=susto;p.labio=bocas.surpreso;
    for(const s of [-1,1]){
      const a=p[s],guia=k=>151-(s>0?72:63)*carga(k);
      a.braco.saida=102-23*carga(1.5);
      a.braco.final=guia(.5);a.pulso=a.braco.guia=guia(0);
      a.aberta=susto;a.giro=susto*27;
      a.pe.pressao+=s*.14*f;
    }
    const livre=p[-1].pe;
    const recuo=fase(t,4,9)*(1-fase(t,13,18));
    livre.altura=19*recuo;livre.x-=32*recuo;
    const peso=acao==='recuperar'&&!ligado?fase(q,0,6):1;
    const mistura=peso*fase(t,0,2);
    p.fechar*=mistura;
    livre.altura*=mistura;livre.x=interpolar(neutro[-1].pe.x,livre.x,mistura);
    return encaixar(p,mistura);
  }
  function pausa(q,n){
    const p=desenho(0);
    const ar=Math.sin(q*Math.PI/15)*fase(q,0,4)*(1-fase(q,n-4,n));
    p.y-=2*ar;p.folhas+=1.3*ar;
    const janela=fase(q,0,4)*(1-fase(q,n-4,n));
    const atencao=curva([[0,0],[6,0],[9,.34],[19,.34],[23,0],[39,0],[43,-.46],[54,-.46],[58,0]],q%64);
    p.olhar=atencao*janela;
    p.r+=.6*ar+atencao*janela;
    p.x+=2*ar;
    const piscar=[5.5,41,69,110].reduce((v,t)=>t+2<n?Math.max(v,fase(q,t-1.5,t)*(1-fase(q,t,t+2))):v,0);
    p.abertura=1-piscar;p.arco=6*piscar;p.elevacao=12*piscar;
    return p;
  }
  function aceno(q,ligado){
    const p=desenho(54+Math.min(24,q));
    if(q>24){
      const d=p[1],u=q-24;
      delete d.sinal;
      const descer=k=>fase(u+k,1,10);
      d.braco.saida=interpolar(d.braco.saida,102,descer(3));
      d.braco.final=interpolar(d.braco.final,151,descer(1));
      d.pulso=d.braco.guia=interpolar(d.pulso,151,descer(0));
      d.aberta=1-fase(u,1,8);
      d.giro=curva([[0,d.giro],[4,55],[9,0]],u);
    }
    return encaixar(p,fase(q,0,4)*(ligado?1:1-fase(q,30,36)));
  }
  function confirmar(q,ligado){
    if(ligado)return encaixar(desenho(78+q),1-fase(q,32,36));
    const p=desenho(84+Math.max(0,q-10));
    if(q<10){
      const d=p[1];
      const levantar=k=>fase(q+k,4,10);
      d.braco.saida=interpolar(102,d.braco.saida,levantar(3));
      d.braco.final=interpolar(151,d.braco.final,levantar(1));
      d.pulso=d.braco.guia=interpolar(151,d.pulso,levantar(0));
      d.dedos=curva([[0,.08],[2,0],[3,0],[7,.44],[10,d.dedos]],q);
      if(q<2.5)delete d.sinal;
      d.extensao*=fase(q,8,10);
      d.giro=curva([[0,0],[3,0],[7,56],[10,d.giro]],q);
      p.y+=6*Math.sin(Math.PI*q/10);
      p.abertura=1-.8*Math.sin(Math.PI*fase(q,4,9));
    }
    return encaixar(p,fase(q,0,2)*(1-fase(q,36,40)));
  }
  function apontar(q){
    const p=desenho(0),d=p[1],e=p[-1],v=chaves=>curva(chaves,q);
    const direcao=k=>curva([[0,151],[5,151],[7,162],[12,78],[15,93],
      [18,89],[24,90],[27,95],[32,155],[36,151]],q+k);
    d.braco.saida=102+.29*(direcao(3)-151);
    d.braco.final=direcao(1);
    d.pulso=d.braco.guia=direcao(0);
    d.dedos=v([[0,.08],[4,.08],[6,0],[7,0],[11,.8],[13,1],[26,1],[32,0],[33,0],[36,.08]]);
    d.giro=v([[0,0],[7,0],[10,45],[15,0],[24,0],[29,35],[32,0]]);
    if(q>=6.5&&q<32.5){
      d.sinal='apontar';
      d.extensao=v([[0,0],[11,0],[15,1],[24,1],[28,0]]);
    }
    const apoio=v([[0,0],[4,0],[8,-.16],[14,1],[18,.86],[24,.9],[32,-.06],[36,0]]);
    e.braco.saida+=11*apoio;e.braco.final+=36*apoio;
    e.pulso=e.braco.guia=e.braco.final;e.dedos+=.38*apoio;
    p.olhar=v([[0,0],[1,0],[5,1],[19,1],[23,.32],[26,.82],[32,0]]);
    p.x=11*apoio;p.r+=2.7*apoio;
    p.y+=v([[0,0],[4,0],[7,8],[13,-3],[18,1],[26,0],[31,4],[36,0]]);
    p.folhas=v([[0,0],[8,-2],[15,4],[21,1],[31,-2],[36,0]]);
    p.assimetria=9*p.olhar;p.elevacao=-6*apoio;
    p.sorriso=.06*apoio;p.riso=.27*Math.max(0,apoio);
    d.pe.pressao+=.12*apoio;e.pe.pressao-=.12*apoio;
    return p;
  }
  function comemorar(q){
    const p=desenho(0),v=chaves=>curva(chaves,q);
    const voo=Math.max(0,1-((q-12)/5)**2);
    const salto=156*voo;
    const carga=v([[0,0],[2,0],[5,1],[7,0],[17,0],[18.5,1],[22,-.22],[26,0]]);
    p.sy=1-.058*carga+.035*v([[0,0],[5,0],[7,1],[11,0],[15,.3],[17,0]]);
    p.y+=12*carga-salto;
    p.r+=v([[0,0],[5,2],[9,-1],[13,-2],[17,0],[19,2],[24,-1],[30,0]]);
    p.folhas=v([[0,0],[6,-5],[9,2],[13,11],[17,6],[20,-4],[24,3],[29,0]]);
    p.abertura=v([[0,1],[3,1],[5,.08],[8,1],[10,1],[12,0],[14,0],[16,1],[18,.15],[21,1]]);
    p.olhar=v([[0,0],[4,.16],[9,-.2],[14,0],[19,.18],[24,0]]);
    const riso=v([[0,0],[5,.12],[9,.82],[12,1],[16,.8],[19,.38],[22,.82],[27,.45],[32,0]]);
    p.elevacao=14*carga-12*riso;p.arco=14*(1-p.abertura);
    p.giroSobrancelha=9*riso;p.sorriso=.1*riso;p.riso=riso;p.foco=-3*riso;
    for(const s of [-1,1]){
      const a=p[s],pe=a.pe;
      const inclinar=voo*(1-fase(q,13,16));
      pe.angulo=(s>0?7:-6)*inclinar;
      const {c,r,dy}=M.estrutura.apoioDoTenis(pe.angulo);
      pe.x+=s*12*voo-143*r;
      pe.altura=salto+143*(1-c)-dy+(s>0?9:5)*voo;
      pe.pressao=.183+.6*carga-.18*voo;
      const guia=k=>curva([[0,151],[3,151],[5,163],[8,98],[11,36],[13,31+s*3],
        [17,44],[19,69],[22,40+s*13],[25,62],[30,154],[32,151]],q+k);
      a.pulso=a.braco.guia=guia(0);
      a.braco.final=guia(0)+.67*(guia(1)-guia(0));
      a.braco.saida=102+.23*(guia(3)-151);
      a.dedos=v([[0,.08],[4,.18],[7,.32],[10,.82],[12,1],[24,1],[28,.47],[32,.08]]);
      a.giro=v([[0,0],[5,15],[8,42],[12,-8],[17,9],[23,-5],[28,38],[32,0]]);
    }
    return p;
  }

  const bilaterais={
    cintura:{
      duracao:36,saida:64,dedos:.83,aberta:0,giro:24,
      mao:[[0,151],[5,136],[11,226],[14,215],[24,215],[30,142],[34,151]],
      carga:[[0,0],[4,5],[11,-4],[15,0],[24,-1],[29,4],[35,0]],
      giroCapa:[[0,0],[5,-2],[12,4],[17,2],[24,3],[31,-1],[35,0]]
    },
    ombros:{
      duracao:32,saida:119,dedos:.16,aberta:1,giro:46,
      mao:[[0,151],[4,164],[10.5,40],[13,52],[18,55],[21,48],[28,158],[31,151]],
      carga:[[0,0],[5,7],[10,-6],[14,-3],[19,-4],[25,7],[31,0]],
      giroCapa:[[0,0],[5,2],[11,-4],[16,-3],[22,1],[27,3],[31,0]]
    },
    apresentar:{
      duracao:40,saida:103,dedos:.12,aberta:.88,giro:19,
      mao:[[0,151],[6,174],[13,79],[16,94],[23,97],[28,89],[36,158],[39,151]],
      carga:[[0,0],[6,8],[13,-5],[17,1],[24,-1],[31,3],[39,0]],
      giroCapa:[[0,0],[6,-2],[13,3],[19,1],[25,-2],[33,1],[39,0]]
    }
  };
  function atuarComDuasMaos(q,acao){
    const p=desenho(0),b=bilaterais[acao],n=b.duracao;
    const manter=t=>fase(t,4,11)*(1-fase(t,n-10,n-2));
    const v=manter(q),duvida=acao==='ombros',firme=acao==='cintura';
    for(const s of [-1,1]){
      const a=p[s],t=q-(s<0?1:0),f=manter(t);
      const direcao=k=>curva(b.mao,t+k)+(duvida?9*s*f:0);
      a.braco.saida=interpolar(102,b.saida,manter(t+3))+.1*(direcao(2)-direcao(0))*fase(t,0,3);
      a.pulso=a.braco.guia=direcao(0);
      a.braco.final=direcao(0)+14*Math.tanh((direcao(1)-direcao(0))/22);
      a.dedos=interpolar(.08,b.dedos,f);
      a.aberta=b.aberta*f;a.giro=b.giro*f;
      a.leque=f*(firme?0:.08);
      a.pe.pressao+=.012*curva(b.carga,q)-s*.025*curva(b.giroCapa,q);
    }
    p.x=curva(b.giroCapa,q)*1.5;
    p.r+=curva(b.giroCapa,q);
    p.y+=curva(b.carga,q);
    p.sy+=v*(duvida?-.047:.012);
    p.folhas=-.55*curva(b.carga,q-1);
    p.olhar=curva([[0,0],[4,.58],[10,0],[17,-.45],[22,.14],[n-3,0]],q);
    p.elevacao=v*(duvida?-10:firme?3:-6);
    p.assimetria=v*(duvida?11:firme?-9:3);
    p.abertura=1-v*(firme?.18:0)-.76*fase(q,3,5)*(1-fase(q,5,7));
    p.riso=v*(duvida?0:firme?.13:.58);
    p.sorriso=.05*v;
    return p;
  }
  const contatos={cruzar:40,palmas:40,queixo:40,cocar:44};
  function contato(q,acao){
    const p=desenho(0),n=contatos[acao];
    const sustentar=t=>fase(t,4,14)*(1-fase(t,n-14,n-3));
    const f=sustentar(q),palmas=acao==='palmas',cruzar=acao==='cruzar',pensar=acao==='queixo';
    const batida=palmas?curva([[0,0],[10,0],[12,.58],[13,1],[16,0],[18,.58],
      [19,1],[22,0],[24,.58],[25,1],[29,0]],q):0;
    const toque=acao==='cocar'?curva([[0,0],[14,0],[17,1],[21,-1],[25,1],[29,0]],q):0;
    for(const s of [-1,1]){
      const a=p[s],t=q-(cruzar&&s>0?2:0);
      const [saida,mao,dedos,giro]=cruzar?[s>0?105:233,s>0?262:244,.25,18]:
        palmas?[s>0?100:124+71*batida,222+36*batida+s*6,.12,48]:
        pensar&&s>0?[108,256,.61,14]:
        !pensar&&s>0?[53+toque*4,-27+toque*5,.84,16]:[93,182,.52,24];
      const peso=palmas?u=>fase(u,3,10)*(1-fase(u,29,38)):sustentar;
      const v=peso(t);
      a.braco.saida=interpolar(102,saida,peso(t+2));
      a.pulso=a.braco.guia=interpolar(151,mao,v);
      const dobra=s<0?0:cruzar?20:palmas?10*batida:pensar?18:0;
      const desvio=interpolar(151,mao,peso(t+.55))-a.pulso+dobra*v;
      a.braco.final=a.pulso+Math.min(24,desvio);
      a.dedos=interpolar(.08,dedos,v);a.giro=giro*v;
      a.pe.pressao+=.05*(batida+s*f);
    }
    p.r+=f*(pensar?3:cruzar?-1:2)+toque;
    p.y+=6*fase(q,0,3)*(1-fase(q,3,7))+4*batida+f*(cruzar?-4:3);
    p.olhar=(pensar?-.8:.56)*sustentar(q+3);
    p.assimetria=(palmas?2:12)*f;p.riso=palmas?.64*f:0;
    p.abertura-=.75*fase(q,2,4)*(1-fase(q,4,6));
    return p;
  }
  const gestos=new Set(['acenar','joinha','apontar','comemorar',...Object.keys(bilaterais)]);
  function passagem(p,antes,depois,t){
    if(!antes||!depois||antes==='acenar'&&depois==='joinha')return;
    const maos=gestos.has(antes)&&gestos.has(depois);
    if(!maos&&!(antes==='olhar'&&gestos.has(depois)))return;
    const peso=k=>fase(t+k,-10,0)*(1-fase(t+k,0,9));
    const f=peso(0);
    p.olhar=interpolar(p.olhar,depois==='apontar'?.88:.3,f);
    p.assimetria=interpolar(p.assimetria,5,f);
    p.riso=interpolar(p.riso,maos?.38:.12,f);
    p.elevacao=interpolar(p.elevacao,-5,f);
    if(!maos)return;
    const a=p[1],alvo=depois==='acenar'?80:96;
    a.braco.saida=interpolar(a.braco.saida,86,peso(2));
    a.braco.final=interpolar(a.braco.final,alvo,peso(1));
    a.pulso=a.braco.guia=interpolar(a.pulso,alvo,f);
    a.giro=interpolar(a.giro,21,f);
    if(bilaterais[antes]&&bilaterais[depois]){
      const outra=p[-1];
      outra.braco.saida=interpolar(outra.braco.saida,104,peso(2));
      outra.braco.final=interpolar(outra.braco.final,112,peso(1));
      outra.pulso=outra.braco.guia=interpolar(outra.pulso,112,f);
    }
    p.r-=1.6*f;p.x-=3*f;
  }
  const expressoes={auto:'Natural',alegre:'Alegre',entusiasmado:'Entusiasmado',curioso:'Curioso',
    desconfiado:'Desconfiado',preocupado:'Preocupado',confuso:'Confuso',surpreso:'Surpreso',
    pensativo:'Pensativo',confiante:'Confiante',aliviado:'Aliviado',piscar:'Piscadinha',foco:'Concentrado'};
  const intencoes={
    entusiasmado:[-17,3,9,.1,1.08,1],
    desconfiado:[9,14,-10,-.85,.64,0],
    preocupado:[-5,2,-20,.25,.93,0],
    confuso:[2,16,-9,.55,.89,0],
    surpreso:[-11,0,3,0,1.12,0],
    pensativo:[2,-11,-6,-.68,.8,0],
    confiante:[5,-9,1,.18,.8,.23],
    aliviado:[-3,0,5,0,.85,.4],
    piscar:[-3,-6,5,.12,1,.35]
  };
  const bocas={desconfiado:[36,-3,0,-6],preocupado:[37,-24,0,0],
    confuso:[32,-10,0,9],surpreso:[17,0,40,-2],pensativo:[24,3,0,4]};
  function prepararRosto(m){
    const original=m.expressao,livro=m.el.livro;
    const tinta=id=>m.personagem.querySelector('use[stroke="#020202"][href="#'+m.el[id].id+'"]');
    tinta('luvaE').after(tinta('luvaD'));
    const antebraco=tinta('bracoD').cloneNode(false);
    antebraco.setAttribute('data-antebraco','D');
    antebraco.setAttribute('stroke-dasharray',[medidas.braco,2*medidas.braco].join(' '));
    antebraco.setAttribute('stroke-dashoffset','-62');
    tinta('bracoE').before(antebraco);
    const boca=livro.querySelector('[data-parte=boca]'),queixo=livro.querySelector('[data-parte=queixo]');
    const labio=M.criarSVG(boca.parentNode,'path',{fill:'#020202',stroke:'#020202','stroke-width':7,'stroke-linejoin':'round'});
    m.expressao=p=>{
      original(p);
      const [l,c,h,g]=p.labio||[45,0,0,0],f=p.fechar||0;
      const troca=fase(f,.32,.66),forma=fase(f,.36,1);
      const w=interpolar(45,l,forma),y=430+12*forma,a=forma*(g-4);
      boca.setAttribute('opacity',1-troca);
      queixo.setAttribute('opacity',1-troca);
      if(f)boca.setAttribute('transform','translate(573 425) scale(1 '+(1-.94*fase(f,0,.65))+') translate(-573 -425)');
      labio.setAttribute('opacity',troca);
      if(h){
        const r=h*forma*.54;
        labio.setAttribute('d','M'+[573-w,y]+' C'+[573-w,y-1.33*r,573+w,y-1.33*r,573+w,y]+
          ' C'+[573+w,y+1.33*r,573-w,y+1.33*r,573-w,y]+'Z');
      }else labio.setAttribute('d','M'+[573-w,y-a]+' Q'+[573,y+c*forma,573+w,y+a]+
        ' Q'+[573,y+c*forma,573-w,y-a]+' Z');
    };
    return m;
  }
  function expressao(p,b,q){
    const f=fase(q,0,Math.min(4,b.duracao/2))*(1-fase(q,Math.max(b.duracao-4,b.duracao/2),b.duracao));
    if(b.acao==='apontar'){
      const foco=fase(q,2,6)*(1-fase(q,21,29));
      p.abertura-=.13*foco;p.giroSobrancelha-=6*foco;
    }
    if(b.acao==='acenar')p.assimetria+=6*f*Math.sin(q*Math.PI/12);
    if(b.acao==='joinha'){
      const t=q-(b.ligado?14:18);
      p.piscada=-.94*fase(t,-2,0)*(1-fase(t,0,2));
    }
    if(b.expressao==='alegre'){
      p.riso+=(1-p.riso)*.65*f;p.elevacao-=6*f;p.giroSobrancelha+=5*f;
    }else if(b.expressao==='curioso'){
      p.assimetria=interpolar(p.assimetria,15,f);p.olhar=interpolar(p.olhar,.8,f);
      p.foco-=3*f;p.riso*=1-.6*f;
    }else if(b.expressao==='foco'){
      p.abertura*=1-.24*f;p.elevacao+=7*f;p.giroSobrancelha-=9*f;p.riso*=1-.9*f;
    }else if(intencoes[b.expressao]){
      const [altura,assimetria,giro,olhar,abertura,riso]=intencoes[b.expressao];
      const t=q-b.duracao/2;
      p.elevacao=interpolar(p.elevacao,altura,f);
      p.assimetria=interpolar(p.assimetria,assimetria,f);
      p.giroSobrancelha=interpolar(p.giroSobrancelha,giro,f);
      p.olhar=interpolar(p.olhar,olhar,f);
      p.abertura*=interpolar(1,abertura,f);
      p.riso=interpolar(p.riso,riso,f);
      if(b.expressao==='piscar'){
        const piscar=f*fase(t,-2,0)*(1-fase(t,0,2.5));
        p.abertura=interpolar(p.abertura,1,piscar);
        p.piscada=-piscar;
      }
      if(b.expressao==='aliviado'){
        const respirar=f*fase(t,-6,-1)*(1-fase(t,1,6));
        p.abertura*=1-respirar;p.arco+=10*respirar;p.elevacao+=8*respirar;
      }
      if(b.expressao==='pensativo')p.foco-=7*f;
      if(bocas[b.expressao]){
        p.labio=bocas[b.expressao];p.fechar=f;
      }
    }
  }
  const tipos={
    comemorar:'Comemorar',
    cintura:'Mãos na cintura',ombros:'Dar de ombros',apresentar:'Apresentar',
    cruzar:'Cruzar os braços',palmas:'Bater palmas',queixo:'Mão no queixo',cocar:'Coçar a cabeça',
    caminhar:'Caminhar',olhar:'Olhar',acenar:'Acenar',apontar:'Apontar',joinha:'Joinha',pausa:'Pausa',
    correr:'Correr',tropecar:'Tropeçar',recuperar:'Recuperar o equilíbrio',entrar:'Entrar em cena',sair:'Sair de cena'
  };
  function validar(b){
    if(!b||!Object.hasOwn(tipos,b.acao))throw Error('Ação desconhecida');
    const {acao,passos=4,quadros=12}=b;
    if(acao==='caminhar'){
      if(![2,4,6,8].includes(passos))throw Error('Escolha 2, 4, 6 ou 8 passos');
      const ritmo=b.ritmo??1;
      if(![1,2].includes(ritmo))throw Error('Ritmo de caminhada inválido');
      return {acao,passos,ritmo};
    }
    if(acao==='pausa'){
      if(!Number.isInteger(quadros)||quadros<3||quadros>120)throw Error('Pausa de 0,25 a 10 segundos');
      return {acao,quadros};
    }
    return {acao};
  }
  function montarCena(acoes){
    if(!Array.isArray(acoes)||!acoes.length)throw Error('Inclua uma ação');
    const blocos=acoes.map(a=>{
      const b=validar(a),expressao=a.expressao??'auto';
      if(!Object.hasOwn(expressoes,expressao))throw Error('Expressão desconhecida');
      return {...b,expressao};
    });
    let total=0,distancia=0;
    const etapas=blocos.map((b,i)=>{
      const ligado=b.acao==='acenar'&&blocos[i+1]?.acao==='joinha'||
        b.acao==='joinha'&&blocos[i-1]?.acao==='acenar';
      const emenda=b.acao==='tropecar'&&blocos[i+1]?.acao==='recuperar'||
        b.acao==='recuperar'&&blocos[i-1]?.acao==='tropecar';
      const corte=b.acao==='entrar'&&i===0||b.acao==='sair'&&i===blocos.length-1?18:0;
      const duracao=contatos[b.acao]??bilaterais[b.acao]?.duracao??{correr:38,entrar:68-corte,sair:68-corte,
        tropecar:emenda?12:32,recuperar:emenda?20:26,comemorar:32,caminhar:(20+6*b.passos)*b.ritmo,olhar:14,acenar:ligado?24:36,
        joinha:ligado?36:40,apontar:36,pausa:b.quadros}[b.acao];
      const etapa={...b,inicio:total,distancia,duracao,ligado,emenda,corte,nome:tipos[b.acao]};
      total+=duracao;
      distancia+=(b.passos??({correr:4,entrar:8,sair:8}[b.acao]??0))*6*avanco;
      return Object.freeze(etapa);
    });
    const margem=48*avanco;
    const entrada=blocos[0].acao==='entrar'?margem:0,saida=blocos.at(-1).acao==='sair'?margem:0;
    const indice=n=>etapas.findLastIndex(b=>b.inicio<=Math.max(0,n-1)+1e-8);
    function calcular(n){
      const i=indice(n),b=etapas[i],q=Math.max(0,Math.min(b.duracao,n-1-b.inicio));
      let pose,delta=0,ajuste=1;
      switch(b.acao){
        case 'entrar':case 'sair':({pose,delta,ajuste}=andar(q+(b.acao==='entrar'?b.corte:0),{passos:8}));break;
        case 'correr':({pose,delta,ajuste}=correr(q));break;
        case 'tropecar':case 'recuperar':pose=equilibrio(q,b.acao,b.emenda);break;
        case 'cruzar':case 'palmas':case 'queixo':case 'cocar':pose=contato(q,b.acao);break;
        case 'cintura':case 'ombros':case 'apresentar':pose=atuarComDuasMaos(q,b.acao);break;
        case 'comemorar':pose=comemorar(q);break;
        case 'caminhar':({pose,delta,ajuste}=andar(q/b.ritmo,b));break;
        case 'olhar':pose=encaixar(desenho(44+q),fase(q,0,4)*(1-fase(q,9,14)));break;
        case 'acenar':pose=aceno(q,b.ligado);break;
        case 'joinha':pose=confirmar(q,b.ligado);break;
        case 'apontar':pose=apontar(q);break;
        case 'pausa':pose=pausa(q,b.duracao);break;
      }
      expressao(pose,b,q);
      passagem(pose,etapas[i-1]?.acao,b.acao,q);
      passagem(pose,b.acao,etapas[i+1]?.acao,q-b.duracao);
      pose.deslocamento=b.distancia+delta-(distancia+entrada-saida)/2;
      pose.r=interpolar(pose.r,7.6+.43*(pose.r-2),ajuste);
      pose.medidas=medidas;
      pose.y-=8*ajuste+(medidas.perna-MecanicaLedgr.P);
      if(!['caminhar','correr','entrar','sair'].includes(b.acao))pose[-1].pe.perfil=neutro[-1].pe.perfil;
      if(!assentar(pose))throw Error('Apoio fora do alcance em '+b.nome+' '+q);
      return pose;
    }
    const largura=1280+distancia-entrada-saida;
    const modelo=criarSequencia(total,calcular),preparar=modelo.preparar;
    return Object.assign(modelo,{
      preparar:(el,svg)=>prepararRosto(preparar(el,svg)),
      nome:'Cena do mascote',id:'sequencia',caixa:blocos.some(b=>b.acao==='comemorar')?[M.meio-largura/2,-225,largura,1250]:[M.meio-largura/2,-55,largura,1080],
      etapas:Object.freeze(etapas),indice,fase:n=>etapas[indice(n)].nome,
      deslocamento:(t,d)=>calcular(t*12+1).deslocamento*(d==='esquerda'||d<0?-1:1)
    });
  }
  M.montarCena=montarCena;
  M.expressoes=Object.freeze(expressoes);
  M.acoes=Object.freeze(tipos);
})();

(() => {
 const M=MovimentosLedgr;
 const misturar=(a,b,f)=>a+(b-a)*f;
 const fase=(t,a,b)=>{const v=Math.max(0,Math.min(1,(t-a)/(b-a)));return v*v*(3-2*v)};
 const janela=(q,a,b,c,d)=>fase(q,a,b)*(1-fase(q,c,d));
 function rosto(p,o={}){
  if(o.sobrancelhas!=null)p.elevacao+=o.sobrancelhas;
  if(o.olhos!=null)p.abertura*=o.olhos;
  if(o.boca!=null){p.riso=o.boca;p.fechar*=1-o.boca;if(!p.fechar)p.fechar=0}
  if(o.olhar!=null)p.olhar=o.olhar;
 }
 function agir(origem,calcular,total=origem.total){
  const modelo=M.estrutura.criarSequencia(total,calcular);
  return Object.assign(modelo,{preparar:origem.preparar,caixa:origem.caixa,id:'sequencia',nome:'Atuação',fase:origem.fase});
 }
 function gesto(acao,expressao='auto',ajustes={},original=false){
  const base=M.montarCena([{acao,expressao,quadros:48}]);
  if(original)return base;
  const cena=agir(base,n=>{
   const p=base.calcular(n),q=n-1;
   if(acao==='cruzar'){
    const f=janela(q,5,14,26,35);
    const a=p[-1];a.braco.saida-=21*f;a.braco.final-=5*f;
    a.pulso=a.braco.guia-=6*f;
    a.dedos+=.28*f;
   }
   rosto(p,ajustes);
   return p;
  });
  cena.acao=acao;return cena;
 }
 function trocar(a,n,b){
  const volta=a.acao==='sair'||(a.acao!=='entrar'&&n<=a.total/2),alvo=volta?0:a.total;
  const duracao=Math.max(3,Math.ceil(1.5*Math.abs(n-alvo)));
  const destino=a.calcular(1+alvo).deslocamento-b.calcular(1).deslocamento;
  return agir(a,i=>{
   const q=i-1;
   if(q<duracao)return a.calcular(1+misturar(n,alvo,fase(q,0,duracao)));
   const p=b.calcular(1+q-duracao);p.deslocamento+=destino;return p;
  },duracao+b.total);
 }
 LedgrAtor={misturar,fase,janela,rosto,agir,gesto,trocar};
})();


(() => {
 const {min,max}=Math,limite=(x,a,b)=>max(a,min(b,x));
 const M=MovimentosLedgr.estrutura,inclina=.148,eixo=571.35;
 function frente(x,y){
  const X=x-inclina*(y-450);
  const cima=265-.18*(x-355)-y,baixo=y-(643-.176*(x-412)),d=limite(max(cima,baixo)/50,0,1);
  const L=377-85*d,R=730-42*d,novoL=324+9*d,novoR=712-9*d;
  const novo=X<L?novoL-(L-X)*.06:novoL+(X-L)/(R-L)*(novoR-novoL);
  return [novo+inclina*(y-450)-x,.032*(x-560)];
 }
 const grau=p=>{const v=p.vira||0;return v<=1?v:2-v};
 const espelhado=p=>(p.vira||0)>1;
 function pousar(p){
  const v=grau(p);
  if(!v)return p;
  p.x+=22*v;p.r+=v*(9.2-p.r);
  const c=p.cara;c.giro=v;c.gx*=1-.35*v;
  return p;
 }
 function ombro(p,l,v){
  const [x,y]=M.ombros[l],[dx,dy]=frente(x,y),ponto=M.torso(null,p);
  const a=ponto(x,y),b=ponto(x+v*(dx+(l==='D'?12:-13)),y+v*dy);
  return [b[0]-a[0],b[1]-a[1]];
 }
 function instalar(svg,ator){
  const pes=Object.fromEntries(['E','D'].map(l=>[l,[...ator.querySelectorAll('use[href$="-tenis'+l+'"]')]]));
  const bracos=Object.fromEntries(['E','D'].map(l=>[l,[...ator.querySelectorAll('use[href$="-braco'+l+'"],use[href$="-luva'+l+'"],[data-rastro="'+l+'"]')]]));
  let virado=false;
  const contatos=[...svg.querySelectorAll(':scope > ellipse')];
  return p=>{
   const v=grau(p),lado=espelhado(p);
   for(const [l,s] of [['E',-1],['D',1]])for(const u of pes[l]){
    if(v)u.setAttribute('transform','translate('+p[s].pe.x+' 0) scale('+(1-.36*v)+' 1) translate('+(-p[s].pe.x-41*v)+' 0)');
    else u.removeAttribute('transform');
   }
   if(v||virado)for(const l of ['E','D']){
    const desloca=v?'translate('+ombro(p,l,v)+')':'';
    for(const u of bracos[l]){
     const antes=/-luva/.test(u.getAttribute('href')||'')?(u.getAttribute('transform')||'').replace(u.dataset.giro||'\0',''):'';
     u.setAttribute('transform',(desloca+' '+antes).trim());u.dataset.giro=desloca;
    }
   }
   virado=!!v;
   if(lado){
    ator.setAttribute('transform','translate('+(p.deslocamento+2*eixo)+' 0) scale(-1 1)');
    for(const c of contatos)c.setAttribute('cx',2*(p.deslocamento+eixo)-c.getAttribute('cx'));
   }
  };
 }
 LedgrGiro={PARADA:.36,frente,grau,espelhado,pousar,instalar,eixo};
})();

(() => {
 const {misturar:m}=LedgrAtor,{min,max}=Math;
 const poses={
  solta:[102,151,151,.08,0,0,0],
  peito:[112,262,248,.2,16,.5,0],
  queixo:[108,274,256,.72,14,0,0],
  boca:[92,290,276,.12,20,.7,0],
  cabeca:[50,-40,-24,.16,20,.85,0],
  cabecaFora:[54,-14,2,.16,20,.85,0],
  encosto:[86,88,66,.1,18,.7,0],
  cintura:[64,222,212,1,24,0,0],
  aflita:[104,246,232,.62,34,0,0],
  barriga:[120,236,224,.18,18,.6,0],
  arminha:[84,92,90,1,0,0,1],
  segredo:[134,306,296,.1,24,.7,0],
  ombros:[116,62,52,.1,40,1,0]
 };
 const campos=['1','2','3','D','G','A','I'];
 const chaves={};
 for(const l of ['E','D']){chaves['w'+l]=0;campos.forEach((c,i)=>{chaves['l'+l+c]=i<3?0:poses.solta[i]})}
 const pose=(lado,nome,peso=1)=>Object.fromEntries([['w'+lado,peso],...campos.map((c,i)=>['l'+lado+c,i<3?(poses[nome][i]-poses.solta[i])*peso:poses[nome][i]])]);
 const livres=new Set(['rosto','espera','esperar','pausa','duvidar','descobrir','preocupar']);
 function aplicar(p,tipo){
  if(!livres.has(tipo))return;
  for(const [l,s] of [['E',-1],['D',1]]){
   const c=p.cara,w=min(1,max(0,c['w'+l]));
   if(w<.002&&Math.abs(c['l'+l+'2'])<.01||s>0&&(p.peca?.segurando||p.peca?.carga))continue;
   const a=p[s],v=k=>c['l'+l+k];
   const [b1,b2,b3]=poses.solta;
   a.braco.saida=m(a.braco.saida,b1,w)+v('1');
   a.braco.final=m(a.braco.final,b2,w)+v('2');
   a.pulso=a.braco.guia=a.braco.final+max(-25,min(25,m(a.pulso,b3,w)+v('3')-a.braco.final));
   a.dedos=max(0,min(1,m(a.dedos,v('D'),w)));
   a.giro=m(a.giro,v('G'),w);a.aberta=max(0,min(1,m(a.aberta||0,v('A'),w)));
   const aponta=max(0,min(1,v('I')*w));
   if(aponta>.01){a.sinal='apontar';a.extensao=aponta;a.aberta*=1-aponta}
  }
 }
 LedgrLuvas={poses,chaves,pose,aplicar};
})();

(() => {
 const criar=MovimentosLedgr.criarSVG,{misturar:m,fase}=LedgrAtor;
 const {pose:mao}=LedgrLuvas;
 const {PI,sin,cos,sqrt,abs,min,max,atan2}=Math;
 const tinta='#020202',meio=573,altura=385,declive=.139;
 const n=v=>Math.round(v*100)/100;

 const sereno={
  ew:1,eh:1,ey:0,lidE:0,lidD:0,angE:0,angD:0,bolsaE:0,bolsaD:0,globo:0,pup:.45,gx:.5,gy:-.06,
  bE:0,bD:0,rE:0,rD:0,arco:1,
  mx:0,my:0,mw:49,mc:25,mo:0,mt:0,mr:0,ms:0,mz:0,dente:0,trinco:0,lin:0,canto:1,
  suor:0,fx:0,fy:0,fs:1,
  curva:0,cx:0,cr:0,cy:0,csy:0,e1:0,e2:0,e3:0,ea:0,d1:0,d2:0,d3:0,da:0,punho:0,
  pe1:0,pe2:0,h1:0,h2:0,pulo:0,quadril:0,
  calma:0,giro:0,
  forcaE:0,forcaD:0,brilho:0,espiral:0,gira:0,lingua:0,rubor:0,lagrima:0,
  ...LedgrLuvas.chaves
 };
 const ex=o=>({...sereno,...o});
 const expressoes={
  sereno,
  alegre:ex({eh:1.06,bolsaE:.3,bolsaD:.3,bE:12,bD:12,arco:1.3,mw:58,mc:12,mo:46,dente:.34,lin:.55,my:-3,
   fy:-4,curva:8,cr:1,cy:-5,csy:.03,e1:-10,e2:-22,e3:-24,ea:.6,d1:-18,d2:-44,d3:-50,da:.8}),
  gargalhada:ex({...mao('E','barriga'),bolsaE:1,bolsaD:1,bE:20,bD:20,arco:1.5,mw:68,mc:2,mo:84,mt:3,mr:.3,dente:.24,lin:.62,my:-8,
   fy:0,fs:1.04,curva:-8,cx:-6,cr:0,cy:4,csy:-.03,e1:-24,e2:-52,e3:-56,ea:.9,d1:-24,d2:-58,d3:-62,da:.9}),
  susto:ex({ew:1.18,eh:1.34,ey:2,globo:1,pup:.4,gx:.42,gy:.1,bE:36,bD:36,arco:1.5,mw:19,mc:0,mo:34,mt:17,mr:1,my:20,canto:0,
   fy:8,fs:1.03,calma:.75,curva:-10,cx:-8,cy:-10,csy:.085,e1:-30,e2:-72,e3:-80,ea:1,d1:-30,d2:-80,d3:-88,da:1}),
  panico:ex({...mao('E','cabeca'),...mao('D','cabecaFora'),ew:1.12,eh:1.22,ey:-4,globo:1,pup:.28,gx:.05,gy:.1,bE:24,bD:24,rE:-24,rD:-24,mw:52,mc:-5,mo:50,mt:20,mr:.8,dente:.17,lin:.5,my:22,canto:0,suor:1,
   fy:7,fs:.98,curva:-6,cy:6,csy:-.05,e1:-20,e2:26,e3:30,d1:-20,d2:26,d3:30}),
  desconfiado:ex({...mao('E','cintura'),lidE:.6,lidD:.34,angE:7,angD:4,bolsaE:.16,bolsaD:.08,gx:1,gy:.05,bE:-14,bD:24,rE:12,rD:-6,mw:27,mc:-5,ms:9,mx:14,my:8,canto:0,
   fx:9,curva:20,cx:12,cr:3,cy:5,csy:-.03,e1:-8,e2:14,e3:16,d1:-4,d2:14,d3:16}),
  irritado:ex({...mao('E','cintura'),...mao('D','cintura'),lidE:.36,lidD:.36,angE:24,angD:24,bolsaE:.24,bolsaD:.24,gx:.75,gy:.15,bE:-19,bD:-19,rE:25,rD:25,arco:.35,mw:47,mc:-9,mo:27,mt:5,trinco:1,my:13,canto:0,
   fx:5,fy:5,fs:.95,curva:17,cx:9,cr:2,cy:9,csy:-.06,e1:4,e2:24,e3:26,d1:4,d2:24,d3:26,punho:1}),
  preocupado:ex({...mao('E','aflita'),...mao('D','aflita'),lidE:.14,lidD:.14,angE:-12,angD:-12,gx:-.7,gy:.45,bE:13,bD:13,rE:-25,rD:-25,mw:31,mc:-13,mz:3,my:13,canto:0,suor:.85,
   fx:-6,fy:4,curva:-5,cx:-5,cy:5,csy:-.03,e1:8,e2:28,e3:30,d1:8,d2:28,d3:30}),
  malandro:ex({...mao('D','arminha'),lidE:.43,lidD:.43,angE:3,angD:3,bolsaE:.26,bolsaD:.3,gx:.95,gy:0,bE:-5,bD:27,rD:-8,arco:1.3,mw:47,mc:15,ms:17,mx:9,my:2,mo:11,trinco:1,
   fx:8,curva:13,cx:8,cr:2,cy:2,e1:-6,e2:10,e3:12,d1:-28,d2:-60,d3:-62,da:.5}),
  pensativo:ex({...mao('D','queixo'),gx:.42,gy:-1,ey:-5,bE:-3,bD:23,rE:5,rD:-5,mw:15,mc:-5,ms:6,mx:22,my:7,canto:0,
   fx:5,fy:-7,curva:9,cx:3,cy:0,csy:.02}),
  tedio:ex({...mao('E','cintura',.9),lidE:.6,lidD:.6,gx:-.8,gy:.3,bolsaE:.08,bolsaD:.08,bE:-8,bD:-8,arco:.25,mw:33,mc:-6,ms:-3,my:9,canto:0,
   fx:-5,fy:9,curva:-4,cx:-6,cy:10,csy:-.055,e1:8,e2:6,e3:4,d1:8,d2:6,d3:4}),
  disfarce:ex({bE:24,bD:24,rE:-6,rD:-6,arco:1.4,gx:-1,gy:-.55,mw:11,mc:0,mo:10,mt:8,mr:1,mx:-9,my:9,canto:0,
   fx:-9,fy:-3,curva:-6,cx:-5,cy:0,csy:.015,e1:6,e2:12,e3:12,d1:6,d2:12,d3:12}),
  aliviado:ex({...mao('D','peito'),lidE:1,lidD:1,bE:13,bD:13,rE:-13,rD:-13,mw:12,mc:0,mo:12,mt:8,mr:1,mx:5,my:13,canto:0,
   fy:5,fs:.97,calma:.45,curva:5,cy:8,csy:-.045,e1:8,e2:8,e3:6,d1:8,d2:8,d3:6}),
  fechado:ex({lidE:1,lidD:1,forcaE:1,forcaD:1,bE:-13,bD:-13,rE:16,rD:16,arco:.5,mw:30,mc:-3,mz:4,ms:5,mx:5,my:9,canto:0,
   fy:4,fs:.96,calma:.5,curva:-4,cy:6,csy:-.04,e1:6,e2:14,e3:14,d1:6,d2:14,d3:14}),
  fresta:ex({ew:1.1,eh:1.12,bolsaE:1,bE:-2,rE:4,lidD:.06,bolsaD:.34,bD:31,rD:-11,arco:1.5,gx:.75,gy:.35,mw:47,mc:17,ms:15,mx:8,my:1,mo:17,dente:.5,lin:.4,rubor:.55,
   fx:-2,fy:7,calma:.4,curva:13,cx:8,cr:2,cy:-2,csy:.02,e1:2,e2:6,e3:6,d1:2,d2:6,d3:6}),
  curioso:ex({ew:1.08,eh:1.12,bolsaE:.26,bolsaD:.26,gx:-.75,gy:.1,bE:20,bD:27,arco:1.5,mw:56,mc:20,mo:14,dente:.5,fy:-2,curva:4,cy:-3,csy:.02}),
  orgulhoso:ex({...mao('E','cintura'),...mao('D','cintura'),lidE:1,lidD:1,bE:15,bD:15,rE:-4,rD:-4,arco:1.4,mw:54,mc:22,my:-2,
   fy:-11,curva:-15,cx:-5,cr:-1,cy:-9,csy:.05}),
  encantado:ex({...mao('E','aflita'),...mao('D','aflita'),ew:1.14,eh:1.16,brilho:1,bE:24,bD:24,rE:-8,rD:-8,arco:1.5,mw:48,mc:8,mo:42,dente:.3,lin:.55,my:1,rubor:.8,
   fy:-3,fs:1.02,curva:6,cy:-6,csy:.035}),
  envergonhado:ex({...mao('D','cabecaFora'),lidE:.34,lidD:.34,gx:-.8,gy:.75,bE:15,bD:15,rE:-17,rD:-17,mw:30,mc:8,ms:9,mz:2,mx:-4,my:8,canto:0,rubor:1,
   fx:-6,fy:6,curva:-9,cx:-6,cr:-1,cy:6,csy:-.03,e1:6,e2:10,e3:10}),
  concentrado:ex({lidE:.44,lidD:.2,angE:10,angD:12,bolsaE:.3,bolsaD:.1,gx:.75,gy:.6,bE:-13,bD:2,rE:16,rD:10,arco:.7,mw:27,mc:6,mx:6,my:7,lingua:1,canto:0,
   fx:5,fy:5,curva:13,cx:6,cr:2,cy:5,csy:-.025,e1:4,e2:10,e3:10}),
  tonto:ex({espiral:1,globo:1,ew:1.08,eh:1.06,bE:17,bD:8,rE:-16,rD:10,mw:42,mc:0,mo:9,mt:3,mz:8,my:13,canto:0,lingua:.8,
   fy:4,curva:-6,cy:7,csy:-.03,e1:4,e2:-18,e3:-22,ea:.8,d1:4,d2:-18,d3:-22,da:.8}),
  triste:ex({lidE:.3,lidD:.3,angE:-15,angD:-15,gx:-.25,gy:.8,bE:9,bD:9,rE:-30,rD:-30,arco:.8,mw:33,mc:-17,mz:2,my:17,canto:0,lagrima:1,
   fx:-2,fy:10,calma:.4,curva:13,cx:3,cy:12,csy:-.06,e1:12,e2:22,e3:22,d1:12,d2:22,d3:22}),
  bocejo:ex({lidE:1,lidD:1,bE:21,bD:21,rE:-14,rD:-14,mw:31,mc:0,mo:58,mt:24,mr:1,lin:.5,my:15,canto:0,lagrima:.5,
   fy:-7,fs:1.04,calma:.5,curva:-13,cx:-6,cr:-1,cy:-8,csy:.06,e1:-14,e2:-34,e3:-38,ea:.8,d1:-10,d2:-26,d3:-30,da:.8}),
  cochicho:ex({...mao('E','segredo'),lidE:.3,lidD:.16,gx:1,gy:.02,bE:9,bD:24,rE:4,rD:-8,arco:1.1,mw:15,mc:2,mo:11,mt:7,mr:1,mx:27,my:7,canto:0,
   fx:11,curva:21,cx:13,cr:3.4,cy:4,csy:-.02,e1:4,e2:8,e3:8})
 };
 const segundas={
  espanto:{...expressoes.susto,...mao('D','boca'),pulo:0},
  enfado:{...expressoes.tedio,...mao('D','queixo')},
  folgado:{...expressoes.malandro,...mao('D','encosto'),calma:.6},
  recolhido:{...expressoes.preocupado,...mao('E','peito'),...mao('D','peito'),fx:-2,calma:.4},
  mirar:{...expressoes.alegre,...mao('D','arminha'),gx:1,gy:.1,curva:9,cx:6,cr:1.5,fx:6,mo:20,mw:44},
  ola:{...expressoes.alegre,d1:-34,d2:-104,d3:-112,da:1,e1:2,e2:4,e3:4,ea:.3},
  eu:{...expressoes.alegre,...mao('D','peito'),e1:0,e2:0,e3:0,ea:.2},
  ladoE:{...expressoes.alegre,e1:-18,e2:-62,e3:-68,ea:1,d1:2,d2:6,d3:6,da:.2,gx:-.9,gy:.1,curva:-9,cr:-1,fx:2,bolsaE:.2,bolsaD:.2},
  ladoD:{...expressoes.alegre,d1:-18,d2:-62,d3:-68,da:1,e1:2,e2:6,e3:6,ea:.2,gx:1,gy:.1,curva:11,cr:1,fx:7,bolsaE:.2,bolsaD:.2},
  espia:{...expressoes.desconfiado,...mao('D','aflita'),wE:0,gx:.1,calma:.5}
 };
 for(const c of [...Object.values(expressoes),...Object.values(segundas)])
  for(const [l,b] of [['E','e'],['D','d']])for(const i of [1,2,3])c[b+i]*=1-c['w'+l];
 const alvo=id=>expressoes[id]||segundas[id];
 const bracoDe={e:'E',d:'D'};
 function distancia(de,para,l){
  const b=l==='E'?'e':'d',a=alvo(de),c=alvo(para);
  return max(...[1,2,3].map(i=>abs(c[b+i]-a[b+i]+c['l'+l+i]-a['l'+l+i])));
 }
 const nomes={sereno:'Sereno',alegre:'Alegre',gargalhada:'Gargalhada',susto:'Susto',panico:'Pânico',desconfiado:'Desconfiado',
  irritado:'Irritado',preocupado:'Preocupado',malandro:'Malandro',pensativo:'Pensativo',tedio:'Tédio',disfarce:'Disfarce',aliviado:'Alívio',
  fechado:'Olhos fechados com força',fresta:'Espiando por um olho',orgulhoso:'Orgulhoso',encantado:'Encantado',envergonhado:'Envergonhado',
  concentrado:'Concentrado',tonto:'Tonto',triste:'Triste',bocejo:'Bocejo',cochicho:'Cochicho'};

 const atraso=k=>/^(b[ED]|r[ED]|arco)$/.test(k)?-.4:/^(lid|ang|bolsa|g|e[why]$|globo|pup)/.test(k)?0:/^(m|dente|trinco|lin|canto)/.test(k)?.7:/^[ed][123a]$|^w[ED]$|^l[ED][123DGAI]$/.test(k)?1.3:.4;
 const chaves=Object.keys(sereno),atrasos=Object.fromEntries(chaves.map(k=>[k,atraso(k)]));
 const semFolga=new Set(['lidE','lidD','bolsaE','bolsaD','globo','pup','dente','trinco','lin','mr','canto','suor','ea','da','punho','mo','mt','pe1','pe2','h1','h2','pulo','calma','wE','wD','forcaE','forcaD','brilho','espiral','gira','lingua','rubor','lagrima',...['E','D'].flatMap(l=>['D','A','I'].map(k=>'l'+l+k))]);
 const mola=(u,folga)=>{
  if(u<=0)return 0;if(u>=1.9)return 1;
  return folga?1-Math.exp(-3.6*u)*(cos(5.3*u)+.68*sin(5.3*u))*(1-fase(u,1.2,1.9)):fase(u,0,.8);
 };
 const onda=(t,periodo,atraso=0)=>sin(2*PI*(t-atraso)/periodo);
 const toque=(t,c,w)=>fase(t,c-w,c)*(1-fase(t,c,c+w));
 const viver={
  sereno(c,t,f){c.quadril+=3.4*f*onda(t,26,4);c.fy+=1.4*f*onda(t,26);c.bE+=1.5*f*onda(t,26,3);c.bD+=1.5*f*onda(t,26,3)},
  alegre(c,t,f){const b=abs(onda(t,9));c.pe1+=13*f*max(0,onda(t,18));c.pe2+=13*f*max(0,-onda(t,18));c.fy-=4*f*b;c.mo+=7*f*b;c.bE+=4*f*b;c.bD+=4*f*b;c.csy+=.018*f*b;c.curva+=3*f*onda(t,18);c.d2+=10*f*onda(t,9);c.d3+=15*f*onda(t,9,.8)},
  gargalhada(c,t,f){c.lE2+=7*f*onda(t,3.6,.8);c.lE3+=9*f*onda(t,3.6,1.2);const b=onda(t,3.6);c.h1+=34*f*Math.pow(max(0,onda(t,7.2)),.8);c.pe1+=9*f*max(0,onda(t,7.2));c.mo+=13*f*b;c.fy+=5*f*b;c.fs+=.022*f*b;c.csy+=.02*f*onda(t,3.6,.5);c.e2+=9*f*onda(t,7);c.e3+=12*f*onda(t,7,.6);c.d2-=9*f*onda(t,7);c.d3-=12*f*onda(t,7,.6);c.curva+=6*f*onda(t,14);c.fx+=4*f*onda(t,14,1)},
  susto(c,t,f){c.pulo+=74*sin(PI*min(1,max(0,(t-.4)/4.4)));c.pe1+=24*toque(t,2.2,1.8);c.pe2+=16*toque(t,2.4,1.8);c.csy-=.07*toque(t,5.6,1.5);c.cy+=8*toque(t,5.6,1.5);const v=Math.exp(-t/6);c.fx+=5*f*v*onda(t,1.6);c.pup+=.06*f*onda(t,5);c.mt+=3*f*onda(t,5);c.gx-=.75*f*toque(t,13,3)},
  panico(c,t,f){c.lE3+=7*f*onda(t,3);c.lD3+=7*f*onda(t,3,.7);c.h1+=25*f*max(0,onda(t,4));c.h2+=25*f*max(0,-onda(t,4));c.quadril+=4*f*onda(t,4,.5);c.fx+=3.4*f*onda(t,1.5);c.curva+=4*f*onda(t,1.5,.4);c.gx+=.75*f*Math.tanh(3*onda(t,9));c.mo+=6*f*onda(t,2.2);c.gota=(t%9)/9;c.e3+=8*f*onda(t,3);c.d3+=8*f*onda(t,3)},
  desconfiado(c,t,f){
   const v=f*fase(t,9,12);c.gx=m(c.gx,-.9,v);c.lidE=m(c.lidE,.32,v);c.lidD=m(c.lidD,.6,v);
   c.bE+=36*v;c.bD-=36*v;c.ms-=17*v;c.mx-=24*v;c.fx-=16*v;c.curva-=15*v;
  },
  irritado(c,t,f){c.lD3+=5*f*onda(t,4);c.lE3+=3*f*onda(t,4,1);const b=onda(t,2.4);c.pe1-=19*f*Math.pow(max(0,onda(t,4)),.6);c.ms+=2.6*f*b;c.fx+=1.7*f*b;c.bE-=3*f*abs(onda(t,12));c.bD-=3*f*abs(onda(t,12));c.mo+=3*f*onda(t,6);c.d2+=7*f*abs(onda(t,6));c.d3+=9*f*abs(onda(t,6));c.e2+=5*f*abs(onda(t,6,3));c.csy-=.012*f*abs(onda(t,6))},
  preocupado(c,t,f){const n=onda(t,5),o=onda(t,5,1.2);c.lE3+=9*f*n;c.lD3-=9*f*o;c.lED+=.22*f*n;c.lDD-=.22*f*o;c.pe1+=11*f*max(0,onda(t,8));c.pe2+=11*f*max(0,-onda(t,8));c.gota=(t%16)/16;c.gx+=1.2*f*fase(t,8,10)*(1-fase(t,15,17));c.mz+=1.3*f*onda(t,5);c.rE-=4*f*abs(onda(t,10));c.rD-=4*f*abs(onda(t,10))},
  malandro(c,t,f){
   const s=f*(toque(t,5,1.8)+toque(t,8.4,1.8)),p=f*fase(t,11,12.6)*(1-fase(t,15,17.4));
   c.bE+=20*s;c.bD+=9*s;c.fy-=3*s;
   c.lidE=m(c.lidE,0,p);c.bolsaE=m(c.bolsaE,1,p);c.bE-=9*p;c.angE*=1-p;c.ms-=7*p;c.mc+=5*p;c.fx-=6*p;c.lidD=m(c.lidD,.2,p);
   c.curva+=7*p;c.pe1+=20*f*fase(t,3,6);
   const tiro=f*toque(t,12.6,2.2);c.lD1-=10*tiro;c.lD2-=34*tiro;c.lD3-=46*tiro;c.cx-=4*tiro;c.quadril-=5*f*fase(t,3,6);
  },
  pensativo(c,t,f){c.lDD+=.2*f*onda(t,6);c.lD3+=4*f*onda(t,12);c.pe1-=14*f*Math.pow(max(0,onda(t,9)),.7);c.gx-=.95*f*fase(t,8,11)*(1-fase(t,17,20));c.mx+=5*f*onda(t,9);c.ms+=3*f*onda(t,9,2);c.bD+=6*f*toque(t,14,4);c.curva+=3*f*onda(t,22)},
  tedio(c,t,f){c.pe1-=16*f*fase(t,4,9)*(.75+.25*onda(t,10));c.quadril-=6*f*fase(t,3,8);const s=f*fase(t,8,11)*(1-fase(t,13,18));c.lidE=m(c.lidE,.92,s);c.lidD=m(c.lidD,.92,s);c.csy+=.03*s;c.fy-=6*s;c.mo+=5*s;c.mw-=9*s;c.mr=m(c.mr,1,s);c.curva+=4*s;c.gx+=.5*f*fase(t,20,24)},
  disfarce(c,t,f){const b=onda(t,10);c.mo+=3*f*onda(t,3.4);c.pe1+=13*f*max(0,b);c.pe2+=13*f*max(0,b);c.csy+=.014*f*max(0,b);c.gx+=1.7*f*fase(t,9,11);c.fx+=12*f*fase(t,9,11);c.mx+=12*f*fase(t,9,11);c.bE+=4*f*b},
  folgado(c,t,f){c.gx-=.8*f*toque(t,9,4);c.bD+=8*f*toque(t,15,2);c.pe1+=0},
  recolhido(c,t,f){viver.preocupado(c,t,f)},
  mirar(c,t,f){const recua=f*toque(t,12,2.6),bate=f*toque(t,15.5,1.8);c.cx+=-10*recua+20*bate;c.cr+=-1.5*recua+2.5*bate;c.curva+=-6*recua+9*bate;c.lD2+=-9*recua+7*bate;c.lD3+=-9*recua+9*bate;c.csy-=.03*recua;c.bE+=8*bate;c.bD+=8*bate},
  ola(c,t,f){const a=f*fase(t,1,4)*(1-fase(t,13,16));c.d2+=16*a*onda(t,5);c.d3+=25*a*onda(t,5,.7)},
  eu(c,t,f){c.fy+=1.6*f*onda(t,12)},
  ladoE(c,t,f){c.e3+=5*f*onda(t,9);c.bE+=6*f*toque(t,6,3)},
  ladoD(c,t,f){c.d3+=5*f*onda(t,9);c.bD+=6*f*toque(t,6,3)},
  espia(c,t,f){c.gx+=f*(.8*onda(t,9));c.bD+=5*f*onda(t,9);c.bE+=5*f*onda(t,9)},
  enfado(c,t,f){viver.tedio(c,t+12,f);c.lDD+=.16*f*abs(onda(t,3));c.lD3+=3*f*onda(t,3)},
  espanto(c,t,f){c.pup+=.06*f*onda(t,5);c.gx-=.75*f*toque(t,6,3);c.fy+=2*f*onda(t,4)},
  fechado(c,t,f){const b=onda(t,3);c.bE+=2*f*b;c.bD-=2*f*b;c.mz+=1.5*f*onda(t,4);c.fx+=1.1*f*onda(t,2.6);c.csy-=.012*f*abs(onda(t,8))},
  fresta(c,t,f){
   const s=f*(toque(t,9,1.5)+toque(t,12,1.5)),v=f*fase(t,15,17),ri=f*fase(t,17,19)*abs(onda(t,4.4));
   c.bD+=7*s;c.fy-=3*s;c.gx=m(c.gx,-.55,v);c.gy=m(c.gy,.12,v);c.ms+=3*v;c.mw+=5*v;
   c.mo+=9*ri;c.csy-=.028*ri;c.cy+=5*ri;c.fy+=3*ri;c.bolsaD+=.16*v;
  },
  curioso(c,t,f){c.gx+=1.55*f*fase(t,5,6.6);const s=f*toque(t,8.5,1.6);c.bE+=7*s;c.bD+=7*s;c.fy-=3*s},
  orgulhoso(c,t,f){const r=f*toque(t,7,5);c.csy+=.028*r;c.fy-=4*r;c.curva-=4*r;c.bE+=5*r;c.bD+=5*r;c.mc+=3*f*onda(t,12);c.pe1+=15*f*max(0,onda(t,12));c.pe2+=15*f*max(0,onda(t,12));const o=f*fase(t,15,16.4)*(1-fase(t,21,22.4));c.lidD=m(c.lidD,.3,o);c.gx=m(c.gx,.9,o)},
  encantado(c,t,f){const b=abs(onda(t,9));c.brilho*=1+.16*onda(t,4.5);c.mo+=7*f*b;c.fy-=4*f*b;c.csy+=.016*f*b;c.pe1+=14*f*b;c.pe2+=14*f*b;c.lE3+=5*f*onda(t,9);c.lD3-=5*f*onda(t,9);c.curva+=4*f*onda(t,18)},
  envergonhado(c,t,f){c.lDD+=.2*f*onda(t,4);c.lD3+=6*f*onda(t,4);c.pe1+=22*f*abs(onda(t,15));c.quadril-=4*f*onda(t,15);const s=f*fase(t,9,11)*(1-fase(t,17,19));c.gx+=1.5*s;c.gy-=.75*s;c.ms+=3*f*onda(t,8);c.fx+=3*f*onda(t,15)},
  concentrado(c,t,f){c.lingua*=1+.16*onda(t,5);c.ms+=5*f*onda(t,10);c.mx+=3*f*onda(t,10);c.gx-=.75*f*abs(onda(t,16));c.bE-=4*f*toque(t,12,3);c.bD+=5*f*toque(t,12,3);c.fy+=2*f*onda(t,8)},
  tonto(c,t,f){c.gira=t/5;c.cx+=13*f*onda(t,14);c.cr+=3.2*f*onda(t,14,1);c.curva+=12*f*onda(t,14,2);c.fx+=7*f*onda(t,14,2.4);c.fy+=4*f*onda(t,7);c.mz+=4*f*onda(t,6);c.e2+=12*f*onda(t,14,3);c.d2-=12*f*onda(t,14,3);c.e3+=16*f*onda(t,14,4);c.d3-=16*f*onda(t,14,4)},
  triste(c,t,f){c.cai=(t%15)/15;c.mz+=2.6*f*onda(t,3);c.mc-=2*f*abs(onda(t,7));const s=f*toque(t,12,3);c.csy+=.03*s;c.fy-=5*s;c.cy-=4*s;c.rE-=4*s;c.rD-=4*s;c.pe1-=10*f*fase(t,5,9)},
  bocejo(c,t,f){const s=f*toque(t,6,5);c.mo+=14*s;c.mt+=7*s;c.csy+=.025*s;c.fy-=5*s;c.bE+=5*s;c.bD+=5*s;c.e2-=14*s;c.e3-=14*s;c.d2-=14*s;c.d3-=14*s;c.mw+=1.5*f*onda(t,3)},
  cochicho(c,t,f){const b=abs(onda(t,5));c.mo+=9*f*b;c.mw+=5*f*onda(t,5,1);c.lE3+=3*f*onda(t,5);c.cx+=3*f*onda(t,10);c.bD+=5*f*toque(t,9,3);c.gx-=1.5*f*fase(t,15,17)*(1-fase(t,21,23))},
  aliviado(c,t,f){c.lD2-=6*f*fase(t,4,12);const s=f*toque(t,6,5);c.mo+=6*s;c.mt+=4*s;c.mw+=3*s;c.csy-=.03*f*fase(t,4,12);c.fy+=6*f*fase(t,4,12);c.bE-=5*s;c.bD-=5*s}
 };
 function atuar(trilha,t,total){
  const cara={};
  for(const k of chaves){
   let v=alvo(trilha[0][1])[k];
   for(let i=1;i<trilha.length;i++){
    const [inicio,id,passo=3]=trilha[i];
    if(t<=inicio-1)break;
    const fim=alvo(id)[k],braco=/^[ed][123a]$|^c[xry]$|^csy$|^w[ED]$|^l[ED][123DGAI]$/.test(k);
    const lado=/^[ed][123a]$/.test(k)?bracoDe[k[0]]:/^(w|l)[ED]/.test(k)?k[1]:'';
    const longe=lado?distancia(trilha[i-1][1],id,lado)/17:0;
    const u=(t-inicio-atrasos[k])/(braco?max(5.2,passo*1.7,longe):passo);
    if(u>0)v=m(v,fim,mola(u,!semFolga.has(k)));
   }
   cara[k]=v;
  }
  trilha.forEach(([inicio,id],i)=>{
   const ultimo=i===trilha.length-1,fim=ultimo?total-2:trilha[i+1][0];
   const f=fase(t,inicio+(i?1.5:0),inicio+5)*(1-fase(t,fim-1.5,fim+(ultimo?2:1.5)));
   if(f)viver[id](cara,max(0,t-inicio),f);
  });
  return cara;
 }
 function piscar(cara,t,instantes){
  for(const c of instantes){
   const f=fase(t,c-1.1,c)*(1-fase(t,c+.4,c+2));
   if(!f)continue;
   for(const s of ['E','D']){cara['lid'+s]=m(cara['lid'+s],1,f);cara['ang'+s]*=1-f;cara['b'+s]-=5*f}
   cara.fs-=.03*f;cara.fy+=3*f;
  }
  return cara;
 }
 function apertar(cara,f){
  if(!f)return cara;
  for(const s of ['E','D']){cara['lid'+s]=m(cara['lid'+s],.62,f);cara['bolsa'+s]=m(cara['bolsa'+s],.5,f);cara['b'+s]-=15*f;cara['r'+s]+=9*f}
  cara.globo*=1-f;cara.mo*=1-f;cara.mt*=1-f;cara.mw*=1-.3*f;cara.fs-=.07*f;cara.fy+=8*f;
  return cara;
 }

 function entortar(x,y,curva){
  const u=max(0,(657-y)/500);
  return curva*Math.pow(u,1.8);
 }
 function prepararCapa(livro){
  const partes=[...livro.querySelectorAll('path')].filter(p=>!p.closest('[data-rosto],[data-cara]')).map(p=>({p,fixo:!p.hasAttribute('fill')}));
  function absoluto(texto){
   const t=texto.match(/[a-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/ig),s=[];
   let i=0,cmd,x=0,y=0,x0=0,y0=0;
   while(i<t.length){
    if(/[a-z]/i.test(t[i]))cmd=t[i++];
    const C=cmd.toUpperCase(),rel=cmd!==C;
    if(C==='Z'){s.push('Z');x=x0;y=y0;continue}
    const q={M:1,L:1,Q:2,C:3}[C];
    if(!q)throw Error('Traço da capa: '+cmd);
    s.push(C);
    let px,py;
    for(let j=0;j<q;j++){px=+t[i++]+(rel?x:0);py=+t[i++]+(rel?y:0);s.push(px,py)}
    x=px;y=py;
    if(C==='M'){x0=x;y0=y;cmd=rel?'l':'L'}
   }
   return s;
  }
  let nariz;
  function soltarNariz(s){
   const fora=[];
   for(let i=0;i<s.length;){
    let k=i+1;while(k<s.length&&s[k]!=='M')k++;
    if(s[i+1]>555&&s[i+1]<602&&s[i+2]>358&&s[i+2]<405)nariz=s.slice(i,k);
    else for(let j=i;j<k;j++)fora.push(s[j]);
    i=k;
   }
   return fora;
  }
  const limite=v=>min(1,max(0,v));
  for(const a of partes){
   const s=soltarNariz(absoluto(a.p.getAttribute('d')));
   a.texto=[];a.moveis=[];
   for(let i=0;i<s.length;i++){
    if(typeof s[i]==='string'){a.texto.push(s[i]);continue}
    const x=s[i],y=s[++i],w=entortar(x,y,1),f=limite((x-260)/360)*limite((271-.18*(x-356)-y)/54);
    const folha=a.p.closest('[data-cara]')||a.fixo?0:f;
    const [gx,gy]=LedgrGiro.frente(x,y);
    a.moveis.push({i:a.texto.length,x,y,w,f:folha,gx,gy,px:NaN,py:NaN});
    a.texto.push(n(x)+' '+n(y)+' ');
   }
  }
  let ultimaCurva,ultimasFolhas,ultimoGiro;
  const mover=(curva,folhas=0,giro=0)=>{
   if(curva===ultimaCurva&&folhas===ultimasFolhas&&giro===ultimoGiro)return;
   for(const a of partes){
    let mudou=ultimoGiro===undefined;
    for(const ponto of a.moveis){
     const {i,x,y,w,f,gx,gy}=ponto;
     if(w<=.0005&&!f&&!giro&&!ultimoGiro)continue;
     const px=Math.round((x+curva*w+giro*gx)*20),py=Math.round((y-folhas*f+giro*gy)*20);
     if(px===ponto.px&&py===ponto.py)continue;
     ponto.px=px;ponto.py=py;
     a.texto[i]=px/20+' '+py/20+' ';
     mudou=true;
    }
    if(mudou)a.p.setAttribute('d',a.texto.join(''));
   }
   ultimaCurva=curva;ultimasFolhas=folhas;ultimoGiro=giro;
  };
  mover(0);
  if(!nariz)throw Error('Nariz não encontrado na capa');
  return {mover,nariz};
 }

 function instalar(svg){
  const livro=svg.querySelector('defs > [id$="-livro"]'),antigo=livro.querySelector('[data-rosto]');
  const {mover:dobrar,nariz}=prepararCapa(livro);
  const g=criar(antigo.parentNode,'g',{'data-cara':''});
  antigo.after(g);antigo.setAttribute('display','none');
  const traco=(largura=7.6,fill='none')=>criar(g,'path',{fill,stroke:tinta,'stroke-width':largura,'stroke-linecap':'round','stroke-linejoin':'round'});
  const cheio=fill=>criar(g,'path',{fill,stroke:'none'});
  const corado=[-1,1].map(s=>({s,mancha:cheio('#dd8f74'),riscos:traco(4.4)}));
  const olhos=['E','D'].map(lado=>({lado,s:lado==='E'?-1:1,globo:traco(7,'#fffefa'),pupila:cheio(tinta),espiral:traco(6.4),brilho:cheio('#fffefa'),palpebra:traco(7.4),bolsa:traco(7.4),sobrancelha:traco(8.6)}));
  const boca=traco(7.6,tinta),lingua=cheio('#b79d8c'),dentes=cheio('#fffefa'),frisos=traco(4.6),canto=traco(7);
  const ponta=cheio(tinta);
  const deFora=traco(6,'#c98f7c'),choro=[-1,1].map(()=>criar(g,'path',{fill:'#d9eef0',stroke:tinta,'stroke-width':4.6,'stroke-linejoin':'round'}));
  const gota=criar(g,'path',{fill:'#fffefa',stroke:tinta,'stroke-width':5,'stroke-linejoin':'round'});
  let c;
  const ponto=(a,b)=>{
   const bb=-14+(b+14)*c.fs+c.fy,aa=a/sqrt(c.fs)+c.fx;
   const x=meio+aa*(1+.05*c.giro)-64*c.giro,y=altura+bb-declive*aa;
   return n(x+entortar(x,y,c.curva))+' '+n(y);
  };
  const mostrar=(el,sim)=>{
   const visibilidade=sim?'visible':'hidden';
   if(el.getAttribute('visibility')===visibilidade)return;
   el.setAttribute('visibility',visibilidade);
   if(!sim)el.setAttribute('d','');
  };
  const linha=(el,pts,fechar)=>el.setAttribute('d',pts.length?'M'+pts.map(p=>ponto(...p)).join('L')+(fechar?'Z':''):'');
  const faixa=(q,f)=>Array.from({length:q+1},(_,i)=>f(-1+2*i/q));

  function olho(o){
   const {lado,s}=o,W=34*c.ew,H=49*c.eh;
   const cx=69*s+7*c.gx,cy=-42+c.ey+4*c.gy;
   const lid=min(1,max(0,c['lid'+lado])),bolsa=min(1,max(0,c['bolsa'+lado])),ang=c['ang'+lado];
   const fecho=m(21,12,bolsa);
   const concha=u=>m(-H-9,fecho,lid)-s*u*ang*(1-.8*lid*lid)+m(-4,11,lid)*(1-u*u);
   const bochecha=u=>m(44,9,bolsa)-m(10,27,bolsa)*(1-u*u);
   const dorme=fase(lid,.72,1),ri=fase(bolsa,.55,1)*(1-dorme);
   const cima=u=>m(concha(u),bochecha(u),ri);
   const baixo=u=>m(bochecha(u),concha(u),dorme);
   const cortar=(a,b)=>{const u=max(-1.1,min(1.1,a/W));return [cx+a,cy+min(max(b,cima(u)),baixo(u))]};
   const elipse=(w,h,dx,dy,corte)=>{
    const pts=[],g0=sqrt(c.gx*c.gx+c.gy*c.gy),dir=atan2(c.gy-.16*abs(c.gx),c.gx),abre=.29,fundo=corte?min(1,max(0,(g0-.12)*4))*(1-min(1,c.brilho)):0;
    for(let i=0;i<=56;i++){
     const t=dir+abre+(2*PI-2*abre)*i/56,x=w*cos(t),y=h*sin(t);
     pts.push(cortar(dx+x*(1+.09*y/h),dy+y));
    }
    const r=m(.95,.04,fundo);
    pts.push(cortar(dx+w*r*cos(dir),dy+h*r*sin(dir)*.6));
    return pts;
   };
   const gl=c.globo;
   mostrar(o.globo,gl>.03&&lid<.97);
   if(gl>.03&&lid<.97)linha(o.globo,elipse(W*m(.8,1.1,gl),H*m(.8,1.04,gl),0,0,false),true);
   const tonta=min(1,max(0,c.espiral)),k=m(1,c.pup,gl)*(1-.97*tonta);
   linha(o.pupila,elipse(W*k*m(1,1.15,gl),H*k,gl*.36*W*c.gx,gl*.4*H*c.gy,true),true);
   mostrar(o.espiral,tonta>.2);
   if(tonta>.2)linha(o.espiral,Array.from({length:46},(_,i)=>{const u=i/45,a=s*(u*15.5+c.gira*2*PI),r=u*.8*tonta;return cortar(W*r*cos(a),H*r*sin(a))}));
   const luz=min(1.2,max(0,c.brilho)),ve=luz>.05&&lid<.6;
   mostrar(o.brilho,ve);
   if(ve)o.brilho.setAttribute('d',[[-.26,-.36,.34],[.34,.36,.17],[.36,-.2,.1]].map(([a,b,r])=>'M'+Array.from({length:18},(_,i)=>{const t=2*PI*i/18;return ponto(...cortar(W*(a+r*luz*cos(t)),H*b+W*r*luz*1.15*sin(t)))}).join('L')+'Z').join(''));
   const forca=min(1,max(0,c['forca'+lado]))*fase(lid,.75,1),bico=(v,[x,y])=>[m(x,cx+s*W*(.82-1.42*(1-abs(v))),forca),m(y,cy+8+20*v,forca)];
   const largura=W*(.1+.98*sqrt(max(0,1-Math.pow(min(1,abs(m(-H,14,lid))/H),2.4))));
   const pisca=cima(0)>-H+4&&!(ri>.9);mostrar(o.palpebra,pisca);
   if(pisca)linha(o.palpebra,faixa(12,v=>{const a=v*max(largura,W*lid),u=a/W;return bico(v,[cx+a,cy+min(cima(u),baixo(u))])}));
   linha(o.bolsa,faixa(12,u=>bico(u,[cx+u*(W+5),cy+baixo(u)])));
   const bx=(s<0?-87:59)+5*c.gx,lift=c['b'+lado],solta=-121-(lift>0?25*Math.tanh(lift/25):lift),
    alto=-14+(solta-9*c.arco+18)*c.fs+c.fy,teto=-128,by=solta+(alto<teto?(teto-alto-15*Math.tanh((teto-alto)/15))/c.fs:0),r=-s*c['r'+lado]*PI/180;
   linha(o.sobrancelha,faixa(10,u=>{
    const x=25*u,y=-9*c.arco*(1-u*u)+4;
    return [bx+x*cos(r)-y*sin(r),by+x*sin(r)+y*cos(r)];
   }));
  }
  function falar(){
   const w=c.mw,cx=c.mx+3,cy=25+c.my,aberta=c.mo+c.mt;
   const onda=t=>c.mz*sin(t*PI*2)-c.ms*t;
   const perfil=t=>Math.pow(max(0,1-t*t),m(1,.5,c.mr));
   const sup=t=>c.mc*(1-t*t)-c.mt*perfil(t)+onda(t);
   const inf=t=>c.mc*(1-t*t)+c.mo*perfil(t)+onda(t);
   const ts=Array.from({length:29},(_,i)=>-cos(PI*i/28)),P=(t,b)=>[cx+w*t,cy+b];
   const cima=ts.map(t=>P(t,sup(t))),baixo=ts.map(t=>P(t,inf(t)));
   linha(boca,[...cima,...baixo.reverse()],true);
   const dentro=(de,ate,k=.93)=>{
    const a=ts.map(t=>t*k);
    return [...a.map(t=>P(t,de(t))),...a.reverse().map(t=>P(t,max(de(t),ate(t))))];
   };
   const fresta=3.2,alto=t=>sup(t)+fresta,fundo=t=>inf(t)-fresta;
   const d=max(c.dente,c.trinco),ver=aberta>7&&d>.03;
   mostrar(dentes,ver);
   if(ver)linha(dentes,dentro(alto,t=>min(fundo(t),m(alto(t)+aberta*c.dente*perfil(t*.9),fundo(t),c.trinco))),true);
   const serrar=ver&&c.trinco>.5;
   mostrar(frisos,serrar);
   if(serrar)frisos.setAttribute('d',[-.56,-.19,.19,.56].map(t=>'M'+ponto(...P(t,alto(t)))+'L'+ponto(...P(t,fundo(t)))).join(''));
   const li=c.lin>.04&&aberta>14;
   mostrar(lingua,li);
   if(li)linha(lingua,dentro(t=>min(fundo(t),max(alto(t),fundo(t)-aberta*c.lin*.72*Math.pow(max(0,1-Math.pow((t-.06)/.7,2)),.6))),fundo,.76),true);
   mostrar(canto,c.canto>.2);
   const [ax,ay]=P(-1,sup(-1)),q=7*c.canto;
   if(c.canto>.2)linha(canto,[[ax-q,ay+q*.8],[ax-1,ay],[ax+q*.45,ay-q*1.1]]);
  }
  function mostrarLingua(){
   const f=min(1.2,max(0,c.lingua));mostrar(deFora,f>.08);
   if(f<=.08)return;
   const t0=.42,x=c.mx+3+c.mw*t0,y=25+c.my+c.mc*(1-t0*t0)+c.mz*sin(t0*PI*2)-c.ms*t0+c.mo*.8*Math.sqrt(1-t0*t0),w=12.5,h=25*f;
   linha(deFora,[[x-w,y],...faixa(12,u=>[x+w*sin(u*PI/2)+3*f*(1-u*u),y+h*.35+h*.65*cos(u*PI/2)]),[x+w,y]]);
  }
  function corar(){
   for(const {s,mancha,riscos} of corado){
    const f=min(1,max(0,c.rubor)),x=s*96+(s<0?-4:2),y=20;mostrar(mancha,f>.05);mostrar(riscos,f>.3);
    if(f>.05){mancha.setAttribute('opacity',n(.5*f));linha(mancha,Array.from({length:20},(_,i)=>[x+25*f*cos(i*PI/10),y+13*f*sin(i*PI/10)]),true)}
    if(f>.3)riscos.setAttribute('d',[-11,0,11].map(d=>'M'+ponto(x+d+4,y-6*f)+'L'+ponto(x+d-4,y+6*f)).join(''));
   }
  }
  function chorar(){
   const f=min(1,max(0,c.lagrima));
   choro.forEach((el,i)=>{
    const s=i?1:-1,u=c.cai==null?.12:(c.cai+i*.5)%1,r=10.5*f*fase(u,0,.22)*(1-fase(u,.86,1));
    mostrar(el,r>1);if(r<=1)return;
    const x=s*(84+6*u),y=4+86*u*u;
    linha(el,Array.from({length:20},(_,k)=>{const t=2*PI*k/20;return [x+r*sin(t)*(1-.5*max(0,cos(t))),y-r*cos(t)*(1+.8*max(0,cos(t)))]}),true);
   });
  }
  function cheirar(){
   const s=[],k=1.25;
   for(let i=0;i<nariz.length;i++){
    if(typeof nariz[i]==='string'){s.push(nariz[i]);continue}
    const a=nariz[i++]-meio,b=nariz[i]-altura+declive*a;
    s.push(ponto(a+(k-1)*c.fx+2*c.gx,b+(k-1)*c.fy));
   }
   ponta.setAttribute('d',s.join(' '));
  }
  function suar(){
   const f=c.suor;mostrar(gota,f>.05);
   if(f<=.05)return;
   const cai=(c.gota??.3),x=-136,y=-104+50*cai,r=12.5*f*(1-fase(cai,.8,1));
   linha(gota,Array.from({length:22},(_,i)=>{const t=2*PI*i/22,p=max(0,-cos(t));return [x+r*sin(t)*(1-.55*p),y-(-r*cos(t)*-1)*(1+.9*p)]}),true);
  }
  return (cara,folhas)=>{
   c=cara;
   dobrar(n(c.curva),n(folhas),Math.round(c.giro*1e3)/1e3);
   for(const o of olhos)olho(o);
   corar();falar();mostrarLingua();cheirar();suar();chorar();
  };
 }
 const porAcao={
  esperar:[[14,'tedio',4],[37,'sereno']],pensar:[[3,'pensativo'],[19.8,'alegre'],[34,'sereno']],
  duvidar:[[3,'desconfiado'],[26,'sereno']],descobrir:[[1.7,'susto',2.6],[8,'espanto',4],[17,'preocupado'],[24,'sereno']],
  explicar:[[6,'alegre'],[20,'malandro'],[33,'sereno']],comemorar:[[3.2,'gargalhada'],[22,'alegre'],[25,'sereno',2.6]],
  andar:[[6,'alegre'],[34,'sereno']],preocupar:[[3,'preocupado'],[25,'sereno']],pegar:[[3,'pensativo'],[17,'desconfiado']],
  alivio:[[3,'aliviado'],[17,'alegre'],[24,'sereno']]
 };
 const apertos={descobrir:[2.4],comemorar:[4],pensar:[20.5]};
 const piscadas={esperar:[6,43],pensar:[38],duvidar:[30],explicar:[4.5],preocupar:[2],andar:[4,40],alivio:[],pegar:[14]};
 const porGesto={acenar:'alegre',joinha:'malandro',apontar:'malandro',apresentar:'alegre',ombros:'preocupado',cintura:'malandro',
  palmas:'alegre',cocar:'pensativo',cruzar:'irritado',queixo:'pensativo',olhar:'desconfiado',pausa:'sereno',caminhar:'alegre',
  correr:'panico',tropecar:'susto',recuperar:'panico',entrar:'alegre',sair:'alegre',comemorar:'gargalhada'};
 const porExpressao={alegre:'alegre',entusiasmado:'gargalhada',curioso:'pensativo',desconfiado:'desconfiado',preocupado:'preocupado',
  confuso:'preocupado',surpreso:'susto',pensativo:'pensativo',confiante:'malandro',aliviado:'aliviado',piscar:'malandro',foco:'irritado'};
 const curta=[[0,'sereno'],[9,'tedio',7],[17,'enfado',4],[28,'aliviado',6],[53.4,'susto',2.4],[59.5,'espanto',4],[71,'disfarce',3],[84.5,'malandro',3],[110,'sereno',3]];
 const emEspera=[[0,'sereno'],[5,'pensativo'],[27,'alegre'],[37,'sereno'],[52,'tedio',4],[72,'irritado'],[88,'sereno'],
  [102,'malandro'],[130,'sereno'],[151,'tedio',7],[164,'aliviado',5],[177.4,'susto',2.4],[190,'preocupado'],[200,'sereno'],
  [204,'alegre'],[220,'gargalhada'],[230,'sereno']];
 function roteirizar(base,modo,duracoes){
  return {fim:base.total,...montarTrilha(base,modo,duracoes)};
 }
 function montarTrilha(base,modo,duracoes){
  const trilha=[[0,'sereno']],aperta=[],pisca=[];
  if(base.roteiroDoRosto)return base.roteiroDoRosto;
  if(modo==='espera')return {trilha:emEspera,aperta:[178],pisca:[2,42,94,98,136,206]};
  if(modo==='curta')return {trilha:curta,aperta:[54,85.3],pisca:[5,78]};
  if(modo==='rostos')return {trilha:base.trilha,aperta:base.etapas.map(e=>e.inicio+1).slice(1),pisca:[]};
  if(base.etapas)base.etapas.forEach((b,i)=>{
   const {id,duracao}=duracoes(b,i),k=b.duracao/duracao,em=t=>b.inicio+t*k;
   for(const [t,nome,passo] of porAcao[id]||[])trilha.push([em(t),nome,passo]);
   for(const t of apertos[id]||[])aperta.push(em(t));
   for(const t of piscadas[id]||[])pisca.push(em(t));
  });
  else if(base.marcos)base.marcos.forEach((t,i)=>trilha.push([t+(i?2:3),['alegre','malandro','alegre'][i]],...(i===base.marcos.length-1?[[base.total-9,'sereno',2.6]]:[])));
  else{
   const id=porExpressao[base.expressao]||porGesto[base.acao]||(base.objeto==='lupa'?'desconfiado':base.objeto?'alegre':'sereno'),fim=base.total;
   const forte=id==='susto'||id==='gargalhada';
   if(id!=='sereno')trilha.push([min(forte?2.4:4,fim*.15),id],[max(fim*.55,fim-9),'sereno',2.6]);
   else pisca.push(fim*.3,fim*.72);
   if(forte)aperta.push(min(3,fim*.12));
  }
  return {trilha,aperta,pisca};
 }
 function rosto(r,t,ajustes={},fala){
  const c=atuar(r.trilha,t,r.fim);
  for(const a of r.aperta)apertar(c,fase(t,a-2,a)*(1-fase(t,a+.2,a+2)));
  piscar(c,t,r.pisca);
  if(fala?.forma){
   const largo=.25*(c.mw-40),canto=.35*c.mc;
   for(const k in fala.forma)c[k]=m(c[k],fala.forma[k]+(k==='mw'?largo:k==='mc'?canto:0),fala.peso);
   c.trinco*=1-fala.peso;c.mz*=1-fala.peso;c.canto*=1-fala.peso;c.ms*=1-.5*fala.peso;
  }else if(fala?.peso){
   const v=fala.abertura,dito={mw:37-9*v,mc:9-6*v,mo:3+42*v,mt:5*v,mr:.5,mz:0,ms:0,trinco:0,dente:.22,lin:.5,canto:0};
   for(const k in dito)c[k]=m(c[k],dito[k],fala.peso);
  }
  if(ajustes.sobrancelhas!=null){c.bE-=2*ajustes.sobrancelhas;c.bD-=2*ajustes.sobrancelhas}
  if(ajustes.olhos!=null){const a=ajustes.olhos;c.eh*=max(1,a);for(const k of ['lidE','lidD'])c[k]=1-(1-c[k])*min(1,a)}
  if(ajustes.boca!=null)for(const k of ['mw','mc','mo','mt','dente','lin','trinco','mr'])c[k]=m(c[k],expressoes.alegre[k],ajustes.boca);
  if(ajustes.olhar!=null)c.gx=ajustes.olhar;
  return c;
 }
 function ensaio(motor,ajustes){
  const pausa=motor.gesto('pausa','auto',ajustes),ids=['sereno','alegre','panico','disfarce','gargalhada','susto','desconfiado','irritado','preocupado','malandro','pensativo','tedio','aliviado'],d=26;
  const etapas=ids.map((id,i)=>({id,nome:nomes[id],inicio:i*d,duracao:d,pico:i?9:4}));
  const total=ids.length*d+10,trilha=[...etapas.flatMap(e=>[[e.inicio+(e.inicio?.2:0),e.id,e.id==='susto'?2.6:3.4],...({susto:[[e.inicio+7.5,'espanto',4]],tedio:[[e.inicio+11,'enfado',4]]}[e.id]||[])]),[total-9,'sereno',3]];
  const indice=q=>min(ids.length-1,Math.floor(q/d));
  return Object.assign(LedgrAtor.agir(pausa,x=>pausa.calcular(1+(x-1)/total*pausa.total),total),{etapas,indice,trilha});
 }
 const trocar=(a,b,f)=>Object.fromEntries(Object.keys({...a,...b}).map(k=>[k,m(a[k]??0,b[k]??0,f)]));
 const novos=['fechado','fresta','orgulhoso','encantado','envergonhado','concentrado','tonto','triste','bocejo','cochicho'];
 LedgrRosto={expressoes,nomes,novos,roteirizar,rosto,ensaio,instalar,trocar};
})();

(() => {
 const criar=MovimentosLedgr.criarSVG,{misturar:m,fase}=LedgrAtor,{min,max,sin,cos,PI}=Math,rad=PI/180;
 const tinta='#020202',TRACO=15.5,DEDO=48,PALMA=[61,0],RAIO=55;
 const limite=v=>min(1,max(0,v)),num=v=>Math.round(v*10)/10;
 const entre=(a,b,f)=>[m(a[0],b[0],f),m(a[1],b[1],f)];
 const curva=(a,b,c)=>'M'+num(a[0])+' '+num(a[1])+'Q'+num(b[0])+' '+num(b[1])+' '+num(c[0])+' '+num(c[1]);
 const andar=([x,y],ang,d)=>[x+d*cos(ang*rad),y+d*sin(ang*rad)];
 const RAIZ=[[88,-29],[97,0],[87,29]],LONGO=[43,49,39];

 function pose(p){
  const ext=limite(p.extensao||0),sinal=ext>.02?p.sinal:null;
  const fecho=sinal?m(p.dedos,1,ext):limite(p.dedos),aberta=limite(p.aberta||0)*(1-fase(fecho,.4,.8)),leque=p.leque||0;
  const costas=limite(p.costas??fase(p.pulso??90,100,118))*(1-ext),lado=1-2*costas;
  const achata=.86+.14*cos((p.giro||0)*rad);
  const dobra=fecho<.45?1-.5*fecho/.45:m(.5,-1,fase(fecho,.4,.9));
  const dedos=RAIZ.map(([x,y],i)=>{
   const solta=sinal==='apontar'&&i===0||sinal==='dois'&&i<2||sinal==='tres'?ext:0;
   const bate=p.tamborila==null?0:max(0,sin(p.tamborila+i*.95));
   const e=m(max(dobra,m(-1,.1,costas)),1.42,solta)*(1-.6*bate),vez=i-1;
   const abre=vez*(10+19*aberta+40*leque)*(1-solta)+(sinal==='dois'?vez*24+12:sinal==='tres'?vez*15:0)*solta;
   const raiz=[x,y*achata*m(1,.86,solta)],longo=max(0,e)*LONGO[i],meia=andar(raiz,abre,longo*.55);
   const cai=lado*(1-aberta)*(1-solta)*(12+26*fecho);
   return {e,raiz,meia,ponta:andar(meia,abre+cai,longo*.45)};
  });
  const punho=fase(fecho,.52,.86);
  let base=[42,-27],meio=entre([54,-64],[38,-68],aberta),ponta=entre([84,-72],[64,-90],aberta);
  base=entre(base,[46,-31],punho);meio=entre(meio,[64,-56],punho);ponta=entre(ponta,[90,-43],punho);
  if(sinal==='polegar'){base=entre(base,[44,-24],ext);meio=entre(meio,[42,-70],ext);ponta=entre(ponta,[64,-101],ext)}
  if(sinal==='apontar'){base=entre(base,[40,-25],ext);meio=entre(meio,[44,-68],ext);ponta=entre(ponta,[70,-82],ext)}
  for(const q of [base,meio,ponta])q[1]*=achata*lado;
  return {dedos,polegar:[base,meio,ponta],punho:sinal==='polegar'||sinal==='apontar'?punho*(1-ext):punho,fecho,aberta,achata,costas,sinal,ext,dorso:p.dorso||0};
 }
 function parte(pai,cor){
  const fora=criar(pai,'path',{stroke:tinta}),dentro=criar(pai,'path',{stroke:cor});
  let caminho,espessura;
  return {fora,dentro,por(d,largura=DEDO){
   const novo=largura>1?d:'';
   if(caminho!==novo){fora.setAttribute('d',novo);dentro.setAttribute('d',novo);caminho=novo}
   if(espessura!==largura){
    fora.setAttribute('stroke-width',num(largura));dentro.setAttribute('stroke-width',num(max(0,largura-TRACO)));
    espessura=largura;
   }
  }};
 }
 function montar(luva){
  for(const antigo of [...luva.children])antigo.setAttribute('display','none');
  const defs=luva.ownerSVGElement.querySelector('defs'),id=luva.id+'-luz';
  const luz=criar(defs,'radialGradient',{id,gradientUnits:'userSpaceOnUse',r:112});
  for(const [offset,cor] of [[0,'#ffffff'],[.7,'#fffefb'],[1,'#f8f0e3']])criar(luz,'stop',{offset,'stop-color':cor});
  const cor='url(#'+id+')',g=criar(luva,'g',{'data-luva':'',fill:'none','stroke-linecap':'round','stroke-linejoin':'round'});
  const manga=parte(g,cor),palmaFora=criar(g,'circle',{fill:tinta,r:RAIO});
  const dedos=[0,2,1].map(i=>[i,parte(g,cor)]).sort((a,b)=>a[0]-b[0]).map(a=>a[1]);
  const polegar={fora:criar(g,'path',{stroke:tinta})},palmaDentro=criar(g,'circle',{fill:cor,r:RAIO-TRACO/2});polegar.dentro=criar(g,'path',{stroke:cor});
  const riscos=[0,1,2].map(()=>criar(g,'path',{stroke:tinta,'stroke-width':5.4})),vinco=criar(g,'path',{stroke:tinta,'stroke-width':5.4});
  const dobrados=[2,1,0].map(()=>parte(g,cor)).reverse();
  const por=(q,d,w)=>{for(const [el,l] of [[q.fora,w],[q.dentro,w-TRACO]]){el.setAttribute('d',d);el.setAttribute('stroke-width',l)}};
  for(const c of [palmaFora,palmaDentro]){c.setAttribute('cx',PALMA[0]);c.setAttribute('cy',0)}
  return (p,angulo)=>{
   const q=pose(p),k=q.achata;
   const a=angulo*rad;
   luz.setAttribute('cx',num(74-38*sin(a)));luz.setAttribute('cy',num(-38*cos(a)));
   manga.por(curva([3,-21*k],[-3,0],[3,21*k]),41);
   q.dedos.forEach((d,i)=>{
    dedos[i].por(d.e>.04?curva(d.raiz,d.meia,d.ponta):'',d.e>.04?DEDO:0);
    const volta=max(0,-d.e+.12)*(1-q.costas),y=((i-1)*m(29,27,q.punho)+11*q.punho)*k;
    dobrados[i].por(volta?curva([104-3*Math.abs(i-1),y],[90,y+2],[104-40*min(1,volta)-(i===1?3:0),y+3]):'',volta?(DEDO-5)*fase(volta,0,.3):0);
   });
   por(polegar,curva(...q.polegar),q.sinal==='polegar'?DEDO+2:DEDO);
   const costas=fase(q.costas,.6,.95),palma=fase(q.aberta,.55,.85)*(1-fase(q.costas,.1,.45));
   riscos.forEach((r,i)=>{const y=(i-1)*17*k,x=64-Math.abs(i-1)*4;r.setAttribute('d',costas>.1?'M'+x+' '+num(y)+'L'+num(x+13*costas)+' '+num(y*1.12):'')});
   vinco.setAttribute('d',palma>.1?'M'+num(52-4*palma)+' '+num(20*k)+'Q'+num(64)+' '+num(8*k)+' '+num(64)+' '+num((20-34*palma)*k):'');
  };
 }
 function instalar(svg){
  const maos=['E','D'].map(l=>({s:l==='E'?-1:1,desenhar:montar(svg.querySelector('defs > [id$="-luva'+l+'"]'))}));
  return p=>{for(const {s,desenhar} of maos)desenhar(p[s],p[s].pulso-90)};
 }
 LedgrMaos={instalar,montar,parte,curva,DEDO,TRACO};
})();

(() => {
 const criar=MovimentosLedgr.criarSVG,{torso,ombros,apoioDoTenis}=MovimentosLedgr.estrutura;
 const {hypot,atan2,min,max,abs,floor,sin,cos,PI}=Math,rad=PI/180;
 function palma(p,s){
  const ombro=torso(null,p)(...ombros[s<0?'E':'D']),b=p[s].braco;
  const [x,y]=MecanicaLedgr.braco(ombro,s*b.saida-90,s*b.final-90,p.medidas?.braco).fim,a=p[s].pulso*rad;
  return [p.deslocamento+x+s*92*sin(a),y-92*cos(a)];
 }
 function ritmo(motor,relogio,taxa=24){
  const passo=12/taxa;
  const pose=t=>motor.calcular(1+relogio.pose(max(0,min(relogio.fim,t))));
  const desenho=t=>Math.round(floor(t/passo+1e-6)*passo*1e6)/1e6;
  const antes=t=>max(0,t-1);
  return {desenho,antes,pose};
 }
 function instalar(svg,ator){
  const defs=svg.querySelector('defs'),id=defs.querySelector('[id$="-livro"]').id;
  const filtro=criar(defs,'filter',{id:id+'-traco',filterUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'});
  const ruido=criar(filtro,'feTurbulence',{type:'fractalNoise',baseFrequency:'.016',numOctaves:1,result:'r'});
  criar(filtro,'feDisplacementMap',{in:'SourceGraphic',in2:'r',scale:2.3,xChannelSelector:'R',yChannelSelector:'G'});
  const folha=criar(svg,'g',{'data-folha':''});ator.before(folha);folha.append(ator);
  const usos=Object.fromEntries(['E','D'].map(l=>[l,ator.querySelector('use[href$="-luva'+l+'"]')]));
  const rastros=Object.fromEntries(['E','D'].map(l=>{
   const g=criar(ator,'g',{'data-rastro':l});usos[l].before(g);
   return [l,{forma:criar(g,'path',{fill:'#fffaf0',opacity:.82}),
    seco:criar(g,'path',{fill:'none',stroke:'#020202','stroke-width':6,'stroke-linecap':'round'})}];
  }));
  function borrar(p,antes,meio){
   for(const [l,s] of [['E',-1],['D',1]]){
    const r=rastros[l];usos[l].removeAttribute('transform');r.forma.setAttribute('d','');r.seco.setAttribute('d','');
    if(!antes||p.peca?.segurando&&s>0)continue;
    const local=q=>{const [x,y]=palma(q,s);return [x-q.deslocamento,y]};
    const a=local(antes),b=local(p),m=local(meio),dx=b[0]-a[0],dy=b[1]-a[1],d=hypot(dx,dy);
    const k=min(1,max(0,(d-44)/80));
    if(!k)continue;
    const ang=atan2(b[1]-m[1],b[0]-m[0])/rad;
    usos[l].setAttribute('transform','translate('+b+') rotate('+ang+') scale('+(1+.55*k)+' '+(1-.2*k)+') rotate('+(-ang)+') translate('+[-b[0],-b[1]]+')');
    if(k<.22)continue;
    const c=[2*m[0]-(a[0]+b[0])/2,2*m[1]-(a[1]+b[1])/2];
    const em=t=>[0,1].map(i=>(1-t)**2*a[i]+2*t*(1-t)*c[i]+t*t*b[i]);
    const normal=t=>{const x=2*(1-t)*(c[0]-a[0])+2*t*(b[0]-c[0]),y=2*(1-t)*(c[1]-a[1])+2*t*(b[1]-c[1]),n=hypot(x,y)||1;return [-y/n,x/n]};
    const borda=(t,w)=>{const [x,y]=em(t),[u,v]=normal(t);return [x+u*w,y+v*w].map(n=>n.toFixed(1)).join(' ')};
    const largura=t=>30+28*t,fios=[[-.95,.2],[-.6,.02],[-.22,.24],[.16,0],[.52,.2],[.95,.06]];
    const ts=[.35,.55,.8,1];
    r.forma.setAttribute('d','M'+[...fios.flatMap(([w,de],i)=>i?[borda(.34,largura(.3)*(w+fios[i-1][0])/2),borda(de,w*largura(de))]:[borda(de,w*largura(de))]),
     ...ts.map(t=>borda(t,largura(t))),...[...ts].reverse().map(t=>borda(t,-largura(t)))].join('L')+'Z');
    const risco=(w,de,ate)=>'M'+borda(de,w*largura(de))+'Q'+borda((de+ate)/2,w*largura((de+ate)/2))+' '+borda(ate,w*largura(ate));
    r.seco.setAttribute('d',[[-1.02,.22,.9],[-.35,.05,.4],[.3,.02,.46],[1.02,.1,.9]].map(a=>risco(...a)).join(''));
   }
  }
  function tremer(t,p,ligado){
   if(!ligado){folha.removeAttribute('filter');return}
   const de=min(p.deslocamento,0)-260,ate=max(p.deslocamento,0)+1380;
   for(const [k,v] of Object.entries({x:de,y:-320,width:ate-de,height:1330}))filtro.setAttribute(k,v);
   ruido.setAttribute('seed',3+7*(floor(t/3+1e-6)%4));
   folha.setAttribute('filter','url(#'+filtro.id+')');
  }
  return {borrar,tremer};
 }
 function pisar(pe,angulo,altura){
  if(pe.altura||pe.angulo)return;
  pe.angulo=angulo;pe.x+=apoioDoTenis(angulo).dx;pe.altura=max(0,altura);
 }
 function pes(p,c){
  const k=p.peca?.segurando?.3:1,pulo=c.pulo*k;
  p.x+=c.quadril;
  const x=p.x,y=p.y,antes=[-1,1].map(s=>({...p[s].pe}));
  for(const f of [1,.7,.4,.15,0]){
   p.x=x;p.y=y-pulo;
   [-1,1].forEach((s,i)=>{p[s].pe={...antes[i]}});
   pisar(p[1].pe,c.pe1*f,c.h1*f+pulo);pisar(p[-1].pe,c.pe2*f,c.h2*f+pulo);
   if(MovimentosLedgr.estrutura.assentar(p))return;
  }
 }
 const curva=x=>{x=min(1,max(0,x));return x*x*(3-2*x)};
 function arrastar(p,antes){
  const perto=antes(.5),meio=antes(1.5),longe=antes(2.5);
  for(const s of [-1,1]){
   if(s>0&&(p.peca?.carga||p.peca?.segurando))continue;
   const a=p[s],desvio=longe[s].pulso-longe[s].braco.final;
   a.braco.saida=perto[s].braco.saida;a.braco.final=meio[s].braco.final;
   const solto=desvio+.55*(longe[s].braco.final-meio[s].braco.final);
   a.pulso=a.braco.guia=a.braco.final+max(-25,min(25,solto));
   a.giro=longe[s].giro;
  }
  const vai=p.x+p.deslocamento-perto.x-perto.deslocamento;
  p.cara={...p.cara,curva:p.cara.curva-13*Math.tanh(vai/11)};
  return p;
 }
 function ondular(p,f,solta){
  let forca=solta;
  if(forca<.002)return p;
  const bate=d=>cos(4*PI*f-d),lado=d=>sin(2*PI*f-d);
  const base={x:p.x,y:p.y,sy:p.sy,r:p.r,pes:[-1,1].map(s=>({...p[s].pe}))};
  for(const k of [forca,forca*.5,0]){
   p.x=base.x+6*k*lado(0);p.y=base.y+4.5*k*(1-bate(0));p.sy=base.sy+.017*k*bate(.35);p.r=base.r+.8*k*(1+lado(.5));
   [-1,1].forEach((s,i)=>{
    p[s].pe={...base.pes[i]};
    p[s].pe.pressao=max(0,min(1,p[s].pe.pressao+s*.16*k*lado(0)));
   });
   if(MovimentosLedgr.estrutura.assentar(p)){solta=forca=k;break}
  }
  for(const s of [-1,1]){
   if(s>0&&(p.peca?.carga||p.peca?.segurando))continue;
   const a=p[s],desvio=a.pulso-a.braco.final,forca=solta*(1-.8*max(0,min(1,p.cara['w'+(s<0?'E':'D')])));
   a.braco.saida+=forca*(3.5*bate(.8)+s*3*lado(.7));
   a.braco.final+=forca*(6.5*bate(1.5)+s*5*lado(1.3));
   a.pulso=a.braco.guia=a.braco.final+max(-25,min(25,desvio+forca*(6*bate(2.3)+s*4*lado(2))));
   a.dedos=max(0,min(1,a.dedos+.07*forca*bate(2.7+s*.5)));
  }
  p.folhas+=3*forca*bate(1.6);
  const c=p.cara={...p.cara};
  c.curva+=6*forca*lado(-.9);c.fy+=2.6*forca*bate(.9);c.fx+=2.4*forca*lado(.8);c.bE-=1.8*forca*bate(1.4);c.bD-=1.8*forca*bate(1.4);
  return p;
 }
 function marchar(p,t,forca,corrida=0){
  if(forca<.002)return p;
  const bate=d=>cos(2*PI*(t-1.2-d)/6),lado=d=>sin(2*PI*(t-d)/12);
  const base={x:p.x,y:p.y,sy:p.sy,r:p.r},k0=forca*(1+.35*corrida);
  for(const k of [k0,k0*.6,k0*.3,0]){
   p.y=base.y+8*k*bate(0);p.sy=base.sy-.034*k*bate(.2);p.x=base.x+3*k*lado(.5);p.r=base.r+1.5*k*bate(1)+1.1*k*lado(0);
   if(MovimentosLedgr.estrutura.assentar(p))break;
  }
  for(const s of [-1,1]){
   const a=p[s],solto=a.pulso-a.braco.final;
   a.braco.saida+=k0*(4*bate(.8)-s*5*lado(1));
   a.braco.final+=k0*(8*bate(1.5)-s*11*lado(1.6));
   const teto=212,passa=a.braco.final-teto;
   if(s<0&&passa>0)a.braco.final=teto+12*Math.tanh(passa/30);
   a.pulso=a.braco.guia=a.braco.final+max(-25,min(25,solto+k0*(13*bate(2.4)-s*9*lado(2.6))));
   a.dedos=max(0,min(1,a.dedos-.16*k0*(1+bate(2.6))));
  }
  p.folhas+=5*k0*bate(1.8);
  const c=p.cara={...p.cara};
  c.curva+=k0*(-8*lado(1.2)-5*bate(1.4));c.fy+=5*k0*bate(1.3);c.fx+=3*k0*lado(1.5);c.bE-=3.5*k0*bate(2);c.bD-=3.5*k0*bate(2);
  return p;
 }
 function pender(p,s,angulo,curta,inclina,k){
  const E=MovimentosLedgr.estrutura,[qx,qy]=E.torso(null,p)(...E.quadris[s<0?'E':'D']);
  const r=(p.medidas.perna-curta),a=angulo*PI/180,pe=p[s].pe;
  const {c,r:sen,dy}=E.apoioDoTenis(inclina);
  const x=qx+r*sin(a)-143*sen,altura=930-dy-143*c-(qy+r*cos(a));
  pe.x=pe.x+(x-pe.x)*k;pe.angulo=inclina;pe.altura=max(0,pe.altura+(altura-pe.altura)*k);pe.pressao=0;
 }
 function limpar(svg,ator){
  for(const u of ator.querySelectorAll(':scope > use[stroke="#d9d9d9"],:scope > use[stroke="#fafafa"]'))u.remove();
  const filete=ator.querySelector('use[stroke="#eaeaea"][href$="-pernaE"]');
  if(filete){
   const perna=ator.querySelector('use[href$="-pernaD"]').getAttribute('href'),id=perna.slice(1)+'-cruza';
   const m=criar(svg.querySelector('defs'),'mask',{id,maskUnits:'userSpaceOnUse',x:-200,y:300,width:1600,height:800});
   criar(m,'use',{href:perna,stroke:'#fff','stroke-width':48,fill:'none'});
   criar(m,'use',{href:perna.replace('pernaD','tenisD'),style:'filter:brightness(0) invert(1)'});
   filete.setAttribute('mask','url(#'+id+')');
  }
 }
 LedgrDesenho={pender,limpar,marchar,arrastar,ondular,curva,ritmo,instalar,pes,palma};
})();

(() => {
 const A=LedgrAtor,M=MovimentosLedgr,{janela,fase,misturar:lerp}=A;
 const percurso=new Set(['entrar','sair','caminhar','correr']);
 const pulso=(t,c,w)=>janela(t,c-w,c,c,c+w);
 const limitar=(x,a,b)=>Math.max(a,Math.min(b,x));
 const pontoForte={acenar:16,joinha:15,apontar:17,apresentar:17,ombros:14,cintura:16,
  palmas:13,cocar:17,cruzar:19,queixo:16,olhar:7,pausa:4,comemorar:3};
 function apoio(p){
  if(!M.estrutura.assentar(p))throw Error('Movimento fora do alcance das pernas');
  return p;
 }
 function centro(p){
  let x=0;
  for(const s of [-1,1]){
   const a=p[s],b=a.braco;
   const curva=MecanicaLedgr.braco([0,0],s*b.saida-90,s*b.final-90,p.medidas.braco);
   const palma=curva.fim[0]+s*76*Math.sin(a.pulso*Math.PI/180);
   x+=.42*curva.ponto(.5)[0]+.58*palma;
  }
  return x;
 }
 function atuar(p,prev,q,n,acao){
  const f=janela(q,0,3,n-3,n);
  if(!f)return p;
  const v=prev.y-p.y+235*(p.sy-prev.sy);
  p.folhas+=f*(.34*(prev.folhas-p.folhas)-4.8*Math.tanh(v/25));
  if(percurso.has(acao))return p;
  const aereo=acao==='comemorar',instavel=['tropecar','recuperar'].includes(acao);
  const contato=['cocar','cruzar','palmas','queixo','cintura'].includes(acao);
  const sustento=janela(q,n*.23,n*.37,n*.63,n*.8);
  const respiracao=sustento*Math.sin((q-n*.32)*Math.PI/13);
  const ar=acao==='pausa'?1.7:contato?.86:1.1;
  for(const s of [-1,1]){
   const a=p[s],b=prev[s],segura=a.sinal||contato;
   const velocidade=b.pulso-a.pulso;
   const alivio=instavel||aereo?0:ar*respiracao;
   a.braco.final+=f*(segura?.09:.16)*(b.braco.final-a.braco.final)+alivio*s;
   const arrasto=f*(segura?.15:.29)*velocidade;
   const desvio=limitar(a.pulso+arrasto+alivio*s-a.braco.final,-24.8,24.8);
   a.pulso=a.braco.guia=a.braco.final+desvio;
   a.giro+=f*(.19*(b.giro-a.giro)+1.6*Math.tanh(velocidade/14));
   a.dedos=lerp(a.dedos,b.dedos,f*.16);
  }
  if(instavel)return p;
  if(aereo){
   const carga=pulso(q,18.9,2.1)-.42*pulso(q,21.6,2.5);
   p.y+=3*carga;p.sy-=.011*carga;p.folhas-=2.7*carga;
   return apoio(p);
  }
  const momento=f*Math.tanh((centro(p)*.76+centro(prev)*.24)/88);
  const resposta=contato?.58:1;
  p.x-=6.4*resposta*momento;
  p.r-=1.25*resposta*momento;
  p.y+=.9*respiracao+1.75*Math.abs(momento);
  p.folhas+=respiracao*1.35;
  for(const s of [-1,1])p[s].pe.pressao-=s*.16*momento;
  return apoio(p);
 }
 function gesto(acao,expressao='auto',controles={}){
  const c=A.gesto(acao,expressao,controles);
  const modelo=A.agir(c,n=>atuar(c.calcular(n),c.calcular(Math.max(n-.9,1)),n-1,c.total,acao));
  modelo.acao=acao;
  return modelo;
 }
 function objeto(id,expressao,controles){
  const o=LedgrObjetos,base=o.objeto(id,expressao,controles);
  const peso=o.catalogo[id].peso;
  const c=A.agir(base,n=>{
   const q=n-1,p=base.calcular(n);
   const erguer=pulso(q,15,4)-.52*pulso(q,21,5);
   const frear=pulso(q,46,5)-.42*pulso(q,51,3);
   const carga=peso*(erguer+frear);
   p.y+=4.2*carga;p.r-=1.45*carga;p.x-=4*carga;
   p[-1].pe.pressao+=.16*carga;
   p.folhas-=3*peso*(pulso(q,17,4)+pulso(q,48,4));
   p.peca.angulo+=peso*(4*erguer-3*frear);
   p[1].pulso=p[1].braco.guia+=3.4*carga;
   return apoio(p);
  });
  return Object.assign(c,{objeto:id,repouso:base.repouso});
 }
 function dirigir(base){
  const e=base.etapas;
  function calcular(n){
   const q=n-1,b=e[base.indice(q)],t=q-b.inicio;
   const p=base.calcular(n),prev=base.calcular(Math.max(1,n-.9));
   atuar(p,prev,t,b.duracao,b.gesto);
   const observar=janela(q,68,81,93,107);
   const buscar=janela(q,101,113,119,125);
   const soltar=janela(q,174,182,194,202);
   const impulso=janela(q,218,226,229,232);
   const carga=observar*.52+buscar+soltar*.83-impulso*.55;
   p.r+=1.8*carga;p.x+=6*carga;
   p.y+=2.8*buscar-2.1*soltar+3.2*impulso;
   p.folhas+=2.6*(pulso(q,116,6)-pulso(q,181,6)+pulso(q,229,4));
   const mover=(a,x)=>{
    a.braco.saida-=x*.36;a.braco.final-=x;
    a.braco.guia=a.pulso-=x;
   };
   mover(p[1],11*buscar+13*soltar+7*impulso);
   mover(p[-1],-4*buscar+6*impulso);
   p[1].pe.pressao+=.1*carga;p[-1].pe.pressao-=.1*carga;
   if(p.peca.segurando){
    const t=q-e[3].inicio;
    p.peca.angulo+=2.5*pulso(t,18,5)-1.8*pulso(t,23,5)+1.4*pulso(t,47,4);
   }
   return apoio(p);
  }
  return Object.assign(A.agir(base,calcular),{indice:base.indice,etapas:e,objeto:base.objeto,repouso:base.repouso});
 }
 function interpolar(a,b,q,d){
  if(q<=0)return a;
  if(q>=d)return b;
  const f=fase(q,0,d),atraso=k=>fase(q,k,d-2+k);
  const p={...a};
  for(const k of ['x','y','sy','r','folhas','abertura','elevacao','assimetria','giroSobrancelha',
   'riso','sorriso','arco','foco','olhar','fechar']){
   const t=k==='olhar'?fase(q,0,d*.64):k==='folhas'?atraso(2):f;
   p[k]=lerp(a[k]??0,b[k]??0,t);
  }
  if(a.cartoon&&b.cartoon){
   const fx=p.cartoon={...(f<.5?a:b).cartoon};
   for(const k of ['susto','sorriso','aperto','duvida'])fx[k]=lerp(a.cartoon[k],b.cartoon[k],f);
   fx.vento=fx.impacto=0;
   fx.tipo='troca';
  }
  if(a.cara&&b.cara)p.cara=LedgrRosto.trocar(a.cara,b.cara,f);
  if(a.labio||b.labio)p.labio=[45,0,0,0].map((v,i)=>lerp(a.labio?.[i]??v,b.labio?.[i]??v,f));
  for(const s of [-1,1]){
   const u=a[s],v=b[s],z=p[s]={...u,braco:{},pe:{...u.pe}};
   z.pe.pressao=lerp(u.pe.pressao,v.pe.pressao,f);
   z.braco.saida=lerp(u.braco.saida,v.braco.saida,atraso(0));
   z.braco.final=lerp(u.braco.final,v.braco.final,atraso(1));
   const mao=lerp(u.pulso,v.pulso,atraso(1.55));
   z.pulso=z.braco.guia=z.braco.final+limitar(mao-z.braco.final,-25,25);
   for(const k of ['dedos','giro','leque','aberta','dorso','extensao'])z[k]=lerp(u[k]??0,v[k]??0,atraso(2));
   if(u.sinal!==v.sinal){
    const antes=q<d/2;
    const etapa=antes?fase(q,.04*d,.48*d):fase(q,.52*d,.98*d);
    z.sinal=q<d/2?u.sinal:v.sinal;
    z.extensao=q<d/2?(u.extensao||0)*(1-fase(q,0,d*.43)):(v.extensao||0)*fase(q,d*.57,d);
    for(const k of ['dedos','aberta','giro']){
     const fechado=k==='dedos'?1:0;
     z[k]=antes?lerp(u[k]??0,fechado,etapa):lerp(fechado,v[k]??0,etapa);
    }
   }
  }
  return apoio(p);
 }
 function trocar(a,n,b,duracao,prepararVolta=x=>x){
  if(a.acao==='sair'&&!a.juncao){
   const saida=a,retorno=prepararVolta(gesto('entrar'));
   const dx=saida.calcular(51).deslocamento-retorno.calcular(33).deslocamento;
   a=A.agir(saida,i=>{
    if(i<=51)return saida.calcular(i);
    const p=retorno.calcular(i-18);p.deslocamento+=dx;return p;
   },68);
   a.acao='sair';
  }
  let fim=n;
  if(percurso.has(a.acao))fim=a.total;
  while(fim<a.total){
   const p=a.calcular(1+fim);
   if([1,-1].every(s=>Math.abs(p[s].pe.altura)<.001&&Math.abs(p[s].pe.x-(s>0?642.7:500))<.001))break;
   fim=Math.min(fim+1,a.total);
  }
  const comeco=pontoForte[b.acao]??0;
  const origem=a.calcular(1+fim),alvo=b.calcular(1+comeco);
  const dx=origem.deslocamento-alvo.deslocamento;
  const angulo=Math.max(...[-1,1].flatMap(s=>['saida','final'].map(k=>Math.abs(origem[s].braco[k]-alvo[s].braco[k]))));
  const d=duracao??Math.max(9,Math.ceil(angulo/16)+3),espera=fim-n;
  const calcular=i=>{
   const q=i-1-espera;
   if(q<0)return a.calcular(n+i);
   const destino=b.calcular(1+comeco+Math.max(0,q-d));
   destino.deslocamento+=dx;
   return q<d?interpolar(origem,destino,q,d):destino;
  };
  const modelo=A.agir(a,calcular,espera+d+b.total-comeco);
  modelo.acao=b.acao;modelo.camera=t=>lerp(a.camera?.(n)??0,dx,fase(t,0,espera+d));modelo.juncao={espera,d,comeco};
  modelo.caixa=a.caixa;
  return modelo;
 }
 function passagem(expressao,controles,refinado=true){
  const motor=refinado?LedgrMovimento:A;
  let c=motor.gesto('acenar',expressao,controles),corte=18;
  const marcos=[0];
  for(const nome of ['joinha','apontar']){
   const antigo=c,inicio=corte;
   const resto=motor.trocar(antigo,inicio,motor.gesto(nome,expressao,controles));
   c=A.agir(antigo,i=>i-1<inicio?antigo.calcular(i):resto.calcular(i-inicio),inicio+resto.total);
   marcos.push(inicio);
   corte=c.total-20;
  }
  c.marcos=marcos;return c;
 }
 LedgrMovimento={gesto,trocar,dirigir,passagem,objeto};
})();

(() => {
 const criar=MovimentosLedgr.criarSVG;
 const estilos={
  papel:{nome:'Papel',capa:'#fffefa',sombra:'#eae9e9',lombo:'#959595',linha:7.2,rosto:1.015},
  gravura:{nome:'Gravura',capa:'#fff3e4',sombra:'#e1d3bc',lombo:'#72695e',linha:8.1,rosto:1.055},
  cinema:{nome:'Cinema',capa:'#fffdfa',sombra:'#d6cbc0',lombo:'#383531',linha:9,rosto:1.098}
 };
 function aplicar(svg,id,ator,sombra,tons){
  if(!estilos[id])return ()=>{};
  const e=estilos[id],cinema=id==='cinema',gravura=id==='gravura',papel=id==='papel';
  const defs=svg.querySelector('defs'),get=k=>defs.querySelector('[id$="-'+k+'"]');
  const livro=get('livro'),corpo=livro.children[1],lombo=corpo.children[1];
  const prefixo=livro.id+'-';
  const ref=k=>'url(#'+prefixo+k+')';
  function luz(k,tons){
   const g=criar(defs,'linearGradient',{id:prefixo+k,x1:'.3',x2:'.7',y1:'0',y2:'1'});
   for(const [offset,cor] of tons)criar(g,'stop',{offset,'stop-color':cor});
   return g;
  }
  luz('face',[[0,'#fffefa'],[.72,e.capa],[1,papel?'#f3f2f2':gravura?'#f5e1ca':'#ece5db']]);
  luz('dobra',[[0,'#fafafa'],[.12,e.capa],[.91,e.capa],[.94,e.sombra],[1,e.capa]]);
  const lombada=criar(defs,'pattern',{id:prefixo+'lombo',width:8,height:8,patternUnits:'userSpaceOnUse'});
  criar(lombada,'rect',{width:8,height:8,fill:e.lombo});
  if(gravura)criar(lombada,'path',{d:'M-1 1l2 -2M-1 9L9 -1M7 9l2 -2',stroke:'#201f1d','stroke-width':1.35,opacity:.53});
  lombo.setAttribute('fill',ref('lombo'));
  const banda=criar(corpo,'g',{fill:'none','stroke-linecap':'round'});
  lombo.after(banda);
  criar(banda,'path',{d:'M281 288Q297 430 332 636',stroke:'#fff3e4',opacity:papel?.32:.46,'stroke-width':cinema?4:3});
  if(!papel){
   criar(banda,'path',{d:'M285 307l58 -11M287 319l58 -11M326 589l58 -11M328 601l58 -11',
    stroke:cinema?'#e1ad66':'#fff3e4','stroke-width':cinema?6:3.5});
  }
  if(cinema)criar(banda,'path',{d:'M322 351l10 -16 14 11 -10 16Z',fill:'#e1ad66'});
  const rosto=livro.querySelector('[data-rosto]');
  const olhos=[...rosto.querySelectorAll('[data-parte^="olho-"]')];
  const sobrancelhas=[...rosto.querySelectorAll('[data-parte^="sobrancelha"]')];
  const borda=livro.firstElementChild;
  borda.setAttribute('stroke','#020202');borda.setAttribute('stroke-width',cinema?3:gravura?1.6:.4);
  borda.setAttribute('stroke-linejoin','round');
  const maos=[];
  for(const lado of ['E','D']){
   const luva=get('luva'+lado),tinta=luva.querySelector('g[stroke]');
   tinta.setAttribute('stroke-width',e.linha);
   tinta.firstElementChild.setAttribute('stroke-width',e.linha+1);
   for(const vinco of [...tinta.children].slice(1))vinco.setAttribute('stroke-width',e.linha*.82);
   const luzMao=criar(defs,'radialGradient',{id:prefixo+'mao'+lado,cx:'.45',cy:'.33',r:'.68'});
   for(const [offset,cor] of [[0,'#ffffff'],[.53,'#fffefa'],[.72,e.capa],[.76,e.sombra],[1,papel?'#d6d3cf':gravura?'#caba9e':'#bcb2aa']])
    criar(luzMao,'stop',{offset,'stop-color':cor});
   maos.push({luva,luzMao,lado,s:lado==='E'?-1:1});
   const pe=get('tenis'+lado);
   pe.firstElementChild.setAttribute('stroke','#020202');
   pe.firstElementChild.setAttribute('stroke-width',cinema?2:.7);
  }
  const contatos=[-1,1].map(s=>{
   const g=criar(svg,'ellipse',{fill:'#171917',cy:932});
   ator.before(g);return {s,g};
  });
  const pecinha=ator.querySelector('[data-peca]');
  function colorir(){
   for(const parte of tons){
    const grupo=parte.closest('[data-mao]');
    const k=grupo?'mao'+grupo.dataset.mao:livro.contains(parte)?'face':'dobra';
    parte.setAttribute('fill',ref(k));
   }
  }
  return (p,mudou)=>{
   if(mudou){colorir();ator.style.filter='none'}
   const giro=p.giroSobrancelha||0;
   for(const [i,olho] of olhos.entries()){
    const reacao=Math.tanh((p.riso||0)+Math.abs(giro)/10+(p.fechar||0)*.65);
    const k=e.rosto+(cinema?.05:.03)*reacao;
    const forca=papel?.08:gravura?.26:.42;
    const altura=forca*((p.elevacao||0)+(i?1:-1)*(p.assimetria||0)*.6);
    sobrancelhas[i].style.translate='0 '+altura+'px';
    const x=i?640:503,y=i?374:394;

    olho.querySelector('path').setAttribute('transform','translate('+x+' '+y+') scale('+k+' '+k+') translate('+(-x)+' '+(-y)+')');
   }
   for(const {luzMao,s} of maos){
    luzMao.setAttribute('gradientTransform','rotate('+(90-p[s].pulso)+' .5 .5)');
   }
   const a=Math.max(0,Math.min(1,Math.min(p[-1].pe.altura,p[1].pe.altura)/168));
   sombra.setAttribute('opacity',.42-.26*a);
   sombra.setAttribute('rx',188-110*a);
   for(const {s,g} of contatos){
    const pe=p[s].pe,h=Math.min(1,Math.max(0,pe.altura/72));
    const f=Math.min(1,Math.max(0,pe.pressao));
    g.setAttribute('cx',p.deslocamento+pe.x+37*(pe.perfil??1));
    g.setAttribute('rx',(89+14*f)*(1-.58*h));g.setAttribute('ry',8+4*f);
    g.setAttribute('opacity',.94*(1-h));
   }
   if(pecinha){
    const angle=p.peca.angulo;
    const pivot=p.peca.carga*(p.peca.id==='lupa'?.3:1);
    pecinha.firstElementChild.setAttribute('transform','matrix('+(1-.054*pivot)+' '+(.026*pivot)+' '+(-.008*angle*pivot)+' 1 0 0)');
   }
  };
 }
 LedgrTraco={estilos,aplicar};
})();

(() => {
 const A=LedgrAtor,{fase,janela:j,misturar:m}=A;
 const pulso=(x,c,w)=>j(x,c-w,c,c,c+w);
 const limitar=(x,a,b)=>Math.max(a,Math.min(b,x));
 const linear=x=>x;
 function relogio(modelo,modo,ligado){
  const fim=modelo.total;
  if(!ligado||modelo.original||['espera','rostos','curta','cenario','fala','novos'].includes(modo))return {fim,pose:linear,tempo:linear};
  const chaves=modo==='atuacao'?
   [[0,0],[9,15],[19,35],[25,48],[28,53],[33,63],[42,73],[48,88],
    [53,97],[60,108],[64,120],[66,123],[69,129],[72,132],[79,148],
    [82,154],[87,162],[95,173],[102,184],[106,189],[109,193],[113,197],
    [116,201],[118,203],[121,206],[128,216]]:
   modo==='demo'?
   [[0,0],[34,50],[39,60],[47,75],[52,86],[61,98],[69,116],[76,127],
    [86,140],[89,145],[92,149],[95,152],[102,164],[110,177],[117,192],
    [121,198],[125,204],[134,216],[141,228],[145,233],[148,237],[152,241],
    [155,245],[157,247],[160,250],[167,260]]:
   [[0,0],[Math.round(fim*(modo==='objetos'? .77:.8)*2)/2,fim]];
  const ultimo=chaves.length-1,duracao=chaves[ultimo][0];
  const inclinacoes=chaves.slice(1).map(([t,q],i)=>(q-chaves[i][1])/(t-chaves[i][0]));
  const v=chaves.map((_,i)=>i===0?inclinacoes[0]:i===ultimo?inclinacoes[i-1]:
    2/(1/inclinacoes[i-1]+1/inclinacoes[i]));
  function pose(t){
   if(t<=0)return 0;if(t>=duracao)return fim;
   const i=chaves.findLastIndex(a=>a[0]<=t);
   const [a,x]=chaves[i],[b,y]=chaves[i+1],h=b-a,u=(t-a)/h;
   return x+(y-x)*u*u*(3-2*u)+h*u*(1-u)*((1-u)*v[i]-u*v[i+1]);
  }
  function tempo(q){
   if(q<=0)return 0;if(q>=fim)return duracao;
   let a=0,b=duracao;
   for(let i=0;i<32;i++){const t=(a+b)/2;if(pose(t)<q)a=t;else b=t}
   return (a+b)/2;
  }
  return {fim:duracao,pose,tempo};
 }
 function balanco(a,ombro,final,mao){
  a.braco.saida+=ombro;a.braco.final+=final;
  a.pulso=a.braco.guia=a.braco.final+limitar(a.pulso+mao-a.braco.final,-25,25);
 }
 function aplicar(p,tipo,t,n,voz,trecho,acao){
  const f=j(t,0,3,n-4,n),d=p[1],e=p[-1];
  const fx={tipo,t,n,voz,susto:0,sorriso:0,aperto:0,olhar:0,impacto:0,vento:0,duvida:0};
  p.cartoon=fx;
  const inclinar=(x,r,y,sy)=>{
   p.x+=x;p.r+=r;p.y+=y;p.sy+=sy;
   for(const s of [-1,1])p[s].pe.pressao=limitar(p[s].pe.pressao+s*(x*.012+r*.015),0,1);
  };
  const pulo=tipo==='comemorar';
  if(tipo==='espera'||tipo==='esperar'||tipo==='pausa'){
   LedgrEspera.atuar(p,t,trecho||0,balanco);
  }else if(tipo==='rosto'){
   const c=p.cara;
   inclinar(c.cx,c.cr,c.cy,c.csy);
   balanco(e,c.e1,c.e2,c.e3);balanco(d,c.d1,c.d2,c.d3);
   e.aberta=m(e.aberta||0,1,limitar(c.ea,0,1));d.aberta=m(d.aberta||0,1,limitar(c.da,0,1));
   p.folhas+=.35*c.curva;
   for(const s of [-1,1])p[s].dedos=m(p[s].dedos,1,limitar(c.punho,0,1));
  }else if(tipo==='olhar'){
   const s=j(t,2,9,12,21)-.88*j(t,19,27,31,45);
   const atraso=j(t,5,12,16,25)-.88*j(t,22,30,34,47);
   inclinar(5*s,-2.1*s,2*Math.abs(s),-.014*s);
   balanco(e,6*s,11*atraso,13*atraso);balanco(d,4*s,-11*atraso,-12*atraso);
   p.folhas+=3*(atraso-s);fx.olhar=.6*s;
  }else if(tipo==='pensar'||tipo==='queixo'){
   const preparar=pulso(t,5,4),erguer=j(t,6,13,24,35),ideia=pulso(t,23,4);
   inclinar(7*preparar-6*erguer,4*preparar-4*erguer,8*preparar,-.055*preparar+.022*erguer);
   fx.olhar=-erguer;fx.duvida=erguer;
   p.foco+=6*erguer;p.assimetria+=4*ideia;p.folhas+=4*pulso(t,12,4);
   balanco(e,-13*erguer,15*erguer,17*j(t,8,15,26,37));
   e.dedos=m(e.dedos,.76,erguer);
  }else if(tipo==='duvidar'){
   const inclina=j(t,3,10,n-11,n-1),duvida=pulso(t,n*.57,4);
   inclinar(11*inclina,3.6*inclina-2.2*duvida,5*inclina,-.062*inclina);
   fx.aperto=inclina;fx.duvida=inclina;fx.olhar=inclina;
   p.abertura=m(p.abertura,.39,inclina);p.folhas-=4*inclina;
   balanco(e,-9*inclina,19*inclina,17*inclina);
   balanco(d,4*duvida,-18*inclina,-19*inclina);
   e.dedos=m(e.dedos,.87,inclina);
  }else if(tipo==='descobrir'){
   const susto=j(t,2.5,6,13,21),pre=pulso(t,2.3,2.3),freio=pulso(t,16,4.6);
   const solta=j(t,4,8,14,22),segura=p.peca?.segurando;
   const k=segura? .25:1;
   inclinar(k*(9*pre-14*susto+8*freio),k*(4*pre-5*susto+4*freio),8*pre+4*freio,
    -.077*pre+(segura? .014:.063)*susto-.045*freio);
   p.folhas+=9*pulso(t,7,3)-6*freio;
   fx.susto=susto;fx.aperto=pre;fx.impacto=pulso(t,7,4);fx.olhar=susto;
   p.abertura=m(p.abertura,.22,pre);
   for(const s of [-1,1]){
    if(s===1&&segura)continue;
    const a=p[s],sai=j(t,3,7+s*.5,14,22);
    balanco(a,-8*sai,-(29+12*s)*sai,-(33+12*s)*solta);
    a.giro+=s*16*solta;a.leque=(a.leque||0)+.07*sai;
   }
  }else if(tipo==='explicar'||tipo==='apontar'){
   const pre=pulso(t,6,4.5),vai=j(t,7,12,23,31),assenta=pulso(t,16,4);
   inclinar(-10*pre+9*vai,-5*pre+3.5*vai-3*assenta,7*pre,-.065*pre+.032*vai-.04*assenta);
   fx.sorriso=j(t,10,15,23,31);fx.vento=pulso(t,11,3);fx.olhar=vai;
   p.folhas+=5*pulso(t,13,3)-3*assenta;
   balanco(e,-8*vai,-16*vai,-18*j(t,9,15,25,33));
  }else if(pulo){
   const pre=pulso(t,5,4),subida=pulso(t,8,2.6),topo=j(t,8,11,13,16);
   const pouso=pulso(t,18.6,2.5),volta=pulso(t,21.9,3);
   inclinar(-5*pre+9*topo,2.4*pre-5*topo+3*volta,10*pre+11*pouso,
    -.09*pre+.075*subida+.024*topo-.093*pouso+.045*volta);
   fx.sorriso=j(t,6,10,14,19)+.64*pulso(t,23,5);fx.aperto=Math.max(pre,pouso);
   fx.impacto=pouso;fx.vento=subida;
   p.folhas+=8*pulso(t,11,3)-7*pulso(t,20,3);
   for(const s of [-1,1]){
    const a=p[s],defasagem=j(t,6,11+s,14+s,18);
    const chute=j(t,8,11.6+s*.65,12.8+s*.5,16)*A.fase(a.pe.altura,12,75);
    if(chute){
     const {cano}=MovimentosLedgr.estrutura,[x,y]=cano(a.pe,1);
     a.pe.angulo+=(s>0?-21:17)*chute;
     const [rx,ry]=cano(a.pe,1);
     a.pe.x+=x-rx+s*(s>0?39:28)*chute;
     a.pe.altura+=ry-y+(s>0?11:12)*chute;
    }
    balanco(a,6*pre+6*s*topo,10*pre+s*13*defasagem+9*pouso,8*pre+14*s*defasagem+11*pulso(t,19.3,2.8));
   }
  }else if(tipo==='acenar'||tipo==='joinha'||tipo==='apresentar'){
   const c=tipo==='acenar'?Math.sin((t-8)*Math.PI/6):1;
   const levantar=j(t,3,10,n-11,n-2),contra=pulso(t,4,4);
   inclinar(-8*c*levantar,4*contra-3.8*c*levantar,8*contra,-.06*contra+.022*levantar);
   fx.sorriso=levantar;fx.vento=pulso(t,9,4);
   p.folhas+=3.5*levantar*c;
  }else if(tipo==='cruzar'||tipo==='cocar'){
   const k=j(t,4,14,n-14,n-3);
   if(tipo==='cruzar'){balanco(e,-6*k,-17*k,-17*k);balanco(d,-6*k,-21*k,-21*k)}
   else balanco(d,4*k,20*k,30*k);
  }else if(tipo==='andar'){
   e.costas=d.costas=1;
   const ar=Math.min(1,Math.max(p[-1].pe.altura,p[1].pe.altura)/50);
   p.sy+=f*(.036*ar-.017);p.folhas+=3*f*ar;
   fx.sorriso=.14*f;
  }else if(tipo==='objeto'){
   const peso=LedgrObjetos.catalogo[p.peca.id].peso;
   const erguer=pulso(t,15,4),carga=pulso(t,46,5);
   inclinar(-6*peso*erguer,-3*peso*erguer,7*peso*(erguer+carga),-.05*peso*(erguer+carga));
   fx.aperto=peso*erguer;fx.olhar=p.peca.carga;
  }
  p.olhar=limitar((p.olhar??0)+.26*fx.olhar,-1,1);
  const vertical=Math.atan(.139/Math.pow(p.sy,1.5))*180/Math.PI;
  const impulso=p.r-7.6;
  p.r=vertical+1.45+1.18*Math.tanh(impulso/3.6)+3*Math.tanh(Math.max(0,impulso)/6);
  if(tipo==='andar'){
   const iniciaNoAr=acao==='entrar'||!acao;
   const terminaNoAr=acao==='sair';
   p.x+=6*(1-j(t,iniciaNoAr?-7:0,iniciaNoAr?0:7,terminaNoAr?n:n-9,terminaNoAr?n+9:n));
   for(const a of [e,d])a.pe.altura*=.93;
  }else p.x+=6;
  if(!voz){
   p.riso=Math.min(.13,(p.riso||0)*.13);
   p.sorriso=(p.sorriso||0)+fx.sorriso*.1;
   if(tipo==='descobrir'){
    const u=j(t,1,5,14,22);
    p.fechar=Math.max(p.fechar||0,u);p.labio=[16,0,28,0];
    p.abertura=m(p.abertura,1.1,fx.susto);
    p.foco+=3*fx.susto;
   }
  }
  if(p.vivo)LedgrLuvas.aplicar(p,tipo);
  if(p.vivo&&!['andar','comemorar','objeto'].includes(tipo))LedgrDesenho.pes(p,p.cara);
  if(!MovimentosLedgr.estrutura.assentar(p))throw Error('Alcance em '+tipo+' '+t);
  if(tipo==='descobrir'&&p.peca?.segurando){
   const [x,y]=LedgrObjetos.pega(p),a=Math.atan2(159-y,1095-x)-Math.atan2(-191,141);
   p.peca.angulo=m(p.peca.angulo,limitar(a*180/Math.PI,-14,14),j(t,0,5,15,21));
  }
  return p;
 }
 function preparar(base,modo,vivo=false){
  if(base.ponte){
   if(base.ponte.pronta?.vivo===vivo)return base.ponte.pronta;
   const {motor,origem,q,destino}=base.ponte;
   const ponte=motor.trocar(preparar(origem,modo,vivo),q,preparar(destino,modo,vivo),base.juncao?.d,volta=>preparar(volta,modo,vivo));
   base.ponte.pronta=Object.assign(ponte,{acao:base.acao,juncao:base.juncao,vivo});
   return base.ponte.pronta;
  }
  const ids=['andar','duvidar','preocupar','pegar','descobrir','alivio','explicar','comemorar'];
  const roteiro=LedgrRosto.roteirizar(base,modo,(b,i)=>modo==='demo'?{id:ids[i],duracao:LedgrCena.roteiro[i].duracao}:b);
  function calcular(n){
   const q=n-1,p=base.calcular(n);
   p.cara=LedgrRosto.rosto(roteiro,q,base.ajustes,p.fala);
   p.vivo=vivo;
   let tipo=base.acao||'livre',t=q,d=base.total;
   if(base.local)return aplicar(p,'espera',base.local(q)[0],48,false,base.local(q)[1]);
   if(['rostos','cenario','fala','novos'].includes(modo))return aplicar(p,'rosto',q,d,false);
   if(modo==='demo'||modo==='atuacao'){
    const i=base.indice(q),b=base.etapas[i];
    tipo=b.id||ids[i];t=(q-b.inicio)/b.duracao;
    d=modo==='demo'?LedgrCena.roteiro[i].duracao:b.duracao;t*=d;
   }else if(modo==='objetos')tipo='objeto';
   else if(base.juncao)tipo='livre';
   else if(['entrar','sair','correr','caminhar'].includes(tipo))tipo='andar';
   else if(modo==='passagem')tipo='acenar';
   return aplicar(p,tipo,t,d,!!base.original,0,base.acao);
  }
  if(!vivo)return Object.assign(A.agir(base,calcular),{acao:base.acao});
  const rel=relogio(base,modo,true),ciclos=Math.max(1,Math.round(rel.fim/24));
  const {curva}=LedgrDesenho,fora=(q,a,b)=>1-curva((q-a+5)/5)*(1-curva((q-b)/6));
  const livre=base.etapas&&modo!=='espera'&&modo!=='curta'&&!['rostos','cenario','fala','novos'].includes(modo)?
   base.etapas.filter((b,i)=>['andar','comemorar'].includes(modo==='demo'?ids[i]:b.id)):[];
  const parado=!['entrar','sair','correr','caminhar','comemorar','tropecar','recuperar'].includes(base.acao);
  const atras=n=>n>=1?Math.round(n*1e6)/1e6:modo==='demo'?1:Math.round((n+base.total)*1e6)/1e6;
  let chave;const cruas=new Map(),prontas=new Map();
  function guardar(mapa,n,fazer){
   if(!mapa.has(n)){if(mapa.size>40)mapa.delete(mapa.keys().next().value);mapa.set(n,fazer(n))}
   const p=mapa.get(n),braco=s=>({...p[s],braco:{...p[s].braco},pe:{...p[s].pe}});
   return {...p,1:braco(1),[-1]:braco(-1),cara:{...p.cara},...(p.peca?{peca:{...p.peca}}:{})};
  }
  const crua=n=>guardar(cruas,n,calcular);
  function viva(n){
   const agora=JSON.stringify(base.ajustes);
   if(agora!==chave){chave=agora;cruas.clear();prontas.clear()}
   return guardar(prontas,n,vivaz);
  }
  function vivaz(n){
   const p=crua(n),q=n-1;
   const passos=a=>({entrar:[q+25,curva((q-40)/8)],sair:[q+7,1-curva(q/5)],caminhar:[q+7,1-curva(q/5)*(1-curva((q-base.total+6)/5))],
    correr:[q*44/38+7,1-curva(q/5)*(1-curva((q-base.total+7)/6))]}[a]);
   const marcha=modo==='demo'?(q<50?[q+25,curva((q-40)/8)]:null):passos(base.acao);
   if(marcha&&marcha[1]<.999){
    LedgrDesenho.marchar(p,marcha[0],1-marcha[1],base.acao==='correr'?1:0);
    if(!MovimentosLedgr.estrutura.assentar(p))throw Error('Alcance na passada '+q);
   }
   if(!parado)return p;
   const passo=livre.reduce((v,b)=>v*fora(q,b.inicio,b.inicio+b.duracao),1);
   if(passo>.999)LedgrDesenho.arrastar(p,d=>crua(atras(n-d)));
   const f=Math.round(rel.tempo(q)/rel.fim*ciclos%1*1e6)/1e6%1;
   const solto=Math.min(1,Math.max(0,1-p.cara.calma-p.cara.pulo/40));
   LedgrDesenho.ondular(p,f,passo*solto*(p.peca?.segurando?.4:1));
   if(!MovimentosLedgr.estrutura.assentar(p))throw Error('Alcance na onda '+q);
   if(modo==='cenario'||modo==='fala'||base.encenar){
    for(const k of [1,.8,.6,.4,.2,0]){
     const braco=s=>({...p[s],braco:{...p[s].braco},pe:{...p[s].pe}}),tenta={...p,1:braco(1),[-1]:braco(-1),cara:{...p.cara}};
     LedgrGiro.pousar(base.encenar?base.encenar(tenta,q,k):modo==='fala'?LedgrFala.atuar(tenta,q,k,base.total):LedgrCenarioVivo.atuar(tenta,q,k));
     if(MovimentosLedgr.estrutura.assentar(tenta))return tenta;
    }
    throw Error('Alcance no cenário '+q);
   }
   return p;
  }
  return Object.assign(A.agir(base,viva),{acao:base.acao,trilha:roteiro.trilha});
 }
 LedgrCartoon={preparar,relogio,aplicar};
})();

(() => {
 const {fase:f,misturar:m,janela:j,agir}=LedgrAtor,M=MovimentosLedgr.estrutura,{sin,cos,PI,max,min,abs,round}=Math,rad=PI/180;
 const limite=(x,a,b)=>max(a,min(b,x));
 function v(t,chaves){
  let i=chaves.findLastIndex(a=>a[0]<=t);
  if(i<0)return chaves[0][1];
  if(i===chaves.length-1)return chaves[i][1];
  const [a,x]=chaves[i],[b,y]=chaves[i+1],u=f(t,a,b);
  return Array.isArray(x)?x.map((n,k)=>m(n,y[k],u)):m(x,y,u);
 }
 const batida=(t,c,w)=>j(t,c-w,c,c,c+w);
 const abalo=(t,c,dura=3)=>t<c?0:Math.exp(-(t-c)/dura)*cos((t-c)*1.5);
 function corpo(p,{x=0,y=0,r=0,sy=0,folhas=0}){p.x+=x;p.y+=y;p.r+=r;p.sy+=sy;p.folhas+=folhas}
 const naCapa=(p,x,y)=>M.torso(null,p)(x,y);
 function levar(p,s,alvo,dir,peso,o={}){
  if(peso<=0)return;
  const a=p[s],L=p.medidas.braco,ombro=naCapa(p,...M.ombros[s<0?'E':'D']),dobra=o.dobra||1;
  const tentar=P=>{
   const dx=alvo[0]-s*92*sin(P*rad)-ombro[0],dy=alvo[1]+92*cos(P*rad)-ombro[1],d=Math.hypot(dx,dy)||1,k=limite(d,14,L-1.5)/d;
   const arco=MecanicaLedgr.arco(ombro,[ombro[0]+dx*k,ombro[1]+dy*k],L,s*dobra);
   let saida=s*(arco.saida+90);saida+=360*round((102-saida)/360);
   const final=saida+s*(arco.tangente-arco.saida),giro=P-final;
   return {P,saida,final,sobra:abs(giro-360*round(giro/360))-25,falta:abs(d*(1-k))};
  };
  const cabe=r=>r.sobra<=0&&r.falta<.01;
  let r=tentar(dir);
  if(!cabe(r)){
   let achou;
   for(let d=4;d<=180&&!achou;d+=4)for(const l of [1,-1]){
    if(!cabe(tentar(dir+l*d)))continue;
    let a=d-4,b=d;for(let i=0;i<12;i++){const c=(a+b)/2;if(cabe(tentar(dir+l*c)))b=c;else a=c}
    achou=tentar(dir+l*b);break;
   }
   r=achou||r;
  }
  const {P,saida,final}=r;
  let desvio=P-final;desvio-=360*round(desvio/360);
  const solto=a.pulso-a.braco.final;
  a.braco.saida=m(a.braco.saida,saida,peso);a.braco.final=m(a.braco.final,final,peso);
  a.pulso=a.braco.guia=a.braco.final+limite(m(solto,desvio,peso),-25,25);
  for(const k of ['dedos','aberta','giro','leque'])if(o[k]!=null)a[k]=m(a[k]||0,o[k],peso);
  if(o.costas!=null)a.costas=m(f(a.pulso,100,118),o.costas,f(peso,.3,.9));
  if(o.sinal){a.sinal=o.sinal;a.extensao=(o.extensao??1)*f(peso,.5,1);a.aberta=(a.aberta||0)*(1-a.extensao)}
  if(LedgrNovos.medir&&peso>.999){const [x,y]=mao(p,s);LedgrNovos.medir(s,Math.hypot(x-alvo[0],y-alvo[1]),dir-a.pulso)}
  if(o.tamborila!=null&&peso>.95)a.tamborila=o.tamborila;
 }
 const esticar=(p,braco,peso)=>{if(peso>0)p.medidas={...p.medidas,braco:m(p.medidas.braco,braco,peso)}};
 const olho=(p,s)=>{const c=p.cara,a=69*s+c.fx;return naCapa(p,573+a+entortar(c,345),371-28*c.fs+c.fy-.139*a)};
 const entortar=(c,y)=>c.curva*Math.pow(max(0,(657-y)/500),1.8);
 const tapar=(p,peso,abre=0)=>{
  for(const s of [-1,1]){
   const [x,y]=olho(p,s),a=s>0?abre:0;
   levar(p,s,[x+s*(4+84*a),y+4-128*a],298+34*a,peso,{dobra:-1,costas:1,dedos:.04,aberta:.25+.3*a,leque:.16*a});
  }
 };
 const espiar=(t,a,b)=>v(t,[[a,0],[a+2.5,.3],[a+6,.3],[a+9.5,1],[b,1],[b+3,0]]);
 const dedos='<g stroke-linecap="round">'+[-31,0,31].map((x,i)=>['#020202" stroke-width="45','#fffdf8" stroke-width="30'].map(c=>'<path d="M'+x+' -12V'+(13+(i===1?7:0))+'" stroke="'+c+'"/>').join('')).join('')+'</g>';
 const acoes={},grupos=[];
 function registrar(grupo,lista){
  grupos.push([grupo,Object.keys(lista)]);
  for(const [id,a] of Object.entries(lista))acoes[id]={aperta:[],pisca:[],pecas:{},...a,id,grupo};
 }
 const tinta='#171917',papel='#fff7dd',verde='#28776c',escuro='#194f47',ouro='#f0b448',coral='#db5841';
 const caminho=(d,fill='none',w='')=>'<path d="'+d+'" fill="'+fill+'"'+(w?' stroke-width="'+w+'"':'')+'/>';
 const caixa=(x,y,w,h,r,fill,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+fill+'" '+extra+'/>';
 const texto=(x,y,tam,t,cor=tinta,extra='')=>'<text x="'+x+'" y="'+y+'" font-size="'+tam+'" font-family="Georgia,serif" font-weight="bold" fill="'+cor+'" stroke="none" '+extra+'>'+t+'</text>';
 const sombra=(rx,y=0)=>'<ellipse cx="0" cy="'+y+'" rx="'+rx+'" ry="12" fill="'+tinta+'" opacity=".85" stroke="none"/>';
 const estrela='M0 -37Q4 -6 24 0Q4 4 0 37Q-4 6 -24 0Q-4 -7 0 -37Z';

 function saiDaCapa(p){
  const b=p[1].braco,L=p.medidas.braco,curva=MecanicaLedgr.braco(naCapa(p,...M.ombros.D),b.saida-90,b.final-90,L);
  const [x1,y1]=naCapa(p,688,166),[x2,y2]=naCapa(p,752,598);
  const fora=([x,y])=>x-(x1+(y-y1)*(x2-x1)/(y2-y1));
  for(let d=24;d<L;d+=2)if(fora(curva.ponto(d/L))>26)return d;
  return fora(curva.fim)>-45?L:62;
 }
 function instalar(svg,folha,ator,id){
  const criar=MovimentosLedgr.criarSVG,acao=acoes[id],pecas=[];
  const depois=document.createComment('');ator.append(depois);
  const antes={sobreD:depois,maoE:ator.querySelector('use[stroke="#020202"][href$="-luvaE"]'),maoD:ator.querySelector('use[stroke="#020202"][href$="-luvaD"]')};
  const fim=[...svg.querySelectorAll('[data-acentos]')][0];
  for(const [nome,{camada,arte}] of Object.entries(acao.pecas)){
   const g=criar(svg,'g',{'data-novo':nome,fill:'none',stroke:tinta,'stroke-width':8.5,'stroke-linejoin':'round','stroke-linecap':'round',display:'none'});
   g.innerHTML=arte;
   if(camada==='tras')folha.before(g);else if(camada==='frente')fim?fim.before(g):svg.append(g);else antes[camada].before(g);
   pecas.push({nome,g,camada,vivo:g.querySelector('[data-vivo]'),se:g.querySelectorAll('[data-se]'),
    mover:g.querySelectorAll('[data-move]'),textos:g.querySelectorAll('[data-texto]'),visivel:false});
  }
  let corte,sombras;
  const antebraco=ator.querySelector('[data-antebraco="D"]');
  return p=>{
   antebraco?.setAttribute('stroke-dashoffset',p.novo?-saiDaCapa(p).toFixed(1):-62);
   for(const peca of pecas){
    const {nome,g,camada}=peca,d=p.novo?.[nome],ve=!!d&&(d.o??1)>.01&&(d.s??1)>.01;
    if(ve!==peca.visivel){g.setAttribute('display',ve?'inline':'none');peca.visivel=ve}
    if(!ve)continue;
    let x=d.x||0,y=d.y||0;
    if(/^mao|^sobre/.test(camada)){const [a,b]=mao(p,camada==='maoE'?-1:1);x+=a;y+=b}
    const s=d.s??1;
    g.setAttribute('transform','translate('+x.toFixed(2)+' '+y.toFixed(2)+') rotate('+(d.r||0).toFixed(2)+') skewX('+(d.k||0).toFixed(2)+') scale('+(s*(d.sx??1)).toFixed(4)+' '+(s*(d.sy??1)).toFixed(4)+')');
    g.setAttribute('opacity',d.o??1);
    if(d.d!=null)peca.vivo.setAttribute('d',d.d);
    if(d.mostra)for(const el of peca.se){const a=d.mostra[el.dataset.se]??1;el.setAttribute('display',a>.01?'inline':'none');el.setAttribute('opacity',a)}
    if(d.move)for(const el of peca.mover)el.setAttribute('transform',d.move[el.dataset.move]||'');
    if(d.texto)for(const el of peca.textos)if(el.textContent!==d.texto[el.dataset.texto])el.textContent=d.texto[el.dataset.texto]??'';
   }
   if(!corte){
    if(!p.escondePes)return;
    sombras=svg.querySelectorAll(':scope > ellipse');
    const defs=svg.querySelector('defs'),chave=defs.querySelector('[id$="-livro"]').id+'-corte-'+id;
    corte=criar(criar(defs,'clipPath',{id:chave}),'rect',{x:-3000,y:-3000,width:7000,height:3000});
   }
   const desce=p.desce||0;
   if(p.escondePes){folha.setAttribute('transform','translate(0 '+desce.toFixed(2)+')');corte.setAttribute('height',3000+p.escondePes-desce);folha.setAttribute('clip-path','url(#'+corte.parentNode.id+')')}
   else{folha.removeAttribute('transform');folha.removeAttribute('clip-path')}
   for(const s of sombras)s.setAttribute('visibility',p.escondePes?'hidden':'visible');
  };
 }
 const mao=(p,s)=>{const [x,y]=LedgrDesenho.palma(p,s);return [x-p.deslocamento,y]};

 function encenar(id){
  const a=acoes[id];
  return (p,q,k,o)=>{
   p.novo={};
   a.corpo?.(p,q,k,o);
   if(k<1)for(const s of [-1,1]){
    const pe=p[s].pe;pe.angulo*=k;pe.altura*=k;
    if(!a.passeia)pe.x=(s>0?642.7:500)+M.apoioDoTenis(pe.angulo).dx;
   }
   if(!M.assentar(p))return p;
   a.atuar?.(p,q,p.novo,o);
   return p;
  };
 }
 function montar(motor,ajustes,id){
  const a=acoes[id]||acoes[id=Object.keys(acoes)[0]],pausa=motor.gesto('pausa','auto',ajustes);
  return Object.assign(agir(pausa,n=>pausa.calcular(1+(n-1)/a.total*pausa.total),a.total),
   {centroVertical:a.centro||600,camera:()=>a.camera||0,roteiroDoRosto:{trilha:a.trilha,aperta:a.aperta,pisca:a.pisca},trilhaDoSom:a.trilha,sons:a.sons,encenar:encenar(id),novo:id});
 }
 const onde={fechado:'Senha no login',fresta:'"Mostrar senha" no login',orgulhoso:'Mês fechado',encantado:'Primeira conciliação, divergência resolvida',envergonhado:'Erro nosso, página não encontrada',
  concentrado:'Conferindo, carregando',tonto:'Depois de um tombo, vídeo',triste:'Vídeo da dor, sessão expirada',bocejo:'Espera longa, vídeo do fim do mês',cochicho:'Dica curta'};
 registrar('Rostos',Object.fromEntries(LedgrRosto.novos.map(id=>['rosto-'+id,{nome:LedgrRosto.nomes[id],onde:onde[id],total:48,trilha:[[0,'sereno'],[5,id,3.2],[38,'sereno',3]],pisca:[]}])));
 LedgrNovos={acoes,grupos,registrar,montar,instalar,encenar,f,m,j,v,batida,abalo,corpo,naCapa,saiDaCapa,levar,esticar,mao,limite,olho,entortar,tapar,espiar,dedos,
  arte:{tinta,papel,verde,escuro,ouro,coral,caminho,caixa,texto,sombra,estrela}};
})();

(() => {
 const {registrar,j,v,f,m,batida,abalo,corpo,naCapa,levar,mao,arte:A}=LedgrNovos,{sin,cos,PI,max,min,abs}=Math;
 Object.assign(LedgrNovos.acoes['rosto-fresta'],{total:66,trilha:[[0,'sereno'],[3,'fechado',3],[14,'fresta',3],[48,'fechado',2.4],[56,'sereno',3]],
  atuar(p,t){LedgrNovos.tapar(p,j(t,3,10,53,61),LedgrNovos.espiar(t,13,45))}});
 const po='<path d="M-41 0Q-60 -23 -35 -29C-33 -64 11 -52 12 -32Q36 -37 38 -16Q77 -7 67 1Z" fill="#fff9ed" stroke-width="6"/>';
 const nota=n=>'<g stroke-width="8">'+(n?'<path d="M-16 20V-50L34 -62V8" /><path d="M-16 -50L34 -62" stroke-width="15"/><ellipse cx="-29" cy="22" rx="15" ry="11" fill="'+A.tinta+'"/><ellipse cx="21" cy="10" rx="15" ry="11" fill="'+A.tinta+'"/>':'<path d="M12 20V-54Q18 -32 36 -24"/><ellipse cx="-2" cy="22" rx="15" ry="11" fill="'+A.tinta+'"/>')+'</g>';

 registrar('Trejeitos',{
  ajeitar:{nome:'Ajeitar a capa',onde:'Antes de falar, chegada no login',total:72,
   trilha:[[0,'sereno'],[4,'desconfiado',3],[27,'orgulhoso',3],[59,'sereno',3]],pisca:[],
   sons:[[13,'sopro',.6],[21,'sopro',.6]],
   corpo(p,t){const u=batida(t,14,3)+batida(t,22,3);corpo(p,{y:-5*u,sy:.035*u,folhas:6*u})},
   atuar(p,t){
    const w=j(t,3,10,27,35),u=batida(t,14,3)+batida(t,22,3);
    for(const s of [-1,1]){const [x,y]=naCapa(p,s<0?378:684,s<0?512:486);levar(p,s,[x,y+14-34*u],s<0?250:268,w,{costas:1,dedos:.85,aberta:0})}
   }},
  poeira:{nome:'Tirar a poeira',onde:'Depois de comemorar ou cair',total:72,
   trilha:[[0,'sereno'],[3,'desconfiado',3],[42,'orgulhoso',3],[60,'sereno',3]],
   sons:[[14,'sopro',.7],[22,'sopro',.7],[30,'sopro',.7]],
   pecas:Object.fromEntries([0,1,2].map(i=>['po'+i,{camada:'tras',arte:po}])),
   corpo(p,t){const b=batida(t,14,3)+batida(t,22,3)+batida(t,30,3);corpo(p,{r:1.2*b,x:4*b})},
   atuar(p,t,n){
    const w=j(t,3,10,35,43),vai=v(t,[[10,0],[14.5,1],[18.5,0],[22.5,1],[26.5,0],[30.5,1],[35,.4]]);
    const [x,y]=naCapa(p,392,214);
    levar(p,-1,[x-92*vai,y+26*vai],4+26*vai,w,{dobra:-1,costas:.9,dedos:.05,aberta:.6});
    [14,22,30].forEach((c,i)=>{const u=(t-c)/9;if(u>0&&u<1)n['po'+i]={x:262-150*u,y:258-80*u-i*14,s:.6+.8*u,o:1-u*u*u,r:-30*u}});
   }},
  contar:{nome:'Contar nos dedos',onde:'Os três passos, carrossel',total:90,camera:110,
   trilha:[[0,'sereno'],[4,'alegre',3],[78,'sereno',3]],
   sons:[[11,'toque',1],[30,'toque',1],[49,'toque',1]],
   pecas:Object.fromEntries([1,2,3].map(i=>['n'+i,{camada:'tras',arte:A.texto(0,60,190,i,i===1?A.coral:i===2?A.ouro:A.verde,'text-anchor="middle" style="paint-order:stroke" stroke-width="16"').replace('stroke="none"','stroke="'+A.tinta+'"')}])),
   corpo(p,t){const b=batida(t,10,2.4)+batida(t,29,2.4)+batida(t,48,2.4);corpo(p,{y:8*b,sy:-.04*b})},
   atuar(p,t,n){
    const w=j(t,3,10,74,84),b=batida(t,10,2.4)+batida(t,29,2.4)+batida(t,48,2.4);
    const fases=[['apontar',j(t,9,12,25,27)],['dois',j(t,28,31,44,46)],['tres',j(t,47,50,68,72)]],[sinal,ext]=fases.reduce((a,c)=>c[1]>a[1]?c:a);
    levar(p,1,[842,292+26*b],4,w,{dobra:-1,costas:0,dedos:t>71?.2:1,aberta:0});
    if(ext>.02){p[1].sinal=sinal;p[1].extensao=ext}
    [11,30,49].forEach((c,i)=>{const ate=[27,46,70][i],s=f(t,c,c+2.5)+.35*batida(t,c+2.5,2)-f(t,ate,ate+2.5);if(s>0)n['n'+(i+1)]={x:1010,y:250,s,r:8*abalo(t,c)-4}});
   }},
  espreguicar:{nome:'Espreguiçar',onde:'Volta à aba, vídeo da manhã',total:96,centro:540,
   trilha:[[0,'sereno'],[4,'tedio',4],[15,'bocejo',4],[48,'aliviado',4],[66,'alegre',3],[84,'sereno',3]],
   sons:[[18,'sobe',.5],[46,'desce',.5]],
   corpo(p,t){
    const e=j(t,16,27,42,47),cai=batida(t,48.5,3.5),pre=batida(t,12,4);
    corpo(p,{y:6*pre-12*e+11*cai,sy:-.04*pre+.1*e+.004*e*sin(t*4)-.065*cai,folhas:10*e-8*cai});
   },
   atuar(p,t){
    const w=j(t,12,22,44,56),treme=w*2.5*sin(t*3.6),abre=f(t,42,52);
    levar(p,-1,[268-70*abre,196+treme+170*abre],16+30*abre,w,{dobra:-1,costas:0,dedos:m(1,.02,abre),aberta:abre});
    levar(p,1,[786+80*abre,176-treme+170*abre],16+30*abre,w,{dobra:-1,costas:0,dedos:m(1,.02,abre),aberta:abre});
   }},
  equilibrio:{nome:'Equilibrar num pé só',onde:'Tela vazia',total:108,passeia:true,
   trilha:[[0,'sereno'],[4,'concentrado',3],[48,'susto',2.4],[60,'fechado',3],[72,'alegre',3],[95,'sereno',3]],
   sons:[[48,'sobe',.6],[86,'passo',.9]],
   corpo(p,t,k){
    const e=j(t,6,14,78,86),forca=(1+1.5*j(t,42,50,58,68))*e,s=sin(t*.52);
    p.x+=e*26+6*forca*s;p.r+=4.2*forca*s+2*e;p.y-=14*e;
    const pe=p[-1].pe;if(e>.001){pe.altura=k*e*(60+9*s);pe.x-=k*e*(50+8*s);pe.angulo=k*e*(24+7*s)}
   },
   atuar(p,t){
    const w=j(t,5,13,80,90),forca=1+1.1*j(t,42,50,58,68),s=sin(t*.52-.7)*forca;
    levar(p,-1,naCapa(p,152,404+46*s),86,w,{dobra:-1,dedos:.02,aberta:1,costas:0});
    levar(p,1,naCapa(p,896,372-46*s),86,w,{dobra:-1,dedos:.02,aberta:1,costas:0});
   }},
  cochichar:{nome:'Cochichar',onde:'Dica curta',total:72,
   trilha:[[0,'sereno'],[3,'disfarce',3],[16,'cochicho',3.4],[60,'sereno',3]],
   sons:[[20,'sopro',.4],[30,'sopro',.4],[40,'sopro',.4]],
   pecas:{psiu:{camada:'tras',arte:'<path d="M0 -44q18 44 0 88M30 -62q28 62 0 124M62 -80q36 80 0 160" stroke-width="7"/>'}},
   corpo(p,t){const e=j(t,15,22,56,64);corpo(p,{x:10*e,r:2.4*e})},
   atuar(p,t,n){
    const e=j(t,18,24,52,58);
    if(e>0)n.psiu={x:904+10*sin(t*1.25),y:392,s:(.8+.12*sin(t*1.25))*e,o:e};
   }},
  espirrar:{nome:'Espirrar e soltar uma folha',onde:'Surpresa rara, vídeo',total:108,camera:120,
   trilha:[[0,'sereno'],[4,'fechado',3],[15,'bocejo',4],[31,'fechado',1.6],[40,'espanto',3],[58,'envergonhado',3.4],[95,'sereno',3]],
   sons:[[16,'sobe',.5],[31.5,'baque',.7],[32,'sopro',1]],
   pecas:{folha:{camada:'tras',arte:A.caixa(-62,-82,124,164,6,A.papel)+'<path d="M-38 -46h76M-38 -16h76M-38 14h50M-38 44h66" stroke-width="5" opacity=".7"/>'},
    jato:{camada:'frente',arte:'<path d="M0 -14l70 -26M8 0h92M0 14l72 30" stroke-width="7"/>'}},
   corpo(p,t){
    const puxa=j(t,15,29,30,32),bum=j(t,30,32,34,41);
    corpo(p,{y:-8*puxa+16*bum,sy:.06*puxa-.1*bum+.02*abalo(t,41),r:10*bum-1*puxa,x:20*bum-5*puxa,folhas:22*bum});
   },
   atuar(p,t,n){
    if(t>31&&t<37){const u=(t-31)/6;n.jato={x:730+70*u,y:470+6*u,s:.7+.6*u,o:1-u*u}}
    if(t>31){
     const u=(t-31)/7,d=(t-38)/34,cai=min(1,max(0,d)),sai=f(t,97,106);
     n.folha=t<38?{x:600+170*u,y:250-340*(1-(1-u)**2),r:40*u,s:.9}:{x:770+cai*210+70*sin(cai*9)*(1-cai),y:-90+985*Math.pow(cai,1.15),r:m(40+34*sin(cai*9+1),0,f(cai,.72,1)),k:-34*f(cai,.85,1),sy:m(1,.34,f(cai,.85,1)),s:.9};
     if(sai){n.folha.x+=560*sai*sai;n.folha.o=1-f(sai,.6,1)}
    }
   }},
  escorregar:{nome:'Escorregar, ver estrelas e disfarçar',onde:'Erro leve, Reels',total:120,passeia:true,
   trilha:[[0,'sereno'],[7,'alegre',3],[13,'susto',2],[29,'tonto',3],[70,'fechado',2.6],[77,'disfarce',3],[106,'sereno',3]],
   sons:[[13,'sobe',.7],[24,'baque',.8],[72,'mola',.5]],
   pecas:Object.fromEntries([0,1,2,3].flatMap(i=>[['a'+i,{camada:'tras',arte:A.caminho(A.estrela,i%2?A.papel:A.ouro,6)}],['b'+i,{camada:'frente',arte:A.caminho(A.estrela,i%2?A.papel:A.ouro,6)}]])),
   corpo(p,t,k){
    const vai=j(t,11,16,21,29),volta=batida(t,27,4),sacode=j(t,68,70,74,77);
    corpo(p,{x:30*vai-8*volta+9*sacode*sin(t*3.2),r:15*vai-2*volta,y:-6*vai+13*volta,sy:-.06*volta,folhas:10*vai});
    const e=p[-1].pe;if(vai>.001){e.altura=k*60*vai;e.x-=k*52*vai;e.angulo=k*22*vai}
   },
   atuar(p,t,n){
    const w=j(t,10,15,21,29),g=sin(t*1.7);
    levar(p,-1,naCapa(p,162,360+60*g),60,w,{dobra:-1,dedos:0,aberta:1,costas:0});levar(p,1,naCapa(p,874,322-60*g),50,w,{dobra:-1,dedos:0,aberta:1,costas:0});
    const o=j(t,28,32,66,71);
    if(o>0)for(let i=0;i<4;i++){
     const a=t*.34+i*PI/2,[x,y]=naCapa(p,520,168),frente=sin(a)>0;
     n[(frente?'b':'a')+i]={x:x+232*cos(a),y:y+44*sin(a),s:o*(.72+.2*sin(a)),r:t*9};
    }
   }},
  danca:{nome:'Dançar',onde:'Comemoração, Reels',total:96,passeia:true,
   trilha:[[0,'sereno'],[2,'alegre',3],[50,'malandro',3],[66,'alegre',3],[88,'sereno',2.6]],
   sons:[0,8,16,24,32,40,48,56,64,72,80].flatMap(t=>[[t+4,t%16?'toque':'passo',.8]]),
   pecas:{n0:{camada:'tras',arte:nota(0)},n1:{camada:'tras',arte:nota(1)},n2:{camada:'tras',arte:nota(0)}},
   corpo(p,t,k){
    const e=j(t,0,6,84,94),s=sin(t*PI/8),b=abs(sin(t*PI/8));
    p.vira=2*j(t,47,52,60,65);
    corpo(p,{x:24*e*s,r:e*(3+3.6*sin((t-1.4)*PI/8)),y:e*(8-11*b),sy:e*(.035*b-.02),folhas:5*e*b});
    p.cara.curva+=15*e*sin((t-2)*PI/8);p.cara.fx+=5*e*s;
    const alto=p[s>0?-1:1].pe;alto.altura=k*e*46*Math.pow(b,1.4);alto.angulo=k*e*(s>0?16:-12)*b;
   },
   atuar(p,t,n){
    const e=j(t,1,8,82,92),s=.5+.5*sin((t-.9)*PI/8);
    levar(p,-1,naCapa(p,m(190,262,s),m(505,236,s)),m(110,12,s),e,{dobra:-1,dedos:m(.9,.05,s),aberta:s,costas:0});
    levar(p,1,naCapa(p,m(786,856,s),m(206,486,s)),m(12,112,s),e,{dobra:-1,dedos:m(.05,.9,s),aberta:1-s,costas:0});
    [[70,-1],[26,1],[48,1]].forEach(([c,l],i)=>{const u=((t+c)%32)/32,o=e*sin(PI*u);n['n'+i]={x:520+l*(390+40*sin(u*9)),y:330-250*u,s:.95,o,r:12*sin(u*9+i)}});
   }}
 });
})();

(() => {
 const {registrar,j,v,f,m,batida,abalo,corpo,naCapa,levar,esticar,mao,arte:A}=LedgrNovos,{sin,cos,PI,max,min}=Math;
 const {tinta,papel,verde,escuro,ouro,coral,caminho,caixa,texto,sombra,estrela}=A;
 const surge=(t,a,b)=>max(0,f(t,a,a+3)+.18*batida(t,a+3.4,2)-f(t,b,b+3));
 const certo=(tam=1,cor=verde)=>'<g transform="scale('+tam+')"><circle r="62" fill="'+cor+'"/><path d="M-28 2l20 21 38 -46" stroke="'+papel+'" stroke-width="15"/></g>';
 const pautas=(x,y,w,n,passo)=>Array.from({length:n},(_,i)=>'M'+x+' '+(y+i*passo)+'h'+(w*[1,.82,.94,.7][i%4]).toFixed(0)).join('');
 const brilhos=n=>Object.fromEntries(Array.from({length:n},(_,i)=>['luz'+i,{camada:'frente',arte:caminho(estrela,i%2?papel:ouro,6)}]));
 function faiscar(n,t,c,x,y,quantas,raio=150,passo=.75){
  for(let i=0;i<quantas;i++){const u=(t-c-i*.4)/11,a=-PI/2+(i-(quantas-1)/2)*passo;if(u>0&&u<1)n['luz'+i]={x:x+raio*cos(a)*(1-(1-u)**2),y:y+raio*sin(a)*(1-(1-u)**2)+30*u*u,s:1.1*sin(PI*Math.pow(u,.6)),r:60*u}}
 }
 Object.assign(LedgrNovos,{surge,certo,pautas,brilhos,faiscar});

 const folhaDe=(nome,cor)=>caixa(-98,-118,196,236,10,cor)+texto(-76,-72,30,nome)+'<path d="M-76 -52H76M-76 -8h70M18 -8h58M-76 34h84M34 34h42M-76 76h62M18 76h58" stroke-width="6" opacity=".7"/>';
 registrar('Comemorar',{
  juntar:{nome:'Juntar as folhas que batem',onde:'Banco × sistema, "Por dentro" na landing',total:96,
   trilha:[[0,'sereno'],[4,'desconfiado',3],[26,'fechado',2.4],[35,'encantado',3],[82,'sereno',3]],
   sons:[[33,'toque',1],[34,'susto',.4]],
   pecas:{banco:{camada:'maoE',arte:folhaDe('Banco',papel)},sistema:{camada:'maoD',arte:folhaDe('Sistema','#dfe9dd')},certo:{camada:'frente',arte:certo(.8)},...brilhos(4)},
   corpo(p,t){const abre=j(t,22,28,29,33);corpo(p,{sy:.03*abre-.045*batida(t,34,2.5),y:-4*abre+8*batida(t,34,2.5),folhas:8*abalo(t,33)})},
   atuar(p,t,n){
    const w=j(t,4,11,74,84),u=v(t,[[10,0],[22,.12],[28,-.1],[33,1]]),k=max(0,u),olha=v(t,[[10,0],[14,-1],[18,1],[22,0]]);
    esticar(p,205,w*k);
    levar(p,-1,[m(128,436,u),m(440,584,u)-10*max(0,-olha)],m(84,276,k),w,{dedos:.75,costas:.9});
    levar(p,1,[m(920,684,u),m(424,576,u)-10*max(0,olha)],m(84,276,k),w,{dedos:.75,costas:.9});
    p.cara.gx=m(p.cara.gx,olha,j(t,10,13,20,24));
    const s=surge(t,5,76);
    if(s){n.banco={s,x:m(-20,66,k),y:m(-60,-14,k),r:m(-7,-8,k)};n.sistema={s,x:m(20,-66,k),y:m(-60,4,k),r:m(7,6,k)}}
    const c=surge(t,36,75);if(c)n.certo={x:560,y:584,s:c,r:10*abalo(t,38)};
    faiscar(n,t,34,560,560,4,390,.95);
   }},

 });
})();

(() => {
 const {registrar,j,v,f,m,batida,abalo,corpo,naCapa,levar,esticar,mao,olho,limite,surge,certo,brilhos,faiscar,arte:A}=LedgrNovos,{sin,cos,PI,max,min,abs}=Math;
 const {tinta,papel,verde,ouro,coral,caixa,texto}=A;
 LedgrNovos.placa={a:'Nada por aqui',b:'volto já'};
 registrar('Esperar e errar',{
  relogio:{nome:'Olhar o relógio',onde:'Link vencido, fim do mês',total:96,
   trilha:[[0,'sereno'],[4,'desconfiado',3],[30,'susto',2.4],[41,'preocupado',3],[82,'sereno',3]],aperta:[29],
   sons:[...[14,18,22,26].map(t=>[t,'toque',.6]),[31,'susto',.6]],
   pecas:{relogio:{camada:'frente',arte:'<rect x="-27" y="-62" width="54" height="124" rx="12" fill="'+coral+'"/><circle r="50" fill="'+ouro+'"/><circle r="37" fill="'+papel+'" stroke-width="6"/><path data-move="minuto" d="M0 0V-28" stroke-width="6"/><path data-move="hora" d="M0 0V-18" stroke-width="8"/>'}},
   corpo(p,t){const b=batida(t,32,3);corpo(p,{y:-14*b,sy:.05*b,r:1.5*j(t,8,14,26,30)})},
   atuar(p,t,n){
    const w=j(t,5,13,74,85),[x,y]=naCapa(p,548,548),olha=j(t,8,12,28,30);
    levar(p,-1,[x,y-10*batida(t,32,4)],276,w,{dedos:.9,costas:1});
    levar(p,1,naCapa(p,690,212),-22,j(t,38,44,72,82),{dobra:-1,dedos:.1,aberta:.8,costas:0});
    p.cara.gx=m(p.cara.gx,-.25,olha);p.cara.gy=m(p.cara.gy,.95,olha);
    const s=surge(t,10,73),a=p[-1].pulso*PI/180,[mx,my]=mao(p,-1);
    const corre=t<30?Math.floor(t/4)*6:42+(t-30)*34;
    if(s)n.relogio={x:mx+sin(a)*118,y:my+cos(a)*118,r:-p[-1].pulso-180,s:s*(1+.14*batida(t,32,4)),move:{minuto:'rotate('+corre.toFixed(0)+')',hora:'rotate('+(300+corre/12).toFixed(0)+')'}};
   }},

 });

 const maco=i=>{const w=150+(i*37)%34,c=i%4===2?'#efe0b4':i%5===3?'#f4d6cb':papel;return caixa(-w,-27,w*2,27,5,c)+'<path d="M'+(-w+14)+' -18H'+(w-10)+'M'+(-w+10)+' -9H'+(w-22)+'" stroke-width="3.5" opacity=".55"/>'+(i%3===1?caixa(-30,-30,60,32,4,[coral,verde,ouro][(i/3|0)%3]):'')};
 registrar('Contar a dor',{
  cafe:{nome:'Tomar café',onde:'Fim do mês, vídeo',total:120,
   trilha:[[0,'sereno'],[4,'tedio',4],[34,'aliviado',3.4],[60,'susto',2.2],[70,'encantado',3],[106,'sereno',3]],aperta:[59],
   sons:[[36,'sopro',.5],[44,'sopro',.5],[61,'mola',.9]],
   pecas:{xicara:{camada:'maoD',arte:'<path d="M-32 -34a38 34 0 1 1 0 62" stroke-width="31"/><path d="M-32 -34a38 34 0 1 1 0 62" stroke="'+papel+'" stroke-width="14"/><path d="M-182 -58H-32L-48 48Q-52 62 -70 62H-144Q-162 62 -166 48Z" fill="'+papel+'"/><ellipse cx="-107" cy="-58" rx="75" ry="17" fill="#5f3a22"/><path d="M-176 -12H-38" stroke="'+coral+'" stroke-width="13"/>'},
    vapor:{camada:'frente',arte:'<path data-vivo="" stroke="#fffefa" stroke-width="15"/>'}},
   corpo(p,t){const gole=j(t,33,39,50,56),acorda=j(t,60,62,92,100);corpo(p,{sy:.03*gole+.03*acorda,r:-1.4*gole,x:-6*gole+acorda*2.4*sin(t*5.2),y:-18*batida(t,62,3)+acorda*1.6*sin(t*6.1),folhas:9*abalo(t,61)})},
   atuar(p,t,n){
    const g=j(t,28,36,50,57),w=j(t,5,13,100,111),peito=naCapa(p,716,556),boca=naCapa(p,712,500);
    esticar(p,190,w);
    levar(p,1,[m(peito[0],boca[0],g),m(peito[1],boca[1]-8*abs(sin(t*.8)),g)],m(276,288,g),w,{dedos:.95,costas:1});
    const s=surge(t,7,101);if(!s)return;
    n.xicara={s,x:m(0,-8,g),y:m(-12,-8,g),r:m(3*sin(t*.3),-24,g)+j(t,62,64,92,100)*4*sin(t*5)};
    const [x,y]=mao(p,1),o=(1-g)*j(t,10,16,56,60)*.8;
    if(o>.02)n.vapor={x:x-107,y:y-100,o,d:[-30,4,36].map((dx,i)=>'M'+Array.from({length:12},(_,k)=>(dx+11*sin(k*.75-t*.5+i*2)).toFixed(1)+' '+(-k*(7+i%2*2)).toFixed(1)).join('L')).join('')};
   }},
  pilha:{nome:'A pilha de papéis',onde:'A dor do processo manual, vídeo',total:156,camera:260,centro:560,
   trilha:[[0,'sereno'],[6,'espanto',3],[26,'preocupado',3],[62,'panico',3],[92,'susto',2.2],[102,'triste',3.4],[143,'sereno',3]],aperta:[91],
   sons:[...Array.from({length:14},(_,i)=>[8+i*3.6,'toque',.5+.03*i]),[62,'mola',.5],[94,'baque',1]],
   pecas:Object.fromEntries(Array.from({length:14},(_,i)=>['maco'+i,{camada:'tras',arte:maco(i)}])),
   corpo(p,t){const segura=j(t,58,64,88,92),recua=j(t,91,94,97,104);corpo(p,{x:18*segura+2*segura*sin(t*4)-14*recua,r:4*segura-1*recua,y:-10*batida(t,94,3)})},
   atuar(p,t,n){
    const base=1120,balanco=j(t,30,62,90,94)*sin(t*.55)*9+j(t,60,66,90,92)*1.6*sin(t*4.4),cai=t-92,olha=j(t,5,9,88,92);
    levar(p,1,[916+balanco*2,470],80,j(t,57,64,87,93),{dobra:-1,dedos:.05,aberta:1,costas:0});
    const topo=limite((t-8)/3.6,0,13);p.cara.gy=m(p.cara.gy,m(.5,-.9,topo/13),olha);p.cara.gx=m(p.cara.gx,1,olha);
    for(let i=0;i<14;i++){
     const chega=8+i*3.6,u=(t-chega+6)/6;if(u<=0)continue;
     const h=i*31,alto=926-h;
     let x=base+((i*53)%26)-13+sin(balanco*PI/180)*h*(.6+h/700),y=u<1?alto-900*(1-u*u):alto+5*abalo(t,chega,1.5),r=balanco*.5*h/430+((i*17)%5)-2;
     if(cai>0){
      const lado=i%2?1:-1,q=min(1,cai/(5+i*.75)),longe=base+lado*(60+((i*71)%330))*(lado<0?.42:1)+30;
      x=m(x,longe,q);y=m(y,930-(i%4)*27,q*q)-h*.35*sin(PI*q);r=m(r,lado*(i%3)*5,q)+lado*130*sin(PI*q)*(i%3?1:-.4);
     }
     const some=f(t,140+i*.4,148+i*.4);
     n['maco'+i]={x:x+some*some*900,y,r,o:1-f(some,.7,1)};
    }
   }},
  linha:{nome:'A linha que foge',onde:'Divergência, Reels',total:132,camera:60,
   trilha:[[0,'sereno'],[5,'desconfiado',3],[16,'susto',2.2],[32,'fechado',3],[68,'alegre',2.6],[82,'orgulhoso',3],[119,'sereno',3]],aperta:[15,65],
   sons:[[12,'toque',.5],[15,'toque',.5],[18,'mola',.8],[36,'toque',1],[44,'desce',.4],[56,'desce',.4],[68,'sopro',1],[79,'baque',.6]],
   pecas:{extrato:{camada:'tras',arte:caixa(-166,-236,352,500,14,'#cdbf98')+caixa(-178,-248,352,500,14,papel)+texto(-148,-190,36,'Extrato')+'<path d="M-148 -168H144" stroke-width="5" opacity=".5"/>'+[['Vendas','340,00',-112],['Tarifa','12,50',-46],['Frete','200,00',120],['Luz','186,30',186]].map(([a,b,y])=>texto(-148,y,30,a)+texto(144,y,30,b,tinta,'text-anchor="end"')).join('')+'<rect x="-160" y="-20" width="318" height="84" rx="10" stroke="'+coral+'" stroke-width="5" stroke-dasharray="13 12"/>'},
    fujona:{camada:'frente',arte:'<rect x="0" y="-38" width="306" height="76" rx="12" fill="#f9d9cd"/>'+texto(18,10,28,'Aluguel')+texto(290,10,28,'1.250,00',tinta,'text-anchor="end"')},
    certo:{camada:'frente',arte:certo(.6)}},
   corpo(p,t){
    const puxa=j(t,33,38,62,66),tranco=batida(t,45,4)+batida(t,57,4),solta=j(t,65,67,69,75);
    corpo(p,{x:16*puxa-26*tranco-18*solta,r:5*puxa-3*tranco,y:5*puxa+6*tranco+8*solta,sy:-.02*puxa-.03*tranco,folhas:7*tranco+8*abalo(t,67)});
   },
   atuar(p,t,n){
    const X=112,w=j(t,24,33,66,72),tranco=batida(t,45,4)+batida(t,57,4),pega=f(t,33,35);
    n.extrato={x:X,y:418,s:surge(t,1,122),r:1.2*abalo(t,79,2)};
    const preso=[904-34*tranco,470];
    levar(p,1,t<66?preso:v(t,[[66,preso],[70,[820,220]]]),t<66?82:m(82,0,f(t,66,70)),w,{dobra:-1,dedos:m(.02,1,pega),aberta:1-pega,costas:0});
    const [hx,hy]=mao(p,1),casa=X-154;let d={x:casa,y:440,r:0,sx:1};
    const treme=j(t,10,12,17,18);
    if(t<18)d={...d,x:casa+5*sin(t*4)*treme,r:3*sin(t*3.1)*treme};
    else if(t<34){const u=(t-18)/16;d={x:m(casa,hx+12,u),y:m(440,hy,u)-560*2.48*u*(1-u),r:26*sin(u*7)*(1-u),sx:1+.18*sin(u*9)*(1-u)}}
    else if(t<67)d={x:hx+12,y:hy,r:(5*sin(t*2.3)-3)*f(t,34,36),sx:1+.22*tranco+.05*sin(t*3.4)*f(t,34,36)};
    else if(t<79){const u=(t-67)/12;d={x:m(hx+12,casa,u),y:m(hy,440,u)-540*2.48*u*(1-u),r:-22*sin(u*7)*(1-u),sx:1-.12*sin(PI*u)}}
    else d.y+=3*abalo(t,79,2);
    const em=t<18||t>79?surge(t,1,122):1;
    n.fujona={...d,s:em,x:X+(d.x-X)*em,y:418+(d.y-418)*em};
    if(t>=18&&t<=79)Object.assign(n.fujona,{x:d.x,y:d.y});
    if(t>15&&t<84){const [cx,cy]=naCapa(p,573,345),q=j(t,15,18,78,84);p.cara.gx=m(p.cara.gx,limite((d.x+140-cx)/320,-1,1),q);p.cara.gy=m(p.cara.gy,limite((d.y-cy)/300,-1,.8),q)}
    const c=surge(t,82,118);if(c)n.certo={x:X-176,y:440,s:c,r:12*abalo(t,84)};
   }}
 });

})();

(() => {
 const {registrar,j,v,f,m,batida,corpo,levar,mao,naCapa,surge,arte:A}=LedgrNovos,{sin,cos,PI,atan2,hypot,min}=Math;
 const {tinta,papel,ouro,coral,verde}=A,OMBRO=MovimentosLedgr.estrutura.ombros.D;
 const PASSO=30,COMECO=9,TOQUE=8;
 const BATE=[40,48,56];
 const exemplo=[[1180,520],[1180,330],[1180,170]];
 const vareta=(cor,w)=>'<path data-vivo="" d="" stroke="'+cor+'" stroke-width="'+w+'"/>';
 const remoto='<rect x="-58" y="-70" width="196" height="46" rx="15" fill="#383634"/><path d="M58 -47h.1M84 -47h.1M110 -47h.1" stroke="'+papel+'" stroke-width="10"/><g data-move="botao"><path d="M8 -72v-9q0 -6 6 -6h26q6 0 6 6v9Z" fill="'+coral+'" stroke-width="7"/></g><g data-move="polegar"><path d="M-46 -12Q-38 -84 22 -104" stroke="#020202" stroke-width="50"/><path d="M-46 -12Q-38 -84 22 -104" stroke="#fffdf8" stroke-width="34.5"/></g>';
 registrar('Landing',{
  controle:{nome:'Dar play com o controle remoto',onde:'Vídeo do produto na landing',total:66,espelha:true,toque:24,camera:80,
   trilha:[[0,'sereno'],[4,'malandro',3],[30,'alegre',3],[56,'sereno',3]],aperta:[24],
   sons:[[8,'sopro',.5],[24,'toque',1],[26,'sobe',.4]],
   pecas:{controle:{camada:'sobreD',arte:remoto+'<g data-se="onda" stroke="'+ouro+'" stroke-width="11"><path d="M164 -77Q188 -47 164 -17M192 -99Q234 -47 192 5M220 -121Q280 -47 220 27"/></g>'}},
   corpo(p,t){const b=batida(t,24,3),pre=j(t,14,20,21,24);corpo(p,{x:-9*pre+16*b,r:-1*pre+2.5*b,y:5*b,sy:.025*pre-.035*b})},
   atuar(p,t,n){
    const w=j(t,5,13,46,56),b=batida(t,24,2.4);
    levar(p,1,[v(t,[[13,900],[20,884],[24,924],[30,908]]),384+8*b],v(t,[[10,60],[18,62],[24,74]]),w,{dobra:-1,dedos:1,costas:0});
    const s=surge(t,6,48),aperta=j(t,21.5,24,27,30);
    if(s)n.controle={s:s*.92,r:p[1].pulso-90,mostra:{onda:j(t,24,25,30,36)*(.55+.45*sin(t*2.4)**2)},move:{polegar:'rotate('+(-20*(1-aperta)).toFixed(1)+' -46 -12)',botao:'translate(0 '+(9*aperta).toFixed(1)+')'}};
    const olha=j(t,12,16,44,50);p.cara.gx=m(p.cara.gx,.95,olha);p.cara.gy=m(p.cara.gy,-.35,olha);
   }},
  bravo:{nome:'Ficar bravo: apertaram antes',onde:'Vídeo do produto na landing',total:78,espelha:true,camera:80,
   trilha:[[0,'sereno'],[1,'susto',3],[10,'desconfiado',2.6],[19,'irritado',2.6],[70,'sereno',3]],aperta:[1,24],
   sons:[[1,'mola',.6],[25,'sopro',.8],[33,'toque',.7],...BATE.map(t=>[t,'baque',.8])],
   pecas:{controle:{camada:'sobreD',arte:remoto},voa:{camada:'sobreD',arte:'<rect x="-98" y="-23" width="196" height="46" rx="15" fill="#383634"/><path d="M18 0h.1M44 0h.1M70 0h.1" stroke="'+papel+'" stroke-width="10"/>'},
    ...Object.fromEntries([0,1,2,3].map(i=>['fumaca'+i,{camada:'tras',arte:'<path d="M-34 16a22 22 0 0 1 4 -40a28 28 0 0 1 52 -6a24 24 0 0 1 8 46Z" fill="'+papel+'" stroke-width="7"/>'}]))},
   corpo(p,t,k){
    const pulo=batida(t,3,3),joga=batida(t,25,3),bate=BATE.reduce((a,b)=>a+batida(t,b+.6,1.8),0),raiva=j(t,28,33,61,68);
    corpo(p,{y:-20*pulo+9*bate,sy:.05*pulo-.035*bate,r:-2.5*joga+2.4*raiva,x:-10*joga+1.8*raiva*sin(t*5.5),folhas:7*bate});
    const alto=BATE.reduce((a,b)=>a+j(t,b-4,b-1.6,b-1.2,b),0);
    p[1].pe.altura=k*84*alto;p[1].pe.angulo=-10*k*alto;
   },
   atuar(p,t,n){
    const raiva=j(t,30,37,61,68),soco=BATE.reduce((a,b)=>a+batida(t,b,2.6),0);
    levar(p,-1,[196,566+30*soco],158,raiva,{dobra:1,dedos:1,costas:1});
    if(t<31)levar(p,1,v(t,[[10,[884,384]],[18,[884,384]],[22,[908,420]],[26,[846,266]]]),v(t,[[10,52],[18,48],[22,76],[26,4]]),j(t,3,10,27,31),{dobra:-1,dedos:1,costas:0});
    else levar(p,1,[862,588+30*soco],158,raiva,{dobra:1,dedos:1,costas:1});
    if(t<25){const s=surge(t,4,40);if(s)n.controle={s:s*.92,r:p[1].pulso-90,move:{polegar:'rotate(-20 -46 -12)'}}}
    else if(t<37){const u=(t-25)/12,[a,b]=mao(p,1);n.voa={x:880-980*u-a,y:250-900*u+1150*u*u-b,r:-40-620*u,s:.92,o:1-f(u,.8,1)}}
    for(let i=0;i<4;i++){const u=(t-32-i*4)/13,c=u>0?u%1:0,s=i%2?1:-1;if(u>0&&t<67)n['fumaca'+i]={x:540+s*(130+130*c),y:176-150*c,s:.6+.95*c,r:s*18*c,o:min(1,5*c)*(1-c*c)*(1-f(t,60,67))}}
    const olha=j(t,9,11,17,20);p.cara.gx=m(p.cara.gx,.95,olha);p.cara.gy=m(p.cara.gy,-.1,olha);
   }},
  vareta:{nome:'Apontar com a vareta',onde:'Linhas que divergem, na landing',espelha:true,camera:260,total:COMECO+PASSO*3+14,
   duracao:o=>COMECO+PASSO*(o?.pontos||exemplo).length+14,toques:o=>(o?.pontos||exemplo).map((_,i)=>COMECO+i*PASSO+TOQUE),
   trilha:[[0,'sereno'],[4,'concentrado',3],[COMECO+TOQUE+2,'alegre',3],[COMECO+PASSO*3+4,'sereno',3]],
   sons:[0,1,2].map(i=>[COMECO+i*PASSO+TOQUE,'toque',.9]),
   pecas:{vara:{camada:'maoD',arte:vareta(tinta,19)},miolo:{camada:'maoD',arte:vareta(ouro,8)},bola:{camada:'maoD',arte:'<circle r="15" fill="'+coral+'" stroke-width="7"/>'}},
   corpo(p,t,k,o){const b=(o?.pontos||exemplo).reduce((a,_,i)=>a+batida(t,COMECO+i*PASSO+TOQUE,2.6),0);corpo(p,{x:9*b,r:1.6*b,y:3*b})},
   atuar(p,t,n,o){
    const pontos=o?.pontos||exemplo,fim=COMECO+pontos.length*PASSO,[ox,oy]=naCapa(p,...OMBRO),guarda=[ox+250,oy-40];
    const acima=pontos.every(([,y])=>y<OMBRO[1]);
    const ponta=v(t,[[4,guarda],[COMECO,guarda],...pontos.flatMap(([x,y],i)=>{const a=COMECO+i*PASSO;return [[a+TOQUE-2.4,[x-22,y-34]],[a+TOQUE,[x,y]],[a+PASSO-3,[x,y]]]}),[fim+6,guarda]]);
    const w=j(t,3,9,fim+4,fim+12),dx=ponta[0]-ox,dy=ponta[1]-oy,d=hypot(dx,dy)||1,alcance=min(182,d*.6);
    levar(p,1,[ox+dx/d*alcance,oy+dy/d*alcance],90+atan2(dy,dx)*180/PI,w,{dobra:acima?-1:1,dedos:1,costas:0});
    const s=j(t,5,9,fim+2,fim+7),[mx,my]=mao(p,1),px=(ponta[0]-mx)*s,py=(ponta[1]-my)*s;
    if(s>.02){const risco='M'+(-px/d*34).toFixed(1)+' '+(-py/d*34).toFixed(1)+'L'+px.toFixed(1)+' '+py.toFixed(1);n.vara={d:risco};n.miolo={d:risco};n.bola={x:px,y:py,s:1+.35*pontos.reduce((a,_,i)=>a+batida(t,COMECO+i*PASSO+TOQUE,2),0)}}
    const u=(t-COMECO)%PASSO,olha=j(t,5,8,fim,fim+4)*(1-j(u,TOQUE+5,TOQUE+8,PASSO-6,PASSO-3));
    p.cara.gx=m(p.cara.gx,.95,olha);p.cara.gy=m(p.cara.gy,Math.max(-.9,min(.9,dy/300)),olha);
   }}
 });
})();

(() => {
 const A=LedgrAtor,{fase,misturar:m}=A,{min,max,round}=Math;
 const PASSO=.2,grade=q=>round(max(0,round(q/PASSO)*PASSO)*10)/10;
 const SEM_FIM=1e9,CICLO=48,PARADO=2-LedgrGiro.PARADA,RITMO_DA_ENTRADA=1.25,QUEM_CHEGA=50;
 const {avanco}=MovimentosLedgr.estrutura;
 const reacoes={
  sereno:{rostos:[[0,'sereno',3.4]]},
  banco:{rostos:[[0,'ladoD',3.4]]},
  sistema:{rostos:[[0,'desconfiado',3]]},
  divergencias:{rostos:[[0,'susto',2.6],[7.5,'espanto',4],[25,'alegre',3.4]],aperta:[0]},
  clicar:{rostos:[[0,'mirar',3]],toque:15},
  conferir:{rostos:[[0,'alegre',3.4],[34,'sereno',3.4]]},
  duvida:{rostos:[[0,'pensativo',3.4],[16,'alegre',3],[44,'sereno',3.4]]},
  resposta:{rostos:[[0,'malandro',3.2],[34,'sereno',3.4]]},
  cocegas:{rostos:[[0,'fechado',2],[3,'gargalhada',2.6],[25,'alegre',3],[40,'sereno',3.4]],aperta:[2]},
  acenar:{rostos:[[0,'ola',3],[24,'sereno',3.4]]},
  cutucao:{rostos:[[0,'susto',2.6],[7.5,'espanto',4],[19,'disfarce',3],[37,'malandro',3],[60,'sereno',3.4]],aperta:[0]},
  pensar:{rostos:[[0,'pensativo',3.4],[34,'sereno',3.4]]},
  disfarcar:{rostos:[[0,'disfarce',3.4],[30,'sereno',3.4]]},
  cansar:{rostos:[[0,'tedio',5],[34,'sereno',3.4]]},
  apoiar:{rostos:[[0,'sereno',3.4]],maos:[[0,'borda',5]]},
  tapar:{rostos:[[0,'fechado',2.8]],maos:[[0,'tapa',7]]},
  espiar:{rostos:[[2,'fresta',3]],maos:[[0,'espia',7]]},
  esperar:{rostos:[[0,'sereno',3]],maos:[[0,'borda',5]]},
  consolar:{rostos:[[0,'preocupado',3],[26,'sereno',3.4]],maos:[[0,'aflito',6],[24,'borda',6]]},
  entrou:{rostos:[[0,'alegre',2.4],[6,'malandro',3]],maos:[[0,'joinha',5]]}
 };
 const GESTO=['e1','e2','e3','ea','d1','d2','d3','da','wE','wD','cx','cr','cy','csy','pe1','pe2','h1','h2','quadril',...['E','D'].flatMap(l=>[1,2,3].map(i=>'l'+l+i))];
 const CAIXA=[171,110,800,850];
 const PASSATEMPOS=['pensar','disfarcar','cansar'];
 const FOLGA=5,CORTE=5,ASSENTO=549,SOLTA=17,SENTA=23,volta=a=>a-360*round(a/360);
 const DURA=38,TOPO=506,{v,batida,naCapa,levar,tapar,espiar,dedos}=LedgrNovos,BORDA_X=s=>571+s*232;
 const apoiar=(p,s,u)=>levar(p,s,[BORDA_X(s),570],s<0?200:170,u,{dedos:.9,costas:1});
 const posturas={
  solto(){},
  borda(p,u){for(const s of [-1,1])apoiar(p,s,u)},
  aceno(p,u,desde,livre){
   apoiar(p,-1,u);
   const a=p[1],b=livre[1];
   for(const k of ['saida','final','guia'])a.braco[k]=m(a.braco[k],b.braco[k],u);
   for(const k of ['pulso','dedos','aberta','giro','leque','costas'])a[k]=m(a[k]||0,b[k]||0,u);
  },
  tapa(p,u){tapar(p,u)},
  espia(p,u,desde){tapar(p,u,espiar(desde,0,1e9))},
  aflito(p,u){levar(p,-1,naCapa(p,440,452),304,u,{costas:1,dedos:.3});levar(p,1,naCapa(p,668,448),290,u,{costas:1,dedos:.3})},
  joinha(p,u,desde){apoiar(p,-1,u);levar(p,1,[922,366],82,u,{dobra:-1,dedos:1,costas:0,sinal:'polegar',extensao:fase(desde,4,7)})}
 };
 const APOIA={borda:[1,1],aceno:[1,0],joinha:[1,0]};
 function montar(host,pronto){
  const daEsquerda=pronto?.lado==='esquerda',sentado=!!pronto?.sentado,borda=pronto?.borda,DE=daEsquerda?0:2,FICA=daEsquerda?LedgrGiro.PARADA:PARADO,vem=daEsquerda||borda?1:-1,maosEm=[[-99,'solto',1]];
  const parada=LedgrMovimento.gesto('pausa','auto',{}),passos=LedgrMovimento.gesto('entrar','auto',{}),partida=LedgrMovimento.gesto('sair','auto',{});
  const atos=[],pecas={},sozinho=pronto?.passatempos||PASSATEMPOS,trilha=pronto?.trilha||[[0,'sereno']],aperta=pronto?.aperta||[],pisca=pronto?.pisca||[],roteiro={fim:SEM_FIM,trilha,aperta,pisca};
  const olho={x:0,y:0,f:0,ax:0,ay:0,af:0};
  let ultima,falhas=0,t=0,entrouEm=null,comeco=0,saiuEm=null,caiuEm=null,aponta=null,toques=[],chegouEm=null,ultimaAcao=0,passatempo=0,proximaPiscada=20,relogio=0;
  const cruas=new Map(),prontas=new Map();

  function lembrar(mapa,q,fazer){
   if(!mapa.has(q)){if(mapa.size>40)mapa.delete(mapa.keys().next().value);mapa.set(q,fazer(q))}
   return mapa.get(q);
  }
  const crua=q=>lembrar(cruas,q,q=>{
   const p=parada.calcular(1+q%CICLO);
   p.cara=LedgrRosto.rosto(roteiro,q);p.vivo=true;
   const parou=entrouEm==null?1:fase(comeco+(q-entrouEm)*RITMO_DA_ENTRADA,QUEM_CHEGA,QUEM_CHEGA+14);
   if(parou<1)for(const k of GESTO)p.cara[k]*=parou;
   LedgrCartoon.aplicar(p,'rosto',q,SEM_FIM,false,0);
   return p;
  });
  const calcular=q=>lembrar(prontas,q,montarPose);
  const copiar=p=>{const b=s=>({...p[s],braco:{...p[s].braco},pe:{...p[s].pe}});return {...p,1:b(1),[-1]:b(-1),cara:{...p.cara}}};
  function montarPose(q){
   if(sentado)return sentar(q);
   if(borda)return espreitar(q);
   if(saiuEm!=null&&q>=saiuEm)return partir((q-saiuEm)*RITMO_DA_ENTRADA,q);
   const andou=entrouEm==null?SEM_FIM:comeco+(q-entrouEm)*RITMO_DA_ENTRADA;
   if(andou<QUEM_CHEGA)return chegar(andou,q);
   const desde=andou-QUEM_CHEGA,p=copiar(crua(q));
   LedgrDesenho.arrastar(p,d=>crua(grade(q-d)));
   LedgrDesenho.ondular(p,q/24%1,fase(desde,0,10)*min(1,max(0,1-p.cara.calma-p.cara.pulo/40)));
   p.vira=m(DE,FICA,fase(desde,0,7));p.deslocamento=0;
   const caiu=caiuEm==null?0:q-caiuEm-6;
   if(caiu>0){const bate=Math.exp(-caiu/2)*Math.cos(caiu*1.4);p.sy-=.1*bate;p.y+=16*bate;p.folhas-=8*bate}
   const ato=atos.findLast(a=>q>=a.t0&&q<min(a.t0+a.total+2*FOLGA,(a.corte??SEM_FIM)+CORTE));
   olharPara(p.cara,ato?.5:1);
   const feito=ato&&encenar(p,q,ato);
   if(feito)return feito;
   LedgrGiro.pousar(p);
   for(const k of [1,.7,.4,.15,0]){
    if(k<1)for(const s of [-1,1]){
     const pe=p[s].pe;pe.angulo*=k;pe.altura*=k;pe.x=(s>0?642.7:500)+MovimentosLedgr.estrutura.apoioDoTenis(pe.angulo).dx;
    }
    if(MovimentosLedgr.estrutura.assentar(p))return p;
   }
   falhas++;
   return copiar(ultima);
  }
  function encenar(p,q,a){
   const {acao}=a,t=min(a.total,max(0,q-a.t0-FOLGA)),sai=a.corte==null?1:1-fase(q,a.corte,a.corte+CORTE);
   const w=fase(q,a.t0,a.t0+FOLGA)*(1-fase(q,a.t0+FOLGA+a.total,a.t0+2*FOLGA+a.total))*sai,vira=m(p.vira,acao.espelha&&FICA>1?2:0,w);
   for(const k of [1,.75,.5,.25,0]){
    const c=copiar(p);c.vira=0;
    a.encenar(c,t,k,a.opcoes);
    c.idAcao=a.id;
    if(k<1)for(const x of ['x','y','r','sy'])c[x]=m(p[x],c[x],k);
    c.vira=c.vira?m(vira,c.vira,w):vira;
    if(sai<1){
     for(const x of ['x','y','r','sy','folhas'])c[x]=m(p[x],c[x],sai);
     for(const s of [-1,1]){
      for(const x of ['saida','final','guia'])c[s].braco[x]=p[s].braco[x]+volta(c[s].braco[x]-p[s].braco[x])*sai;
      c[s].pulso=c[s].braco.guia=p[s].pulso+volta(c[s].pulso-p[s].pulso)*sai;
      for(const x of ['dedos','aberta','giro','leque','costas'])c[s][x]=m(p[s][x]||0,c[s][x]||0,sai);
      for(const x of ['x','angulo','altura'])c[s].pe[x]=m(p[s].pe[x],c[s].pe[x],sai);
     }
     for(const d of Object.values(c.novo))d.o=(d.o??1)*sai;
    }
    LedgrGiro.pousar(c);
    if(MovimentosLedgr.estrutura.assentar(c))return c;
   }
   falhas++;return null;
  }
  function chegar(andou,q){
   const voltas=andou<6?Math.ceil((6-andou)/12):0,u=andou+12*voltas,p=passos.calcular(1+u);
   p.cara=LedgrRosto.rosto(roteiro,q);p.vivo=true;
   LedgrCartoon.aplicar(p,'andar',u,QUEM_CHEGA,false,0,'entrar');
   const freada=LedgrDesenho.curva((u-40)/8);
   LedgrDesenho.marchar(p,u+25,1-freada);
   MovimentosLedgr.estrutura.assentar(p);
   p.deslocamento=vem*(p.deslocamento-12*avanco*voltas);p.vira=DE;
   olharPara(p.cara);
   return LedgrGiro.pousar(p);
  }
  function partir(andou,q){
   const voltas=andou>42?Math.ceil((andou-42)/12):0,u=andou-12*voltas,p=partida.calcular(1+u);
   p.cara=LedgrRosto.rosto(roteiro,q);p.vivo=true;
   LedgrCartoon.aplicar(p,'andar',u,partida.total,false,0,'sair');
   LedgrDesenho.marchar(p,u+7,LedgrDesenho.curva(u/6));
   MovimentosLedgr.estrutura.assentar(p);
   const inicio=partida.calcular(1).deslocamento;
   p.deslocamento=-vem*(p.deslocamento-inicio+12*avanco*voltas);
   p.vira=m(FICA,2-DE,fase(andou,0,6));
   return LedgrGiro.pousar(p);
  }
  function sentar(q){
   const p=copiar(crua(q)),E=MovimentosLedgr.estrutura;
   LedgrDesenho.arrastar(p,d=>crua(grade(q-d)));
   LedgrDesenho.ondular(p,q/24%1,.5*min(1,max(0,1-p.cara.calma-p.cara.pulo/40)));
   olharPara(p.cara);p.vira=daEsquerda?0:2;p.deslocamento=0;
   const veio=caiuEm==null?99:q-caiuEm,caiu=veio-SENTA;
   p.desce=v(veio,[[0,430],[5,128],[11,140],[SOLTA,-170],[SOLTA+1,-170],[SENTA,0]]);
   const bate=caiu>0?Math.exp(-caiu/2)*Math.cos(caiu*1.4):0;
   p.sy-=.1*bate;p.folhas-=8*bate;
   p.y+=ASSENTO-max(naCapa(p,412,643)[1],naCapa(p,706,596)[1])-46;
   const k=q/5*Math.PI,calma=1-.55*Math.abs(Math.sin(q/37));
   for(const s of [-1,1]){
    const vez=s>0?0:Math.PI,b=calma*Math.sin(k*.5+vez),solta=caiu<0?1:max(0,bate),pe=p[s].pe;
    const x=naCapa(p,s<0?470:606,640)[0],y=ASSENTO-13,jx=x+64,jy=y+2-34*solta;
    const ax=jx+8+20*b+s*20*solta,ay=jy+104-5*Math.abs(b)-30*solta;
    pe.perfil=.12;pe.pressao=0;pe.angulo=-4+14*Math.sin(k*.5-.6+vez)*calma-16*solta;
    const {c,r,dy}=E.apoioDoTenis(pe.angulo);
    pe.x=ax-143*r;pe.altura=930-dy-143*c-ay;
    p[s].perna='M'+[x,y]+'C'+[x+26,y-22,jx+6,jy-26,jx+8,jy+14]+'S'+[ax-2,ay-36,ax,ay];
   }
   LedgrGiro.pousar(p);
   const sobe=A.janela(veio,1,4,13,SOLTA-1),apoio=caiu<0?sobe:fase(caiu,0,5)*(1-min(1,p.cara.wE||0));
   levar(p,-1,[naCapa(p,330,600)[0]-74,ASSENTO-16-p.desce],112,apoio,{dobra:-1,dedos:.12,aberta:.5,costas:1});
   if(caiu<0)levar(p,1,[naCapa(p,730,600)[0]+74,ASSENTO-16-p.desce],112,sobe,{dobra:-1,dedos:.12,aberta:.5,costas:1});
   if(aponta){
    const u=A.janela(q,aponta.t0,aponta.t0+5,aponta.t0+DURA,aponta.t0+DURA+6),[x,y]=naCapa(p,706,404),dx=max(40,aponta.ponto[0]-x),dy=aponta.ponto[1]-y;
    const g=min(146,Math.atan2(dx,-dy)*180/Math.PI),r=g*Math.PI/180,longe=214+12*(batida(q,aponta.t0+12,3)+batida(q,aponta.t0+19,3))-12*u;
    levar(p,1,[x+longe*Math.sin(r),y-longe*Math.cos(r)],g,u,{dobra:-1,dedos:1,costas:0,sinal:'apontar'});
    p.cara.gx=m(p.cara.gx,.95,u);p.cara.gy=m(p.cara.gy,max(-.9,min(.9,dy/300)),u);
   }
   return p;
  }
  function espreitar(q){
   const p=copiar(crua(q));
   LedgrDesenho.arrastar(p,d=>crua(grade(q-d)));
   LedgrDesenho.ondular(p,q/24%1,min(1,max(0,1-p.cara.calma-p.cara.pulo/40)));
   olharPara(p.cara);p.vira=0;p.deslocamento=0;
   p.desce=chegouEm==null?540:v(q-chegouEm,[[0,540],[7,104],[13,112],[18,-22],[22,0]]);
   for(const [t0,nome] of maosEm)if(nome==='tapa'||nome==='aflito'){const b=batida(q,t0+7,3);p.y+=7*b;p.sy-=.04*b}
   for(const s of [-1,1]){const pe=p[s].pe;pe.angulo=pe.altura=0;pe.x=(s>0?642.7:500)+MovimentosLedgr.estrutura.apoioDoTenis(0).dx}
   if(!MovimentosLedgr.estrutura.assentar(p)){falhas++;return copiar(ultima)}
   const livre=copiar(p);p.apoio=[0,0];
   for(const [t0,nome,passo] of maosEm){
    const u=fase(q,t0,t0+passo);
    if(u<=0)continue;
    posturas[nome](p,u,q-t0,livre);
    p.apoio=p.apoio.map((w,i)=>m(w,(APOIA[nome]||[0,0])[i],u));
   }
   return p;
  }
  function olharPara(c,peso=1){
   const f=peso*olho.f*(1-.75*min(1,c.globo+c.calma));
   c.gx=m(c.gx,vem*olho.x,f);c.gy=m(c.gy,olho.y,f);
   c.fx+=6*vem*olho.x*f;c.fy+=4*olho.y*f;c.curva+=5*vem*olho.x*f;
  }
  const modelo=A.agir(parada,n=>pose=ultima=copiar(calcular(grade(n-1))),SEM_FIM);
  let pose;
  const preparar=modelo.preparar;
  modelo.preparar=(el,raiz)=>Object.assign(preparar(el,raiz),{atualizarPaginas(){},expressao(){},
   maos(lado,[x,y],p){const s=lado==='E'?-1:1;el['luva'+lado].setAttribute('transform','translate('+x+' '+y+') rotate('+s*(p.pulso-90)+') scale('+s+' 1)')}});
  const animar=GestosLedgr.montar('caminhando',host,MovimentosLedgr.curva,modelo);
  animar(0);
  const svg=host.querySelector('svg'),ator=svg.querySelector('#personagem');
  svg.removeAttribute('role');svg.removeAttribute('aria-label');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  svg.setAttribute('viewBox',CAIXA.join(' '));svg.removeAttribute('width');svg.removeAttribute('height');
  const sombra=MovimentosLedgr.criarSVG(svg,'ellipse',{cy:933,fill:'#121411',ry:14});ator.before(sombra);
  const tons=[...svg.querySelectorAll('defs [fill="#eaeaea"]')];
  LedgrDesenho.limpar(svg,ator);
  const traco=LedgrTraco.aplicar(svg,'papel',ator,sombra,tons),rosto=LedgrRosto.instalar(svg),maos=LedgrMaos.instalar(svg);
  if(sentado||borda)for(const chao of svg.querySelectorAll(':scope > ellipse'))chao.setAttribute('display','none');
  const folha=LedgrDesenho.instalar(svg,ator),girar=LedgrGiro.instalar(svg,ator),folhaDoPalco=svg.querySelector('[data-folha]');
  const antebraco=ator.querySelector('[data-antebraco="D"]');
  let primeiro=true,naBorda,corte,mostrarAnterior;
  if(sentado){
   const defs=svg.querySelector('defs');
   corte=MovimentosLedgr.criarSVG(MovimentosLedgr.criarSVG(defs,'clipPath',{id:defs.querySelector('[id$="-livro"]').id+'-assento'}),'rect',{x:-3000,y:-3000,width:7000,height:3000});
  }
  if(borda){
   svg.setAttribute('viewBox',[171,TOPO-360,800,360].join(' '));svg.setAttribute('preserveAspectRatio','xMidYMax meet');
   const cima=MovimentosLedgr.criarSVG(borda,'svg',{viewBox:[171,TOPO,800,360].join(' '),preserveAspectRatio:'xMidYMin meet','aria-hidden':'true',focusable:'false'});
   naBorda=[-1,1].map(s=>{const g=MovimentosLedgr.criarSVG(cima,'g',{fill:'none'});g.innerHTML=dedos;return g});
  }
  for(const raiz of [svg,...(naBorda||[])])for(const no of [raiz,...raiz.querySelectorAll('*')]){
   const escrever=no.setAttribute;
   no.setAttribute=(nome,valor)=>{valor=String(valor);if(no.getAttribute(nome)!==valor)escrever.call(no,nome,valor)};
  }
  function pintar(){
   animar(t*2.5);
   const p=pose;
   sombra.setAttribute('cx',p.deslocamento+571);
   traco(p,primeiro);primeiro=false;
   rosto(p.cara,p.folhas);maos(p);
   const mostrar=p.idAcao&&pecas[p.idAcao];
   if(mostrarAnterior&&mostrarAnterior!==mostrar)mostrarAnterior({});
   mostrar?.(p);
   mostrarAnterior=mostrar;
   folha.borrar(p,t>1?calcular(grade(t-1)):null,t>1?calcular(grade(t-.5)):null);
   girar(p);
   if(borda){
    folhaDoPalco.setAttribute('transform','translate(0 '+p.desce.toFixed(2)+')');
    naBorda.forEach((g,i)=>{
     const w=fase(p.apoio[i],.5,1);
     g.setAttribute('display',w>.02?'inline':'none');g.setAttribute('transform','translate('+BORDA_X(i?1:-1)+' '+(TOPO+2)+') scale(1 '+w.toFixed(3)+')');
    });
   }
   if(sentado)antebraco.setAttribute('stroke-dashoffset',-LedgrNovos.saiDaCapa(p).toFixed(1));
   if(sentado&&caiuEm!=null){
    folhaDoPalco.setAttribute('transform','translate(0 '+p.desce.toFixed(1)+')');
    corte.setAttribute('height',3000+ASSENTO-p.desce);
    if(t-caiuEm<SOLTA)folhaDoPalco.setAttribute('clip-path','url(#'+corte.parentNode.id+')');else folhaDoPalco.removeAttribute('clip-path');
   }else if(caiuEm!=null){
    const u=min(1,max(0,(t-caiuEm)/6));
    folhaDoPalco.setAttribute('transform','translate(0 '+(-620*(1-u*u)).toFixed(1)+')');
   }
  }
  function reagir(nome,deQuem='visita'){
   if(LedgrNovos.acoes[nome])return atuar(nome,undefined,deQuem);
   const r=reacoes[nome];
   if(!r)throw Error('Reação desconhecida: '+nome);
   const inicio=t+1.5;
   largar(inicio);
   for(const lista of [trilha,aperta])for(let i=lista.length-1;i>=0;i--)if((lista[i][0]??lista[i])>inicio&&i+(lista===aperta))lista.splice(i,1);
   for(const [d,id,passo] of r.rostos)trilha.push([inicio+d,id,passo]);
   for(const d of r.aperta||[])aperta.push(inicio+d+.8);
   if(r.maos){
    for(let i=maosEm.length-1;i>0;i--)if(maosEm[i][0]>inicio)maosEm.splice(i,1);
    for(const [d,nome,passo] of r.maos)maosEm.push([inicio+d,nome,passo]);
   }
   if(r.toque)toques.push([inicio+r.toque,0]);
   if(deQuem==='visita')ultimaAcao=t;
  }
  function largar(quando){
   toques.length=0;
   for(const a of atos)if(a.corte==null&&a.t0+a.total+2*FOLGA>quando)a.corte=quando;
   while(atos.length>3)atos.shift();
  }
  function atuar(id,opcoes,deQuem='visita'){
   const acao=LedgrNovos.acoes[id],meio=atos.some(a=>a.corte==null&&t<a.t0+a.total+2*FOLGA),inicio=grade(t+1.6);
   if(sentado||borda)return;
   largar(inicio);
   const t0=grade(inicio+(meio?CORTE+.4:0)),q0=t0+FOLGA,total=acao.duracao?.(opcoes)??acao.total;
   pecas[id]??=LedgrNovos.instalar(svg,folhaDoPalco,ator,id);
   for(const lista of [trilha,aperta])for(let i=lista.length-1;i>=0;i--)if((lista[i][0]??lista[i])>inicio&&i+(lista===aperta))lista.splice(i,1);
   for(const [d,rosto,passo] of acao.trilha)trilha.push([q0+min(d,total-6),rosto,passo||3]);
   for(const d of acao.aperta)aperta.push(q0+d);
   for(const d of acao.pisca)pisca.push(q0+d);
   atos.push({id,acao,encenar:LedgrNovos.encenar(id),t0,total,opcoes});
   (acao.toques?.(opcoes)||(acao.toque?[acao.toque]:[])).forEach((d,i)=>toques.push([q0+d,i]));
   if(deQuem==='visita')ultimaAcao=q0+total;
   return (total+2*FOLGA)/12;
  }
  function cuidar(){
   while(trilha.length>1&&t>trilha[1][0]+60)trilha.shift();
   while(maosEm.length>1&&t>maosEm[1][0]+60)maosEm.shift();
   for(const lista of [aperta,pisca])while(lista.length&&t>lista[0]+20)lista.shift();
   const calmo=trilha.at(-1)[1]==='sereno'&&t>trilha.at(-1)[0]+8;
   if(t>proximaPiscada){if(calmo){pisca.push(t+2)}proximaPiscada=t+32+(round(t*7)%5)*9}
   if(calmo&&t-ultimaAcao>66&&(entrouEm??chegouEm??caiuEm)!=null){reagir(sozinho[passatempo++%sozinho.length],'sozinho');ultimaAcao=t}
  }
  return {
   /** Avança o relógio em segundos e desenha. */
   desenhar(segundos){
    const dt=min(.1,max(0,segundos));
    relogio+=dt*12;
    const novo=grade(relogio);
    if(novo===t&&!primeiro)return;
    t=novo;
    const k=1-Math.exp(-dt*11);
    olho.x=m(olho.x,olho.ax,k);olho.y=m(olho.y,olho.ay,k);olho.f=m(olho.f,olho.af,k*.6);
    if(saiuEm==null)cuidar();
    pintar();
    while(toques.length&&t>=toques[0][0]){const [,vez]=toques.shift();pronto?.aoTocar?.(vez)}
   },
   /** distancia: quantos pixels à direita do lugar dele fica a borda da tela. Ele começa logo depois dela. */
   entrar(distancia=0){
    const largura=svg.getBoundingClientRect().width||340,longe=distancia*CAIXA[2]/largura+460;
    entrouEm=t;ultimaAcao=t+30;prontas.clear();cruas.clear();
    comeco=min(10,(passos.calcular(1).deslocamento*-1-longe)/avanco);
    trilha.splice(0,trilha.length,[t,'alegre'],[t+(QUEM_CHEGA-comeco)/RITMO_DA_ENTRADA+6,'sereno',3.4]);
    pintar();
    return (QUEM_CHEGA-comeco)/RITMO_DA_ENTRADA/12;
   },
   /** Cai no lugar, de pé. Sentado, sobe por trás da borda e senta nela. */
   cair(){
    caiuEm=t;ultimaAcao=t+20;prontas.clear();cruas.clear();
    if(sentado)trilha.splice(0,trilha.length,[t,'curioso'],[t+11,'alegre',3],[t+SENTA,'aliviado',2.6],[t+SENTA+9,'alegre',3],[t+SENTA+30,'sereno',3.4]);
    else trilha.splice(0,trilha.length,[t,'susto'],[t+9,'aliviado',3],[t+22,'alegre',3.4],[t+46,'sereno',3.4]);
    pintar();
   },
   /** Aparece por trás da borda do cartão: espia, sobe e acena. */
   espreitar(){
    chegouEm=t;ultimaAcao=t+40;prontas.clear();cruas.clear();
    trilha.splice(0,trilha.length,[t,'curioso'],[t+17,'ola',3],[t+37,'sereno',3.4]);
    maosEm.splice(0,maosEm.length,[t+3,'borda',3],[t+12,'aceno',5],[t+36,'borda',5]);
    pintar();
   },
   /** Vai embora pelo lado de onde veio, com o `rosto` pedido. Devolve os segundos até passar da borda, a `distancia` pixels dele. */
   sair(distancia=0,rosto='alegre'){
    const largura=svg.getBoundingClientRect().width||340,longe=distancia*CAIXA[2]/largura+460;
    largar(t);saiuEm=grade(t+.2);
    trilha.push([t+.5,rosto,3]);
    return (longe/avanco+8)/RITMO_DA_ENTRADA/12;
   },
   /** x e y de -1 a 1 a partir do rosto, na tela. Sem argumentos, volta a olhar por conta própria. */
   olhar(x,y){if(x==null)olho.af=0;else{olho.ax=max(-1,min(1,x));olho.ay=max(-1,min(1,y));olho.af=1}},
   /** Uma reação curta ou uma animação do repertório. */
   reagir:nome=>reagir(nome),
   /** Encosta a vareta em cada ponto da tela, [x, y] em pixels. Sentado, só aponta o primeiro com o dedo. Devolve os segundos até terminar. */
   apontar(pontos){
    const inversa=svg.getScreenCTM().inverse();
    const noDesenho=pontos.map(([x,y])=>{const q=new DOMPoint(x,y).matrixTransform(inversa);return [FICA>1?2*LedgrGiro.eixo-q.x:q.x,q.y]});
    if(!sentado)return atuar('vareta',{pontos:noDesenho});
    const t0=grade(t+1.6);
    for(let i=trilha.length-1;i>0;i--)if(trilha[i][0]>t0)trilha.splice(i,1);
    trilha.push([t0,'malandro',3],[t0+20,'alegre',3],[t0+DURA+4,'sereno',3.4]);
    aponta={t0,ponto:noDesenho[0]};ultimaAcao=t0+DURA;
    return (DURA+8)/12;
   },
   /** Se há uma animação em andamento. */
   get ocupado(){return atos.some(a=>a.corte==null&&t<a.t0+a.total+FOLGA)},
   get estado(){return {t,rosto:trilha.at(-1)[1],trilha:trilha.length,falhas}},
   /** Um instante exato, sem reações: só para cenas com roteiro pronto. */
   naHora(q,lado=0){t=grade(q);olho.x=lado;olho.f=lado?1:0;pintar()},
   destruir(){host.replaceChildren();borda?.replaceChildren()}
  };
 }
 const BORDA=400,FIM_DA_PUXADA=49,j=A.janela;
 const chega=(t,a,d)=>{const u=(t-a)/d;return u<=0?0:1-Math.exp(-4*u)*Math.cos(4.4*u)};
 function montarPuxada(atras,frente){
  const tinta='#020202',corpo=montar(atras,{trilha:[[0,'sereno'],[12,'alegre',3],[24,'irritado',2.4],[38.4,'susto',2]],aperta:[22.5],pisca:[9.5]});
  const svg=atras.querySelector('svg'),folha=svg.querySelector('[data-folha]'),ator=svg.querySelector('#personagem');
  svg.setAttribute('viewBox','171 -200 800 600');
  for(const chao of svg.querySelectorAll(':scope > ellipse'))chao.setAttribute('display','none');
  const bracos=[...ator.querySelectorAll('use[href*="-braco"],use[href*="-luva"],[data-rastro]')];
  const g=MovimentosLedgr.criarSVG;
  const cima=g(frente,'svg',{viewBox:'171 400 800 120','aria-hidden':'true',focusable:'false'});
  const maos=[-1,1].map(s=>({s,dedos:[2,0,1].map(i=>[i,LedgrMaos.parte(g(cima,'g',{fill:'none','stroke-linecap':'round'}),'#fffdf8')])}));
  const medir=()=>(svg.getBoundingClientRect().width||340)/800;
  let t=0,escala=medir();
  const tamanho=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{escala=medir()});
  tamanho?.observe(svg);
  return {
   /** Devolve quanto a página sobe, em pixels (negativo é para cima), e se já acabou. */
   desenhar(segundos){
    if(!tamanho)escala=medir();
    t+=min(.1,max(0,segundos))*13.5;
    const solta=t-39,forca=j(t,21,24,25,27),puxa=chega(t,25,4),livre=solta>0;
    const treme=fase(t,28,30)*(livre?0:1);
    const sobe=livre?-120*Math.exp(-solta/2.6)*Math.abs(Math.cos(solta*.95)):16*forca-120*puxa+3.2*treme*Math.sin(t*5.2);
    const desce=livre?-150-46*solta+15*solta*solta:470*(1-chega(t,4.5,4.5))+44*forca-150*puxa+5*treme*Math.sin(t*5.2+1);
    corpo.naHora(t,t<17?(t<12?.95:-.9)*fase(t,7.5,9):0);
    folha.setAttribute('transform','translate(0 '+desce.toFixed(1)+')');
    for(const b of bracos)b.setAttribute('display',livre?'inline':'none');
    for(const {s,dedos} of maos)for(const [i,dedo] of dedos){
     const atraso=(s<0?0:2)+i*.5,f=fase(t,atraso,atraso+2.6)*(1-fase(t,38.4,39.4)),x=571+s*(232+i*30),aperto=3*forca+4*puxa*(livre?0:1);
     const y=BORDA+sobe;
     dedo.por(f>.02?LedgrMaos.curva([x,y+18*(1-f)-6],[x+s*3,y+8],[x+s*(2+i),y+18+(13+aperto-(i===1?0:5))*f]):'',(LedgrMaos.DEDO-3)*min(1,f*1.6));
    }
    return {pagina:t>FIM_DA_PUXADA?0:sobe*escala,acabou:t>FIM_DA_PUXADA};
   },
   destruir(){tamanho?.disconnect();corpo.destruir();frente.replaceChildren();svg.remove()}
  };
 }
 LedgrLanding={montar,montarPuxada,reacoes:Object.keys(reacoes)};
})();
export const montar = LedgrLanding.montar;
export const montarPuxada = LedgrLanding.montarPuxada;
export const reacoes = LedgrLanding.reacoes;
