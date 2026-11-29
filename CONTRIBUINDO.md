# Guia Node.js — contrato de quem escreve

Este guia é feito de páginas que **ensinam**, não de páginas que preenchem cota. O padrão é o do Guia
JavaScript e o do Guia Lua (os que o dono chamou de melhores), medido em `~/GUIA-DE-ESTILO.md`.

## 0. Antes de escrever, leia

1. `~/GUIA-DE-ESTILO.md` — o padrão, com os números medidos.
2. `ler-arquivo.html` — a **aula-modelo aprovada**. É o nível de código e de saída que se espera.
3. `tmp/plano.json` — o currículo; a sua página já está lá com o nome de arquivo exato.

## 1. O que a página precisa ter

A casca é a da aula-modelo (copie e troque o conteúdo): `doctype`, `<title>… | Guia Node.js</title>`,
`meta description` de 100 a 180 caracteres, `link` do CSS, script de tema no `<head>`, `div.layout >
nav.sidebar#sidebar + main.main > div.content`, dois `div.pager`, `<script src="assets/site.js">` no fim.

Conteúdo, no mínimo:

| item | mínimo | observação |
|---|---|---|
| `pre.term` (programa + saída real) | **6** | o alvo é **1 bloco a cada ~240 palavras** |
| `dl.anatomy` | 1 | anatomia do comando novo, no passo em que ele aparece |
| `div.cenario` | 3 | erro real, com código e saída quando couber |
| `table.ref` dentro de `.table-wrap` | 1 | inclua **sintoma → causa provável** |
| `.mc` | 2 | `data-answer` 1..n |
| `.exercise` | 1 | `<input data-answer="…">` |
| `.trynode` | 2 | com `pre.net`, `pre.out` e `pre.solucao` |
| `<h2>Resumo</h2>` | 1 | 5 a 7 frases completas |
| passos numerados `1.` … | 3 a 7 | cada um é um problema, com saída embaixo |

Sem piso nem teto de palavras: aula de 1.900 está certa se o assunto acaba ali; de 4.500 também.

## 2. Como a aula se organiza

1. `<h1>` com `<span class="hl">` e `<p class="intro">` — a Ana, o problema dela, o que ela tentou.
2. `<div class="note"><strong>Você vai aprender</strong>` — 6 ou 7 itens concretos.
3. **A ideia** — analogia do dia a dia, 2 ou 3 parágrafos, antes de qualquer código.
4. Passos numerados: problema → programa → `$ node arquivo.js` + saída → 1–3 frases.
5. **Formas diferentes de…** (quando existir mais de um jeito) — tabela "qual usar".
6. **Quando dá errado** — 3 a 6 cenários: código, erro real, anatomia da mensagem, "como consertar".
7. **Referência rápida** — 2 ou 3 tabelas.
8. **Exercícios** — exercícios de completar + quizzes, numerados na sequência da página.
9. **Resumo** — lista de 5 a 7 itens.

## 3. A saída é real, e é o argumento

- Todo bloco de terminal começa com o comando: `$ node app.js`, `$ npm test`.
- A saída é a do **motor** (a caixa), não a da sua imaginação. Rode:
  `node tools/node.js pagina.html` — ele mostra o que o motor devolve para cada caixa.
- Comentário na saída com `«` quando a linha precisa de tradução:
  `ENOENT: no such file or directory, open 'produtos.json'  « o programa procurou no lugar errado`.
- Escape `<`, `>` e `&` dentro de todo `<pre>`: `<` vira `&lt;`, `>` vira `&gt;`. `=>` **também**:
  `=&gt;`. Sem isso o testador reprova (e o leitor não vê a aula).

## 4. O motor e o projeto da Ana

O guia roda Node 20 de verdade dentro da página (motor em `assets/nodesim-runtime.js`). O projeto padrão é
`/home/ana/loja`, com:

- `package.json` (scripts `start`, `dev`, `test`), `app.js` (`console.log('Loja da Ana')`);
- `dados/produtos.json` (Caneca 29.9/12, Camiseta 59.9/5, Chaveiro 9.9/40);
- só `picocolors` e `ms` instalam (o resto dá 404 de propósito).

Módulos que o motor tem: `fs` e `fs/promises`, `path`, `os`, `util`, `url`, `events`, `buffer`, `crypto`
(`createHash` sha256, `randomUUID`, `randomBytes`), `http` (`createServer`, `request`, `get`), `stream`
(`Readable`, `Writable`, `Transform`, `pipeline`), `assert`, `timers/promises`, `process`, `fetch` global.
**Não** existem: `child_process`, `worker_threads`, `cluster`, `net`, `dns`, `zlib`, `readline`,
`node:test`. Se a aula precisar deles, mostre como `pre.term` (transcrição) e diga que ali não roda.

Modos da caixa (`data-modo`):
- `js` — o texto é um arquivo `app.js`; roda no V8 de verdade.
- `terminal` — o texto é o terminal: `node app.js`, `node -e`, `npm …`, `ls`, `cat`, heredoc.
- `http` — o texto é um `servidor.js`; a caixa faz `GET /` com `Host: loja.test` e mostra requisição e
  resposta cruas.

Metas (`data-goal`, separadas por `;;`): `ok:` · `erro:<trecho>` · `texto:<trecho>` · `nao:<trecho>` ·
`codigo:<n>` · `status:<n>`.

## 5. Privacidade (o testador reprova)

Só estes nomes de máquina: `ana@notebook`, `/home/ana/loja`, `America/Sao_Paulo`, `loja.test`,
`example.com`, `localhost`, `127.0.0.1`, `192.0.2.x`. MAC só `00:00:00:00:00:00` ou `02:…`. Nada de nome
real, IP de VPS, token, senha, caminho da sua máquina.

## 6. Ferramentas (rode as três na sua página)

```bash
node tools/node.js pagina.html                 # o que o motor responde em cada caixa
node tools/testar-missoes.js pagina.html       # contrato + metas (o juiz)
node tools/verificar-saidas.js pagina.html --fix   # grava o pre.out que o motor devolve
node tools/testar-navegador.js pagina.html     # Chromium: caixas, 375 px, menu
```

`--fix` só grava o `pre.out` da **caixa**; `pre.term` é escrito por você, com a saída que você viu no
`node tools/node.js`.

## 7. Regras de convivência

- Escreva **só** as páginas da sua lista. Não mexa em `assets/`, `tools/`, `index.html` nem em página de
  outra pessoa.
- **Não use git.** Quem commita é o coordenador.
- Se a página precisar de um módulo que o motor não tem, mude o recorte da aula — não invente saída.
- Termine com `node tools/testar-missoes.js pagina.html` em **0 FALHA** e conte o que fez.
