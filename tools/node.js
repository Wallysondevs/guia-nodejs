#!/usr/bin/env node
/* redes.js — o CLI dos autores: roda o texto de cada caixa no motor do guia e mostra o
 * que o leitor veria (terminal do laboratório, conta de sub-rede ou mensagem HTTP).
 *
 *   node tools/node.js pagina.html                       # todas as caixas pre.net da página
 *   node tools/node.js pagina.html --meta "texto:192.168.1.0/26"
 *   node tools/node.js --codigo "ip r" --modo terminal
 *   node tools/node.js --codigo "192.168.1.10/26" --modo cidr
 *   node tools/node.js --codigo "GET / HTTP/1.1\nHost: loja.test\n" --modo http
 *   --json
 *
 * Sai com 1 quando a meta não é cumprida.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const { abrir } = require("./compilar");
const N = require("./nucleo");

const args = process.argv.slice(2);
const valor = (nome, padrao) => {
  const i = args.indexOf(nome);
  return i === -1 ? padrao : args[i + 1];
};
const comValor = ["--meta", "--codigo", "--modo"];
const opcoes = {
  meta: valor("--meta", ""),
  codigo: valor("--codigo", null),
  modo: valor("--modo", "terminal"),
  json: args.includes("--json")
};
const arquivos = args.filter((a) => !a.startsWith("--") && !comValor.includes(args[args.indexOf(a) - 1]));

function lerTrechos(arquivo) {
  const src = N.prepararHtml(fs.readFileSync(arquivo, "utf8"));
  const tags = N.varrer(src);
  const caixas = N.listar(tags, "div", (at) => N.temClasse(at, "trynode"));
  const caixaDe = (el) => caixas.find((c) => N.dentroDe(c, el.ini)) || null;
  return N.listar(tags, "pre", (at) => N.temClasse(at, "net")).map((b, i) => {
    const cx = caixaDe(b);
    const at = Object.assign({}, (cx && cx.at) || {}, b.at || {});
    return {
      nome: path.basename(arquivo) + " #" + (i + 1),
      codigo: N.decodificarEntidades(src.slice(b.fimTag, b.fimEl ?? src.length)).replace(/^\n/, "").replace(/\s+$/, ""),
      modo: at["data-modo"] || opcoes.modo,
      meta: at["data-goal"] || ""
    };
  });
}

(async () => {
  const trechos = opcoes.codigo
    ? [{ nome: "trecho", codigo: opcoes.codigo, modo: opcoes.modo, meta: "" }]
    : arquivos.flatMap(lerTrechos);
  if (!trechos.length) {
    console.error('uso: node tools/node.js pagina.html [--meta "texto:192.168.1.0/26"]');
    console.error('      node tools/node.js --codigo "ip r" --modo terminal|cidr|http');
    process.exit(2);
  }
  const nav = await abrir();
  let falhas = 0;
  for (const t of trechos) {
    const meta = opcoes.meta || t.meta;
    const extras = { modo: t.modo };
    if (meta) extras.meta = meta;
    const r = await nav.motor.rodar(t.codigo, extras);
    if (opcoes.json) console.log(JSON.stringify({ trecho: t.nome, modo: t.modo, ok: r.ok, motivo: r.motivo, saida: r.saida }, null, 1));
    else {
      if (meta) console.log("== " + t.nome + " [" + t.modo + "]: " + (r.ok ? "meta cumprida" : "meta NÃO cumprida — " + r.motivo));
      else console.log("== " + t.nome + " [" + t.modo + "]");
      console.log(r.saida.split("\n").filter((l) => !/^⨯ meta/.test(l)).join("\n"));
    }
    if (meta && !r.ok) falhas++;
  }
  await nav.fechar();
  process.exit(falhas ? 1 : 0);
})();
