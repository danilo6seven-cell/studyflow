# StudyFlow

Aplicação web para organizar os estudos: matérias, tarefas, calendário de provas, planejamento semanal e progresso.
Feita só com HTML, CSS e JavaScript, sem bibliotecas. Os dados ficam salvos no navegador (localStorage).
Tudo funciona sem serviços pagos e sem servidor: é um site estático.

> **Versão de lançamento:** as perguntas, os simulados e a correção por IA estão **desligados temporariamente**. O restante funciona normalmente. Veja "Perguntas com IA (desligada)".

## Como abrir

- **Mais simples:** dê dois cliques em `index.html`.
- **Com servidor local** (opcional): no PowerShell, dentro desta pasta, rode
  `powershell -ExecutionPolicy Bypass -File serve.ps1 -Open` e acesse http://localhost:5800/

## Funcionalidades

| Tela | O que faz |
|---|---|
| Início | Resumo: tarefas pendentes e atrasadas, próxima prova, horas estudadas na semana, metas, o que fazer hoje. Mostra "Primeiros passos" até você usar as 3 áreas principais. |
| Matérias | Cadastrar, editar e excluir (nome, professor, cor, meta de horas por semana). Ao excluir, as provas e blocos da matéria também são excluídos, e as tarefas passam para "Geral". |
| Tarefas | Criar, editar, concluir e excluir. Filtros por situação (pendentes, atrasadas, concluídas, todas) e por matéria. Prioridade e prazo. |
| Provas | Calendário mensal, painel do dia escolhido, contagem regressiva (vermelho até 3 dias, amarelo até 7), lançamento de notas. |
| Semana | Blocos de estudo por dia, marcar como feito, impede conflito de horário, navegação entre semanas e "Copiar semana anterior". |
| Progresso | Metas da semana, conclusão de tarefas, horas por semana (últimas 8) e tabela por matéria com média de notas. |
| Planejamento para Provas | Cronograma personalizado para uma prova: estudo, exercícios, revisões, simulado e descanso até o dia da prova. Inclui acompanhamento, reorganização de tarefas atrasadas e simulados. Veja a seção abaixo. |
| Dados e ajustes | Exportar e importar backup (.json) e apagar tudo. |

Excluir, concluir, copiar, importar e apagar tudo têm o botão **Desfazer** no aviso que aparece.
Todos os números vêm do que você registra. Não há dados de exemplo.

## Planejamento para Provas

**Cadastro:** nome da avaliação, matéria, data e horário, situação na matéria e nota atual (opcionais), nota mínima, nota desejada, quanto a prova vale, tempo por dia, dias da semana disponíveis e a lista de conteúdos. Cada conteúdo tem uma dificuldade (fácil, médio ou difícil) e a marcação "Acho difícil". Dá para colar uma lista com um conteúdo por linha. Abrindo pela tela Provas, o formulário já vem preenchido com os dados da prova.

**Como o cronograma é montado** (`assets/js/prep-engine.js`). É um algoritmo que roda no navegador, não uma IA:

- Conta os dias disponíveis até a véspera da prova, considerando só os dias da semana marcados.
- Dá prioridade por **dificuldade**, por **"Acho difícil"**, pelo **domínio medido** (acertos em exercícios, simulados e autoavaliações) e pela situação na matéria. Os conteúdos prioritários vêm primeiro e recebem mais tempo.
- Cada bloco alterna **estudo → exercícios → revisão dos erros**. Na primeira vez o bloco é mais teórico, depois tem mais prática. Metas altas puxam mais exercícios.
- **Revisões espaçadas** de conteúdos vistos de 1 a 3 dias antes, em rodízio.
- **Simulado** no penúltimo dia e **véspera leve** (até 60% do tempo, sem conteúdo novo, com aviso para descansar).
- **Não sobrecarrega:** nunca passa do tempo diário, cada atividade tem no mínimo 10 min, há pausas de 10 min em dias de 1h30 ou mais e um **dia de descanso** após 6 dias seguidos.
- Se o tempo não for suficiente para todos os conteúdos, o app **avisa quais ficaram de fora**.
- A nota desejada é um **objetivo de preparação**. O app deixa claro que não garante nota.

**Reorganizar:** quando sobram tarefas de dias passados, aparece um aviso. "Reorganizar" mantém o que já foi feito e redistribui o resto **em todos os dias restantes**, respeitando o limite diário. Nada é jogado todo no dia seguinte. Editar o planejamento faz a mesma coisa.

**Simulados:**

- **Autoavaliação:** 3 perguntas por conteúdo sobre o quanto você domina cada um. Funciona sem internet.
- **Minhas perguntas:** você cadastra perguntas do seu material com a resposta e a explicação. O app pergunta, mostra a resposta e você marca se acertou.
- **Perguntas com IA:** desligada nesta versão (veja abaixo).

Ao terminar um simulado, o app mostra a correção e as explicações, os conteúdos com mais dificuldade e uma revisão recomendada para cada um, e **reorganiza o cronograma** com as novas prioridades (com "Desfazer").

## Publicar na Vercel

O StudyFlow é um site estático: não tem etapa de build, banco de dados nem variáveis de ambiente.

O `vercel.json` adiciona cabeçalhos de segurança. O `.vercelignore` impede que `server/`, `serve.ps1` e este README sejam publicados.

**Pelo site (sem instalar nada):**

1. Crie uma conta em vercel.com (dá para entrar com o GitHub).
2. Coloque o projeto num repositório do GitHub. Pode ser a pasta `studyflow` sozinha ou a pasta `meu projeto` inteira.
3. Na Vercel, clique em **Add New… → Project**, escolha o repositório e clique em **Import**.
4. Na tela de configuração:
   - **Framework Preset:** Other.
   - **Root Directory:** `studyflow`. Só precisa mudar se o repositório for a pasta `meu projeto` inteira; clique em Edit e escolha `studyflow`.
   - **Build Command** e **Output Directory:** deixe vazios.
5. Clique em **Deploy**. Em cerca de 1 minuto a Vercel mostra o endereço, algo como `studyflow-xxxx.vercel.app`.
6. Cada novo `git push` publica a versão nova sozinho.

**Pelo terminal (alternativa):** dentro da pasta `studyflow`, rode `npx.cmd vercel` para uma prévia e `npx.cmd vercel --prod` para publicar. Na primeira vez, ele pede login e faz algumas perguntas; aceite os padrões. No PowerShell, use `npx.cmd` em vez de `npx`, porque o Windows bloqueia o `npx.ps1`.

**Importante:** os dados de cada pessoa ficam no navegador dela. Quem usava o app em `localhost` não verá esses dados no endereço da Vercel. Para levar os dados, use **Dados e ajustes → Exportar backup** no endereço antigo e **Importar** no novo.

## Perguntas com IA (desligada)

**Status: desligada temporariamente para o lançamento.** O cartão não aparece no app e o `ai.js` não é carregado. Simulados antigos feitos com IA continuam no histórico.

Para religar: em `assets/js/prep-quiz.js`, troque `AI_ENABLED = false` por `true`, e no `index.html` descomente `<script src="assets/js/ai.js">`. A IA só funciona com o servidor abaixo; ele não roda na Vercel como está.

Só a opção **"Perguntas com IA"** dos simulados usa IA. O cronograma, a reorganização e os outros simulados usam o algoritmo descrito acima e funcionam sem ela.

A IA roda pelo servidor em `server/server.mjs` (Node.js + SDK oficial da Anthropic). Ele serve o app e guarda a credencial. **A chave nunca vai para o navegador.**

**Atenção: a API da Anthropic é paga por uso.** Cada simulado com IA gera um pedido cobrado na sua conta. O servidor limita a 6 pedidos por minuto e mostra no terminal quantos tokens cada pedido usou.

### Como ligar

1. Instale o [Node.js](https://nodejs.org) 20.12 ou mais novo.
2. Configure a credencial, de um destes jeitos:
   - **Login no navegador** (sem copiar chave): instale a CLI `ant` da Anthropic e rode `ant auth login`.
   - **Chave da API:** crie uma em console.anthropic.com e então copie `server/.env.example` para `server/.env` e cole a chave em `ANTHROPIC_API_KEY=`, ou defina a variável de ambiente `ANTHROPIC_API_KEY`.
3. Dê dois cliques em `server/iniciar.cmd`. Ou, no PowerShell, dentro da pasta `server`:
   ```
   node server.mjs
   ```
   Se for instalar o SDK pelo PowerShell, use `npm.cmd install` em vez de `npm install`, porque o Windows costuma bloquear o `npm.ps1`.
4. Abra http://localhost:5800/. Em Planejamento para Provas → Simulados, o cartão "Perguntas com IA" fica disponível.

Use a mesma porta (5800) do `serve.ps1` para ver os mesmos dados salvos no navegador. Não rode os dois ao mesmo tempo.

Opcionais no `.env`: `STUDYFLOW_MODEL` (padrão `claude-opus-5-5`), `STUDYFLOW_MAX_PER_MINUTE` (padrão 6) e `PORT`.

### Como funciona

```
GET  /api/ai/status     → { "available": true, "provider": "Anthropic", "model": "…" }   (false sem credencial)
POST /api/ai/questions  recebe { "subject", "topics": [{ "id", "name" }], "count", "language": "pt-BR" }
                        devolve { "questions": [{ "topicId", "question", "options": ["…"], "correctIndex", "explanation" }] }
```

- **Só os seus conteúdos:** a resposta da IA é obrigada a seguir um formato em que `topicId` só pode ser um dos ids enviados. Depois, o servidor **e** o app descartam qualquer pergunta fora da lista ou incompleta.
- **Segurança:** o servidor só escuta neste computador (127.0.0.1), aceita pedidos apenas do próprio app e só publica `index.html` e `assets/`. Nunca publica `server/`, `.env` ou `node_modules`.
- **Limites:** até 30 conteúdos e 20 perguntas por pedido.
- **Sem IA:** sem credencial, com o `serve.ps1` ou abrindo pelo arquivo (`file://`), o app mostra "IA não configurada" e os outros simulados continuam funcionando.

## Estrutura

```
index.html              página única com o menu e os ícones (SVG)
assets/css/styles.css   cores, componentes, telas e responsividade
assets/js/storage.js    salvar, carregar e validar dados (localStorage, backup)
assets/js/state.js      estado, datas, consultas e "Desfazer"
assets/js/ui.js         modal, campos, avisos
assets/js/dashboard.js  Início
assets/js/subjects.js   Matérias
assets/js/tasks.js      Tarefas
assets/js/exams.js      Provas
assets/js/planner.js    Semana
assets/js/progress.js   Progresso
assets/js/settings.js   Dados e ajustes
assets/js/ai.js         integração opcional com servidor de IA (sem chaves no navegador)
assets/js/prep-engine.js  algoritmo do Planejamento para Provas (cronograma, prioridades, reorganização)
assets/js/prep.js       aba Planejamento para Provas: lista, formulário, cronograma, acompanhamento
assets/js/prep-quiz.js  simulados: autoavaliação, minhas perguntas, perguntas com IA
assets/js/app.js        navegação (#/rota), menu do celular e eventos
vercel.json             cabeçalhos de segurança para a Vercel
.vercelignore           o que NÃO vai para a Vercel
serve.ps1               servidor local opcional (sem IA)
server/server.mjs       servidor local com IA (guarda a chave; veja "Perguntas com IA")
server/.env.example     modelo do arquivo onde vai a chave (copie para .env)
```

## Roteiro de teste manual

1. **Matérias:** crie "Cálculo I" com meta de 4h. Tente salvar sem nome (aparece um erro). Tente repetir o nome (é bloqueado). Edite a cor.
2. **Tarefas:** crie uma tarefa com prazo de ontem (aparece "Atrasada" e um número no menu). Conclua outra e clique em "Desfazer". Use os filtros.
3. **Provas:** marque uma prova para daqui a 2 dias (fica em vermelho com "2 dias"). Marque uma prova no passado e lance a nota "8,5".
4. **Semana:** adicione um bloco às 19:00 de 60 min. Tente outro às 19:30 (conflito, é bloqueado). Marque o primeiro como feito.
5. **Progresso / Início:** confira que aparece 1h de 4h (25%) na meta de Cálculo I.
6. **Salvamento:** feche e reabra a página, e tudo continua lá. Exporte o backup, apague tudo e importe de volta.
7. **Planejamento para Provas:** crie um planejamento com a prova daqui a 7 dias, 4 conteúdos (um marcado "Acho difícil") e 1h30 por dia. O cronograma começa pelo difícil e tem simulado e véspera leve. Conclua um exercício informando 7 de 10 (o desempenho fica em 70%). Faça a autoavaliação respondendo "Ainda não" para um conteúdo: ele sobe na prioridade.
8. **Celular:** abra no celular ou reduza a janela. O menu vira barra inferior e os formulários abrem como painel de baixo.

Observação: os dados ficam no navegador e no computador em que foram criados. Limpar os dados de navegação ou usar janela anônima apaga tudo, por isso faça backups.
