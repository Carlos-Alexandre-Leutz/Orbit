# PBI-80: Visual novo do Orbit, escuro por padrão

Branch do PBI: `pbi/80-orbit-look` → `staging` (um PR só, quando todas as tarefas estiverem feitas). A tarefa tem a própria branch `task/80-orbit-look` e o PR dela vai para a branch do PBI.

**Depende do PBI-79:** o código novo está escrito sobre as telas já traduzidas. O PR do PBI-80 para a `staging` só deve sair depois que o PBI-79 estiver na `staging`, senão ele leva junto os commits do PBI-79.

## Por que

O Orbit parecia um formulário cinza. A tela que aparece enquanto a loja de demonstração é montada (fundo escuro, luzes azul e roxa desfocadas, texto grande e bastante espaço) mostrou o caminho: o sistema precisa passar a impressão de ser tecnológico só de olhar. O escopo é **só o Orbit** (home, cabeçalho, entrar e cadastrar, painel do lojista, área do dono, termos e privacidade). **As lojas dos clientes não mudam:** cada loja continua com a própria cor (`--store-color`); mais opções de aparência para o lojista ficam para depois.

## Como funciona

- **Estilos em um lugar só.** Tudo fica em `apps/web/app/globals.css`, com o prefixo `orbit-`. As variáveis `--orbit-from` (azul) e `--orbit-to` (roxo) são a paleta; `--orbit-glass`, `--orbit-glass-border` e `--orbit-glow` mudam com o tema.
- **Classes prontas:** `orbit-aurora` (as duas luzes que flutuam atrás do conteúdo), `orbit-gradient-text`, `orbit-card` (vidro fosco, sobe um pouco ao passar o mouse), `orbit-btn` com `orbit-btn-primary` e `orbit-btn-ghost`, `orbit-header` (fixo no topo, com blur), `orbit-navlink` e `orbit-reveal` (entrada com fade). Com `prefers-reduced-motion` as animações param.
- **O resto do Orbit sem mexer em tela por tela.** O layout de `(site)` envolve tudo em `.orbit-app`, e o `globals.css` veste, dentro dele, o que os componentes já usam: caixas com borda viram cartões de vidro, campos de formulário ganham foco com brilho, os botões `bg-blue-600` ganham o gradiente e as tabelas ganham cabeçalho em maiúsculas. Uma tela nova no Orbit já nasce com o estilo; as lojas ficam fora do `.orbit-app`.
- **Tema por área.** O Orbit abre escuro e as lojas abrem claras, e cada área lembra a escolha do visitante em um cookie próprio: `orbit-theme` (Orbit) e `orbit-store-theme` (lojas). O atributo `data-theme` ficou no contêiner de cada área (`app/(site)/layout.tsx` e `app/[store]/layout.tsx`) e não mais no `<html>`, porque o layout raiz não se refaz ao navegar entre áreas (por exemplo, da home para a loja demo). As variáveis do tema passaram a valer para qualquer elemento com `data-theme`, não só para a raiz. O `getTheme(area)` e o `PreferencesControls` recebem a área.
- **Página inicial:** título com gradiente, uma prévia decorativa (gráfico e conversa, sem texto), os três passos em cartões numerados. Todo texto continua nos catálogos `en.json` e `pt-BR.json`; nenhuma chave nova.
- **Cabeçalho do Orbit:** fixo, translúcido, com a marca em gradiente. Dentro de uma loja o cabeçalho de antes continua o mesmo.
- **Painel e studio:** o menu lateral do painel virou um cartão de vidro e o menu do studio virou uma barra de abas, ambos com `orbit-navlink`.

## Tarefas

1. **Base de estilos (feita).**
2. **Tema por área (feita).**
3. **Página inicial e cabeçalho (feita).**
4. **Painel e menus do studio (feita).**
5. Esta documentação e o estado do projeto (feita).

## Verificado e não verificado

- `scripts/dev test`: lint, testes e build do web, mais os testes de script e de documentação.
- No navegador (inspeção do DOM e dos estilos calculados, sem captura de tela): a home nos temas claro e escuro, o painel, produtos, configurações e conta no escuro, a loja demo abrindo clara e fora do `.orbit-app`, e a home e os pedidos do painel em 375 px sem rolagem horizontal.
- **Não foi visto:** o studio (exige o papel `ADMIN`), o painel no tema claro e cada tela do painel uma a uma: o estilo delas vem das regras gerais, então uma ou outra pode pedir ajuste fino.

## Limites

- Quem já tinha escolhido um tema antes do PBI-80 tem o cookie `orbit-theme` valendo agora para o Orbit; nas lojas vale o padrão (claro) até escolher de novo.
- A faixa amarela de loja simulada (`SimulatedBanner`) fica no layout raiz, comum ao Orbit e às lojas, e não mudou.
- A luz roxa do fundo da home foi subida para o canto de cima, porque no fim da seção de abertura ela aparecia cortada em linha reta; depois da mudança isso não foi conferido de novo.
