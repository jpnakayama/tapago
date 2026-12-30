# Tá Pago

App pessoal para planejar e registrar treinos. É um PWA: abre no navegador, pode ser instalado no celular e funciona sem internet. Os dados ficam no aparelho e são sincronizados com a nuvem (Supabase) quando há conexão.

## O que ele faz

- **Início** — dias treinados no ano, progresso até a próxima meta (50, 100, 150, 200 e 250 dias), percentual de semanas com 4 treinos ou mais, treinos no mês e um calendário mensal com um ponto colorido por modalidade.
- **Registrar** — botão central do menu, com três modalidades:
  - **Musculação**: escolha uma ficha e registre, ou use o treino guiado série a série, com descanso automático e a carga do último treino já preenchida.
  - **Treino livre**: circuitos com blocos de durações diferentes (ex.: 120s, 10s, 30s, 10s × 3 séries) e timer em tela cheia com bips. Vem com 6 circuitos prontos sem equipamento.
  - **Cardio**: corrida/caminhada ou bike, com tempo, distância e dificuldade de 1 a 5.
- **Fichas** — montagem das fichas de musculação (Treino A, B, C…): exercícios, grupos musculares, séries, repetições, descanso e carga.
- **Registro retroativo** — toque em qualquer dia do calendário para registrar ou editar treinos daquela data.
- **Temas** escuro e claro.

As metas contam dias únicos com ao menos um treino, por ano civil, a partir de 2027.

## Tecnologias

React 19, TypeScript, Vite, Tailwind CSS 4, Dexie (IndexedDB), Supabase (login e sincronização), vite-plugin-pwa e Vitest.

## Rodando localmente

Requer Node 22 ou mais recente.

```bash
npm install
npm run dev
```

Sem as variáveis de ambiente abaixo, o app roda só com dados locais e sem login, o que basta para desenvolver.

| Comando | O que faz |
| --- | --- |
| `npm run dev` | servidor de desenvolvimento |
| `npm run dev:local` | servidor na porta 5184 que ignora as chaves do Supabase: abre sem login, com dados só no navegador |
| `npm test` | testes unitários |
| `npm run typecheck` | checagem de tipos |
| `npm run build` | checagem de tipos + build de produção em `dist/` |
| `npm run preview` | serve o build de produção |

## Configurando o Supabase

1. Crie um projeto em [supabase.com](https://supabase.com).
2. No **SQL Editor**, rode, nesta ordem, o conteúdo de [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql) e de [`supabase/migrations/0002_fichas_compartilhadas.sql`](supabase/migrations/0002_fichas_compartilhadas.sql). O primeiro cria as três tabelas de sincronização, com acesso restrito ao dono de cada linha; o segundo libera a leitura das fichas de musculação para todas as contas.
3. Em **Authentication → URL Configuration**, coloque o endereço publicado do app em **Site URL** e também em **Redirect URLs** (acrescente `http://localhost:5173` para desenvolver). É para esse endereço que o link de confirmação do e-mail volta.
4. Copie `.env.example` para `.env.local` e preencha:

   ```
   VITE_SUPABASE_URL=https://xxxxxxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sua-chave-publishable-ou-anon
   ```

   Os valores estão em **Project Settings → API Keys** (ou no botão **Connect**). Use a chave *publishable*/*anon*, nunca a *secret*/*service_role*.

Com as variáveis definidas, o login passa a ser obrigatório: a pessoa cria a conta com e-mail e senha, confirma pelo link recebido por e-mail e entra.

## Publicando (Vercel)

O projeto é um site estático; a Vercel detecta o Vite sozinha (build `npm run build`, saída `dist`).

Defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` em **Settings → Environment Variables** e faça um novo deploy. O Vite grava essas variáveis no build, então alterá-las só tem efeito depois de publicar de novo.

Para instalar no Android, abra o endereço no Chrome e escolha **Instalar app** (ou **Adicionar à tela inicial**).

## Como os dados funcionam

- Cada conta tem o próprio banco IndexedDB no aparelho; tudo é lido e gravado ali primeiro, por isso o app funciona offline.
- A sincronização baixa o que mudou na nuvem e sobe o que mudou no aparelho ao abrir o app, ao voltar a ter internet e logo após cada gravação.
- Se o mesmo registro foi alterado em dois aparelhos, vale a edição mais recente. Exclusões também são sincronizadas.
- As fichas de musculação são compartilhadas: todas as contas do projeto veem e editam as mesmas fichas. Treinos registrados e circuitos de treino livre são de cada conta.
- No Supabase, cada registro é guardado inteiro em uma coluna JSON, então mudanças no modelo do app não exigem migração do banco.
- O treino de musculação em andamento fica salvo no aparelho e pode ser retomado se o app fechar. O timer do treino livre não: se o app fechar, ele recomeça.

## Estrutura

```
src/
  domain/   regras puras e testadas: metas, timer, sessão de musculação, fechamento do registro
  data/     banco local, repositórios, sincronização, Supabase e circuitos prontos
  lib/      datas, áudio, tela acesa e tema
  ui/       telas e componentes
supabase/migrations/   SQL das tabelas de sincronização
```

O contrato de dados está em [`src/domain/schema.ts`](src/domain/schema.ts). O timer do treino livre ([`src/domain/freeTimer.ts`](src/domain/freeTimer.ts)) calcula o tempo pelo relógio, e não contando ticks, para não perder precisão quando o app fica em segundo plano.
