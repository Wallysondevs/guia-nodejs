#!/usr/bin/env node
/* oraculo.js — a prova do motor contra o Node de verdade.

   Cada caso é um programa curto: roda no laboratório (assets/nodesim.js) e roda no
   Node 20 desta máquina, num diretório temporário com os mesmos arquivos. A saída
   tem de ser a mesma, linha por linha, depois de normalizar caminho, versão e host.

     node tools/oraculo.js            # roda todos
     node tools/oraculo.js -v         # mostra o diff dos que falham
*/
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const N = require("../assets/nodesim.js");

const VERBOSO = process.argv.includes("-v");

const CASOS = [
  {
    nome: "console: texto, número, booleano e null",
    codigo: "console.log('total', 3, true, null, undefined);"
  },
  {
    nome: "console: objeto e array aninhados",
    codigo: "console.log({ a: 1, b: [1, 2], c: { d: 'x' } });\nconsole.log([]);\nconsole.log({});"
  },
  {
    nome: "console: objeto grande quebra em linhas",
    codigo: "console.log({ nome: 'Ana', loja: 'Loja da Ana', cidade: 'São Paulo', uf: 'SP', aberta: true, produtos: 3 });"
  },
  {
    nome: "console: Map, Set, Date, RegExp e função",
    codigo: "console.log(new Map([['a', 1], ['b', 2]]));\nconsole.log(new Set([1, 2, 3]));\nconsole.log(new Date(0));\nconsole.log(/ab+c/gi);\nconsole.log(function soma() {});\nconsole.log(() => 1);"
  },
  {
    nome: "console: classe com campos",
    codigo: "class Produto { constructor(nome, preco) { this.nome = nome; this.preco = preco; } }\nconsole.log(new Produto('Caneca', 29.9));"
  },
  {
    nome: "console: marcadores de formato",
    codigo: "console.log('%s custa R$ %d', 'Caneca', 29.9);\nconsole.log('%j', { a: 1 });\nconsole.log('%d%%', 15);"
  },
  {
    nome: "console.table de uma lista",
    codigo: "console.table([{ id: 1, nome: 'Caneca' }, { id: 2, nome: 'Camiseta' }]);"
  },
  {
    nome: "JSON: stringify com indentação e parse",
    codigo: "const dados = { nome: 'Ana', produtos: [{ id: 1, preco: 29.9 }] };\nconsole.log(JSON.stringify(dados, null, 2));\nconsole.log(JSON.parse('{\"a\":1}').a);"
  },
  {
    nome: "Buffer: bytes, hex, base64 e concat",
    codigo: "const b = Buffer.from('ana');\nconsole.log(b);\nconsole.log(b.toString('hex'));\nconsole.log(b.toString('base64'));\nconsole.log(b.length);\nconsole.log(Buffer.concat([Buffer.from('a'), Buffer.from('b')]).toString());"
  },
  {
    nome: "Buffer.alloc e subarray",
    codigo: "const b = Buffer.alloc(4, 1);\nconsole.log(b.toString('hex'));\nconsole.log(b.subarray(1, 3).length);"
  },
  {
    nome: "path: join, resolve, basename, extname",
    codigo: "const path = require('node:path');\nconsole.log(path.join('src', 'app.js'));\nconsole.log(path.basename('/home/ana/loja/dados/produtos.json'));\nconsole.log(path.extname('dados.json'));\nconsole.log(path.dirname('/home/ana/loja/app.js'));\nconsole.log(path.parse('/home/ana/loja/app.js').name);"
  },
  {
    nome: "path: resolve e relative",
    codigo: "const path = require('path');\nconsole.log(path.resolve('dados', 'produtos.json'));\nconsole.log(path.relative('/home/ana/loja', '/home/ana/loja/dados/produtos.json'));"
  },
  {
    nome: "os: plataforma e arquitetura",
    codigo: "const os = require('node:os');\nconsole.log(os.platform(), os.arch(), os.type());\nconsole.log(os.homedir(), os.tmpdir());"
  },
  {
    nome: "process: argv, cwd e version",
    codigo: "console.log(process.argv.slice(2));\nconsole.log(process.cwd());\nconsole.log(process.version);"
  },
  {
    nome: "process: env e exit",
    codigo: "console.log(process.env.NODE_ENV);\nprocess.exit(3);\nconsole.log('nunca');"
  },
  {
    nome: "datas: epoch e ISO",
    codigo: "console.log(new Date(0).toISOString());\nconsole.log(new Date('2024-11-29T02:53:20.000Z').getUTCFullYear());"
  },
  {
    // ordem fixa: de dentro de um timer o check vem antes do próximo timer. No módulo principal
    // `setTimeout(0)` contra `setImmediate` varia até no Node de verdade — era o caso que
    // falhava uma vez a cada seis e não provava nada.
    nome: "ordem do event loop",
    codigo: "console.log('a');\nsetTimeout(() => {\n  setImmediate(() => console.log('immediate'));\n  setTimeout(() => console.log('timeout'), 0);\n  Promise.resolve().then(() => console.log('promise'));\n  process.nextTick(() => console.log('tick'));\n  console.log('b');\n}, 0);"
  },
  {
    nome: "async/await com Promise.all",
    codigo: "async function carregar(id) { return { id, nome: 'p' + id }; }\n(async () => {\n  const lista = await Promise.all([carregar(1), carregar(2)]);\n  console.log(lista.map((p) => p.nome).join(','));\n})();"
  },
  {
    nome: "fs: ler JSON do projeto",
    codigo: "const fs = require('node:fs');\nconst produtos = JSON.parse(fs.readFileSync('dados/produtos.json', 'utf8'));\nconsole.log(produtos.length);\nconsole.log(produtos[0].nome, produtos[0].preco);"
  },
  {
    nome: "fs: gravar, ler e acrescentar",
    codigo: "const fs = require('node:fs');\nfs.writeFileSync('saida.txt', 'linha 1\\n');\nfs.appendFileSync('saida.txt', 'linha 2\\n');\nconsole.log(fs.readFileSync('saida.txt', 'utf8').trim());"
  },
  {
    nome: "fs: mkdir recursivo, readdir e existsSync",
    codigo: "const fs = require('node:fs');\nfs.mkdirSync('backup/2024', { recursive: true });\nfs.writeFileSync('backup/2024/loja.json', '{}');\nconsole.log(fs.existsSync('backup/2024/loja.json'));\nconsole.log(fs.readdirSync('backup'));"
  },
  {
    nome: "fs: erro ENOENT com código e mensagem",
    codigo: "const fs = require('node:fs');\ntry { fs.readFileSync('nao-existe.txt'); } catch (e) { console.log(e.code); console.log(e.message); console.log(e.syscall); }"
  },
  {
    nome: "fs.promises com async/await",
    codigo: "const fs = require('node:fs/promises');\n(async () => {\n  await fs.writeFile('pedido.txt', 'caneca\\n');\n  const texto = await fs.readFile('pedido.txt', 'utf8');\n  console.log(texto.trim());\n})();"
  },
  {
    nome: "fs: stat de arquivo e diretório",
    codigo: "const fs = require('node:fs');\nconsole.log(fs.statSync('dados/produtos.json').isFile());\nconsole.log(fs.statSync('dados').isDirectory());"
  },
  {
    nome: "crypto: sha256 de um texto",
    codigo: "const { createHash } = require('node:crypto');\nconsole.log(createHash('sha256').update('ana').digest('hex'));"
  },
  {
    nome: "util: inspect e format",
    codigo: "const util = require('node:util');\nconsole.log(util.inspect({ a: [1, 2] }));\nconsole.log(util.format('%s=%d', 'total', 3));"
  },
  {
    nome: "URL e URLSearchParams",
    codigo: "const u = new URL('https://loja.test/produtos?pagina=2&ordem=preco');\nconsole.log(u.pathname, u.searchParams.get('pagina'));\nconsole.log(u.hostname, u.protocol);"
  },
  {
    nome: "classe com herança e getter",
    codigo: "class Item { constructor(nome) { this.nome = nome; } get etiqueta() { return '#' + this.nome; } }\nclass Produto extends Item { constructor(nome, preco) { super(nome); this.preco = preco; } }\nconst p = new Produto('Caneca', 29.9);\nconsole.log(p.etiqueta, p.preco, p instanceof Item);"
  },
  {
    nome: "gerador",
    codigo: "function* numeros() { yield 1; yield 2; yield 3; }\nconsole.log([...numeros()]);\nfor (const n of numeros()) process.stdout.write(n + ' ');\nconsole.log('');"
  },
  {
    nome: "try/catch/finally com erro customizado",
    codigo: "class EstoqueError extends Error { constructor(msg) { super(msg); this.name = 'EstoqueError'; } }\ntry { throw new EstoqueError('sem estoque'); } catch (e) { console.log(e.name + ': ' + e.message); } finally { console.log('fim'); }"
  },
  {
    nome: "map/filter/reduce",
    codigo: "const produtos = [{ preco: 29.9, estoque: 12 }, { preco: 59.9, estoque: 0 }];\nconst caros = produtos.filter((p) => p.preco > 30).map((p) => p.preco);\nconsole.log(caros);\nconsole.log(produtos.reduce((n, p) => n + p.estoque, 0));"
  },
  {
    nome: "setInterval e clearInterval",
    codigo: "let n = 0;\nconst id = setInterval(() => { n++; console.log('tique', n); if (n === 2) clearInterval(id); }, 100);"
  },
  {
    nome: "assert: passa e falha",
    codigo: "const assert = require('node:assert');\nassert.equal(2 + 2, 4);\ntry { assert.equal(1, 2); } catch (e) { console.log(e.name, e.code); }"
  },
  {
    nome: "require de módulo próprio",
    arquivos: { "/lib/formato.js": "module.exports = (n) => 'R$ ' + n.toFixed(2).replace('.', ',');\n" },
    codigo: "const formato = require('./lib/formato.js');\nconsole.log(formato(29.9));"
  },
  {
    nome: "require de JSON próprio",
    arquivos: { "/config.json": "{\"loja\":\"Loja da Ana\",\"aberta\":true}\n" },
    codigo: "const config = require('./config.json');\nconsole.log(config.loja, config.aberta);"
  },
  {
    nome: "http: servidor responde e fetch lê",
    codigo: "const http = require('node:http');\nconst servidor = http.createServer((req, res) => {\n  res.writeHead(200, { 'Content-Type': 'application/json' });\n  res.end(JSON.stringify({ rota: req.url, metodo: req.method }));\n});\nservidor.listen(3000);\n(async () => {\n  const r = await fetch('http://127.0.0.1:3000/produtos');\n  console.log(r.status);\n  console.log(await r.json());\n  servidor.close();\n})();"
  },
  {
    nome: "stream: createReadStream lê aos pedaços",
    codigo: "const fs = require('node:fs');\nconst s = fs.createReadStream('dados/produtos.json');\nlet bytes = 0;\ns.on('data', (b) => { bytes += b.length; });\ns.on('end', () => console.log('bytes', bytes > 0));"
  },
  {
    nome: "esm: import de módulo nativo",
    esm: true,
    codigo: "import { join } from 'node:path';\nimport fs from 'node:fs';\nconsole.log(join('a', 'b'));\nconsole.log(typeof fs.readFileSync);"
  }
];

function normalizar(txt, dir) {
  return String(txt)
    .replace(new RegExp(dir.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g"), "/home/ana/loja")
    .replace(/v\d+\.\d+\.\d+/g, "v20.11.1")
    .replace(/\b\d+\.\d+\.\d+-node\.\d+\b/g, "11.8.172.17-node.28")
    .replace(/at .*node:internal[^\n]*/g, "at node:internal")
    .replace(/\s+$/gm, "")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

async function rodarSimulado(caso) {
  const projeto = N.runtime ? null : null;
  const r = await N.rodar(caso.codigo, { modo: "js", arquivos: caso.arquivos || {} });
  return normalizar(r.saida, "/home/ana/loja");
}

function rodarReal(caso) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "oraculo-"));
  fs.mkdirSync(path.join(dir, "dados"), { recursive: true });
  fs.writeFileSync(path.join(dir, "dados/produtos.json"), fs.readFileSync(path.join(__dirname, "../.oraculo-produtos.json")));
  Object.keys(caso.arquivos || {}).forEach((rel) => {
    const alvo = path.join(dir, rel);
    fs.mkdirSync(path.dirname(alvo), { recursive: true });
    fs.writeFileSync(alvo, caso.arquivos[rel]);
  });
  const arquivo = path.join(dir, caso.esm ? "app.mjs" : "app.js");
  fs.writeFileSync(arquivo, caso.codigo);
  let saida = "";
  try {
    saida = execFileSync(process.execPath, [arquivo], {
      cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 8000,
      env: Object.assign({}, process.env, { HOME: "/home/ana", TZ: "America/Sao_Paulo", NODE_ENV: "development" })
    });
  } catch (e) {
    saida = String((e.stdout || "") + (e.stderr || ""));
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return normalizar(saida, dir);
}

(async () => {
  /* o projeto do laboratório tem dados/produtos.json: o oráculo usa o mesmo arquivo */
  const projeto = N.runtime ? null : null;
  const produtos = JSON.stringify([
    { id: 1, nome: "Caneca", preco: 29.9, estoque: 12 },
    { id: 2, nome: "Camiseta", preco: 59.9, estoque: 5 },
    { id: 3, nome: "Chaveiro", preco: 9.9, estoque: 40 }
  ], null, 2) + "\n";
  fs.writeFileSync(path.join(__dirname, "../.oraculo-produtos.json"), produtos);

  let falhas = 0;
  for (const caso of CASOS) {
    const sim = await rodarSimulado(caso);
    const real = rodarReal(caso);
    if (sim === real) {
      console.log("ok    " + caso.nome);
      continue;
    }
    falhas++;
    console.log("FALHA " + caso.nome);
    if (VERBOSO) {
      const a = sim.split("\n"), b = real.split("\n");
      const n = Math.max(a.length, b.length);
      for (let i = 0; i < n; i++) {
        if (a[i] === b[i]) continue;
        console.log("   linha " + (i + 1));
        console.log("   lab  : " + JSON.stringify(a[i] === undefined ? "" : a[i]));
        console.log("   node : " + JSON.stringify(b[i] === undefined ? "" : b[i]));
      }
    }
  }
  console.log("\noráculo: " + (CASOS.length - falhas) + "/" + CASOS.length + " casos iguais ao Node " + process.version);
  process.exit(falhas ? 1 : 0);
})();
