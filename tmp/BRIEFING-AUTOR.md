# Briefing do autor — Guia Node.js (v2)

Você vai escrever **as páginas da sua lista** em `~/guia-nodejs-v2`, no padrão já aprovado. O guia é um
curso de Node.js para quem nunca programou fora do navegador, com a **Ana** (dona de uma loja pequena) como
fio condutor.

## Leia antes de escrever (nesta ordem)

1. `~/guia-nodejs-v2/CONTRIBUINDO.md` — o contrato: o que a página precisa ter, o motor, privacidade.
2. `~/guia-nodejs-v2/ler-arquivo.html` — a aula-modelo aprovada. Copie a casca dela e siga o nível.
3. `~/guia-nodejs-v2/tmp/plano.json` — confira o nome exato do arquivo e o título da sua página.

## O padrão, em uma página

- `<h1>` + `<p class="intro">` (a Ana e o problema), `note` "Você vai aprender" com 6–7 itens.
- **"A ideia: …"** — analogia do dia a dia, 2–3 parágrafos, antes do código.
- **3 a 7 passos numerados** (`<h2>1. …`), cada um com **um problema**, o programa e a **saída real** logo
  embaixo (`$ node arquivo.js`). Um bloco de código a cada ~240 palavras.
- **"Formas diferentes de…"** quando houver mais de um jeito (tabela "qual usar").
- **"Quando dá errado"** — 3 a 6 cenários com erro real, a mensagem, a anatomia dela e "como consertar".
- **"Referência rápida"** — 2–3 tabelas, uma delas **sintoma → causa provável**.
- **"Exercícios"** — 2 exercícios de completar + 2–3 quizzes, numerados na sequência.
- **"Resumo"** — 5–7 frases completas.
- 2+ caixas `.trynode` com `pre.net` (código inicial que **falha** a meta), `pre.out` (o que o motor
  devolve) e `pre.solucao` (que **cumpre** a meta).

Sem piso nem teto de palavras: 1.900 está certo se o assunto acaba ali; 4.500 também.

## Como obter a saída real

Nunca invente saída. Para cada programa:

```bash
cd ~/guia-nodejs-v2
node tools/node.js --modo js --codigo "SEU PROGRAMA"
node tools/node.js --modo terminal --codigo "node app.js"
```

Cole a saída em `pre.term` com o comando na primeira linha e o `$` (ex.: `$ node app.js`). Escape `<`, `>`
e `&` (e `=>` vira `=&gt;`) dentro de todo `<pre>`.

## As três provas (as três têm de passar na sua página)

```bash
node tools/testar-missoes.js SUA.html        # 0 FALHA
node tools/verificar-saidas.js SUA.html --fix # grava o pre.out das caixas
node tools/testar-navegador.js SUA.html      # ✓, 375 px ok
```

`testar-missoes` reprova: falta de `Resumo`, `<pre>` sem escape, tag crua na prosa, link para página que
não existe (**pode deixar link só para páginas do plano; o aviso é aceitável, FALHA não**), privacidade,
caixa cuja meta o código inicial já cumpre, meta que a solução não cumpre.

## Motor (o que roda de verdade)

`fs`/`fs/promises`, `path`, `os`, `util`, `url`, `events`, `buffer`, `crypto` (`createHash` sha256,
`randomUUID`, `randomBytes`), `http` (`createServer`, `request`, `get`), `stream` (`Readable`, `Writable`,
`Transform`, `pipeline`), `assert`, `timers/promises`, `process`, `fetch`.

**Não existem**: `child_process`, `worker_threads`, `cluster`, `net`, `dns`, `zlib`, `readline`,
`node:test`. Se a aula precisar, mostre como `pre.term` (transcrição) e diga que na caixa não roda.

Projeto padrão: `/home/ana/loja`, com `package.json` (scripts `start`, `dev`, `test`), `app.js`,
`dados/produtos.json` (Caneca 29.9/12, Camiseta 59.9/5, Chaveiro 9.9/40). Só `picocolors` e `ms` instalam.

Modos: `js` (o texto é `app.js`), `terminal` (`node app.js`, `npm …`, `ls`, `cat`, heredoc) e `http` (o
texto é o `servidor.js`; a caixa faz `GET /` com `Host: loja.test` e mostra requisição e resposta cruas).

Metas: `ok:` · `erro:<trecho>` · `texto:<trecho>` · `nao:<trecho>` · `codigo:<n>` · `status:<n>` (`;;`).

## Privacidade

Só `ana@notebook`, `/home/ana/loja`, `America/Sao_Paulo`, `loja.test`, `example.com`, `localhost`,
`127.0.0.1`, `192.0.2.x`. Nada de nome real, IP de VPS, token ou senha.

## Regras

- Escreva **só** os arquivos da sua lista. Não toque em `assets/`, `tools/`, `index.html` nem em página de
  outro autor.
- **Não use git.**
- Não invente módulo, função ou saída: se o motor não tem, mude o recorte da aula.
- Ao terminar, responda com: as páginas escritas, o resultado das três provas de cada uma e o que ficou
  pendente (se algo ficou).
