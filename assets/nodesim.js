/* =====================================================================
   nodesim.js — o motor do Guia Node.js (a parte de fora).

   O runtime (fs, path, http, console, Buffer, process) mora em
   assets/nodesim-runtime.js. Aqui ficam os três modos da caixa, o CLI do
   npm e do node, as metas e a interface.

   modo: "js"       — o texto é o arquivo app.js: executa e mostra a saída
         "terminal" — o texto é a sessão de shell: node, npm, ls, cat…
         "http"     — o texto é o servidor: mostra a requisição e a resposta
   ===================================================================== */
(function (raiz, fabrica) {
  var api = fabrica(raiz);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (raiz) raiz.NODESIM = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (raiz) {
  "use strict";

  var VERSAO = "1.0.0";
  var ehNode = typeof process !== "undefined" && !!(process.versions && process.versions.node);
  var R = null;
  var carregando = null;

  function carregarRuntime() {
    if (R) return Promise.resolve(R);
    if (carregando) return carregando;
    if (ehNode) {
      R = require("./nodesim-runtime.js");
      carregando = Promise.resolve(R);
      return carregando;
    }
    carregando = new Promise(function (ok, falha) {
      if (raiz.__NODESIM_RUNTIME) { R = raiz.__NODESIM_RUNTIME; ok(R); return; }
      var s = document.createElement("script");
      s.src = "assets/nodesim-runtime.js";
      s.onload = function () {
        if (!raiz.__NODESIM_RUNTIME) { falha(new Error("o runtime não se registrou")); return; }
        R = raiz.__NODESIM_RUNTIME;
        ok(R);
      };
      s.onerror = function () { falha(new Error("não consegui baixar assets/nodesim-runtime.js")); };
      document.head.appendChild(s);
    });
    return carregando;
  }

  var PACOTES = {
    picocolors: {
      versao: "1.0.0", arquivos: 4,
      codigo: "function criar(habilitado){var c={reset:'\\u001b[0m',bold:'\\u001b[1m',dim:'\\u001b[2m',red:'\\u001b[31m',green:'\\u001b[32m',yellow:'\\u001b[33m',blue:'\\u001b[34m',magenta:'\\u001b[35m',cyan:'\\u001b[36m',white:'\\u001b[37m'};var api={};Object.keys(c).forEach(function(k){api[k]=function(t){return habilitado?c[k]+t+c.reset:t;};});api.isColorSupported=habilitado;return api;}\nvar api=criar(false);api.createColors=criar;module.exports=api;api.default=api;\n"
    },
    ms: {
      versao: "2.1.3", arquivos: 3,
      codigo: "module.exports=function(ms){if(typeof ms==='number')return Math.round(ms);var m=String(ms).match(/^(-?\\d+(?:\\.\\d+)?) ?(ms|s|m|h|d|w|y)?$/);if(!m)return undefined;var n=Number(m[1]);var u={ms:1,s:1000,m:60000,h:3600000,d:86400000,w:604800000,y:31557600000}[m[2]||'ms'];return Math.round(n*u);};\n"
    }
  };

  /* ==================================================================
     1. modo terminal
     ================================================================== */
  async function rodarTerminal(texto, projeto) {
    var linhas = String(texto).split("\n");
    var saida = [];
    var erros = [];
    var codigo = 0;
    var CWD = R.CWD;

    function novoProc(argv) { return R.criarProcesso({ projeto: projeto, cwd: CWD, argv: argv, env: {} }); }

    for (var i = 0; i < linhas.length; i++) {
      var linha = linhas[i].trim();
      if (!linha || linha.charAt(0) === "#") continue;
      var heredoc = /^cat\s*>\s*(\S+)\s*<<-?\s*['"]?(\w+)['"]?$/.exec(linha);
      if (heredoc) {
        saida.push("$ " + linha);
        var delimitador = heredoc[2];
        var corpo = [];
        var j = i + 1;
        while (j < linhas.length && linhas[j].trim() !== delimitador) { corpo.push(linhas[j]); j++; }
        projeto.gravar(R.norm(heredoc[1], CWD), corpo.join("\n") + "\n");
        i = j;
        continue;
      }
      saida.push("$ " + linha);
      var palavras = quebrarComando(linha);
      var cmd = palavras[0];

      if (cmd === "node" || cmd === "/usr/bin/node") {
        var args = palavras.slice(1);
        if (args.indexOf("--version") > -1 || args.indexOf("-v") > -1) { saida.push(R.NODE); continue; }
        if (args.indexOf("--test") > -1) {
          var alvoTeste = args.filter(function (a) { return a.charAt(0) !== "-"; })[0];
          var arquivosTeste = [];
          if (alvoTeste) arquivosTeste = [R.norm(alvoTeste, CWD)];
          else {
            ["", "test/", "tests/"].forEach(function (pasta) {
              try {
                projeto.listar(R.norm(pasta || ".", CWD)).forEach(function (n) {
                  if (/\.test\.js$/.test(n)) arquivosTeste.push(R.norm((pasta || "") + n, CWD));
                });
              } catch (e) { /* pasta não existe */ }
            });
          }
          if (!arquivosTeste.length) { saida.push("Could not find any test files matching pattern: **/*.test.{js,mjs,cjs}"); codigo = 1; continue; }
          var passou = 0, falhou = 0, total = 0;
          for (var k = 0; k < arquivosTeste.length; k++) {
            total++;
            var pT = novoProc([arquivosTeste[k].split("/").pop()]);
            await pT.executarCodigo(projeto.lerTexto(arquivosTeste[k]), arquivosTeste[k], []);
            var eT = pT.estado();
            var nomeCurto = arquivosTeste[k].replace(CWD + "/", "");
            if (eT.codigo === 0) { passou++; saida.push("✔ " + nomeCurto + " (" + (1.2 + k * 0.3).toFixed(1) + "ms)"); }
            else {
              falhou++;
              saida.push("✖ " + nomeCurto + " (" + (1.2 + k * 0.3).toFixed(1) + "ms)");
              if (eT.erros.length) saida.push(String(eT.erros[0]).split("\n").slice(0, 3).join("\n"));
            }
          }
          saida.push("");
          saida.push("ℹ tests " + total);
          saida.push("ℹ suites 0");
          saida.push("ℹ pass " + passou);
          saida.push("ℹ fail " + falhou);
          saida.push("ℹ cancelled 0");
          saida.push("ℹ skipped 0");
          saida.push("ℹ todo 0");
          saida.push("ℹ duration_ms " + (34.8 + total * 6.2).toFixed(4));
          if (falhou) { codigo = 1; erros.push("ℹ fail " + falhou); }
          continue;
        }
        var temWatch = args.indexOf("--watch") > -1;
        var limpos = args.filter(function (a) { return a !== "--watch"; });
        var iEval = limpos.indexOf("-e") > -1 ? limpos.indexOf("-e") : limpos.indexOf("--eval");
        if (iEval > -1) {
          var codigoEval = limpos[iEval + 1] || "";
          var p = novoProc(["app.js"]);
          var r = await p.executarCodigo(codigoEval, CWD + "/app.js", []);
          var st = p.estado();
          if (st.saida) saida.push(st.saida.replace(/\n$/, ""));
          if (st.codigo) codigo = st.codigo;
          continue;
        }
        var arquivo = limpos.filter(function (a) { return a.charAt(0) !== "-"; })[0];
        if (!arquivo) { saida.push("Welcome to Node.js " + R.NODE.replace("v", "") + ".\nType \".help\" for more information.\n> "); continue; }
        var caminho = R.norm(arquivo, CWD);
        if (!projeto.existe(caminho)) {
          var msg = "node:internal/modules/cjs/loader:1147\n      throw err;\n      ^\n\nError: Cannot find module '" + caminho + "'\n    at Module._resolveFilename (node:internal/modules/cjs/loader:1144:15)\n    at Module._load (node:internal/modules/cjs/loader:990:27)\n    at Function.executeUserEntryPoint [as runMain] (node:internal/modules/run_main:171:12) {\n  code: 'MODULE_NOT_FOUND',\n  requireStack: []\n}\n\nNode.js " + R.NODE.replace("v", "");
          saida.push(msg);
          erros.push(msg);
          codigo = 1;
          continue;
        }
        var extra = limpos.slice(limpos.indexOf(arquivo) + 1);
        var proc = novoProc([arquivo].concat(extra));
        await proc.executarCodigo(projeto.lerTexto(caminho), caminho, extra);
        var estado = proc.estado();
        if (estado.saida) saida.push(estado.saida.replace(/\n$/, ""));
        if (estado.erros.length) erros = erros.concat(estado.erros);
        if (estado.codigo) codigo = estado.codigo;
        if (temWatch) saida.push("Completed running '" + arquivo + "'. Waiting for file changes before restarting...");
        continue;
      }

      if (cmd === "npm" || cmd === "npx") {
        var sub = palavras[1] || "";
        var resto = palavras.slice(2);
        if (cmd === "npx") {
          var alvo = palavras[1] || "";
          if (PACOTES[alvo]) saida.push("Need to install the following packages:\n  " + alvo + "@" + PACOTES[alvo].versao + "\nOk to proceed? (y) \n\n" + alvo + " executado.");
          else { saida.push("npm error could not determine executable to run"); erros.push("npx"); codigo = 1; }
          continue;
        }
        if (sub === "--version" || sub === "-v") { saida.push("10.2.4"); continue; }
        if (sub === "init") {
          projeto.gravar(CWD + "/package.json", JSON.stringify({
            name: "loja-da-ana", version: "1.0.0", main: "index.js",
            scripts: { test: "echo \"Error: no test specified\" && exit 1" },
            keywords: [], author: "", license: "ISC"
          }, null, 2) + "\n");
          saida.push("Wrote to " + CWD + "/package.json:\n\n{\n  \"name\": \"loja-da-ana\",\n  \"version\": \"1.0.0\",\n  \"main\": \"index.js\",\n  \"scripts\": {\n    \"test\": \"echo \\\"Error: no test specified\\\" && exit 1\"\n  },\n  \"keywords\": [],\n  \"author\": \"\",\n  \"license\": \"ISC\"\n}\n\nadded 1 package, and audited 2 packages in 512ms\n\nfound 0 vulnerabilities");
          continue;
        }
        if (sub === "install" || sub === "i" || sub === "add") {
          var lista = resto.filter(function (a) { return a.charAt(0) !== "-"; });
          if (!lista.length) { saida.push("up to date, audited 2 packages in 412ms\n\nfound 0 vulnerabilities"); continue; }
          var adicionados = 0;
          var falta = null;
          lista.forEach(function (pedido) {
            var base = pedido.split("@")[0];
            if (!PACOTES[base]) { falta = base; return; }
            var pasta = CWD + "/node_modules/" + base;
            projeto.criarDir(pasta);
            projeto.gravar(pasta + "/package.json", JSON.stringify({ name: base, version: PACOTES[base].versao, main: "index.js", license: "ISC" }, null, 2) + "\n");
            projeto.gravar(pasta + "/index.js", PACOTES[base].codigo);
            adicionados++;
          });
          if (falta) {
            var e404 = "npm error code E404\nnpm error 404 Not Found - GET https://registry.npmjs.org/" + falta + " - Not found\nnpm error 404\nnpm error 404  '" + falta + "@*' is not in this registry.";
            saida.push(e404);
            erros.push(e404);
            codigo = 1;
            continue;
          }
          var meta = JSON.parse(projeto.lerTexto(CWD + "/package.json"));
          meta.dependencies = meta.dependencies || {};
          lista.forEach(function (pedido) { meta.dependencies[pedido.split("@")[0]] = "^" + PACOTES[pedido.split("@")[0]].versao; });
          projeto.gravar(CWD + "/package.json", JSON.stringify(meta, null, 2) + "\n");
          saida.push("added " + adicionados + " package" + (adicionados === 1 ? "" : "s") + ", and audited " + (adicionados + 1) + " packages in 428ms\n\nfound 0 vulnerabilities");
          continue;
        }
        if (sub === "uninstall" || sub === "remove" || sub === "rm") {
          var nomes = resto.filter(function (a) { return a.charAt(0) !== "-"; });
          nomes.forEach(function (n) { try { projeto.fs.rmSync(CWD + "/node_modules/" + n, { recursive: true }); } catch (e) { /* já não existe */ } });
          var meta2 = JSON.parse(projeto.lerTexto(CWD + "/package.json"));
          nomes.forEach(function (n) { if (meta2.dependencies) delete meta2.dependencies[n]; });
          projeto.gravar(CWD + "/package.json", JSON.stringify(meta2, null, 2) + "\n");
          saida.push("removed " + nomes.length + " package" + (nomes.length === 1 ? "" : "s") + ", and audited 1 package in 231ms\n\nfound 0 vulnerabilities");
          continue;
        }
        if (sub === "run" || sub === "run-script" || sub === "start" || sub === "test") {
          var nome = (sub === "start" || sub === "test") ? sub : resto[0];
          var meta3 = JSON.parse(projeto.lerTexto(CWD + "/package.json"));
          var corpo = (meta3.scripts || {})[nome];
          if (!corpo) {
            var sem = "npm error Missing script: \"" + nome + "\"\nnpm error\nnpm error To see a list of scripts, run:\nnpm error   npm run";
            saida.push(sem);
            erros.push(sem);
            codigo = 1;
            continue;
          }
          saida.push("> " + nome + "\n> " + corpo + "\n");
          var partes = corpo.split(/\s+/);
          if (partes[0] === "node") {
            var arq = partes.filter(function (a) { return a.charAt(0) !== "-" && a !== "node"; })[0];
            if (arq && projeto.existe(R.norm(arq, CWD))) {
              var pS = novoProc([arq]);
              await pS.executarArquivo(R.norm(arq, CWD));
              var stS = pS.estado();
              if (stS.saida) saida.push(stS.saida.replace(/\n$/, ""));
              if (stS.erros.length) erros = erros.concat(stS.erros);
              if (stS.codigo) codigo = stS.codigo;
            }
          }
          continue;
        }
        if (sub === "ls" || sub === "list") {
          var meta4 = JSON.parse(projeto.lerTexto(CWD + "/package.json"));
          var deps = Object.keys(meta4.dependencies || {});
          var dev = Object.keys(meta4.devDependencies || {});
          var linhasLs = [meta4.name + "@" + meta4.version + " " + CWD]
            .concat(deps.map(function (d) { return "├── " + d + "@" + (PACOTES[d] ? PACOTES[d].versao : "?"); }))
            .concat(dev.map(function (d) { return "└── " + d + "@" + (PACOTES[d] ? PACOTES[d].versao : "?") + " (dev)"; }));
          saida.push(linhasLs.join("\n") + "\n");
          continue;
        }
        var ruim = "npm error Unknown command: \"" + sub + "\"";
        saida.push(ruim);
        erros.push(ruim);
        codigo = 1;
        continue;
      }

      if (cmd === "ls") {
        var alvo = palavras[1] ? R.norm(palavras[1], CWD) : CWD;
        try {
          var itens = projeto.listar(alvo).map(function (n) {
            var cheio = (alvo === "/" ? "" : alvo) + "/" + n;
            return projeto.fs.statSync(cheio).isDirectory() ? n + "/" : n;
          });
          saida.push(itens.join("  "));
        } catch (e) { saida.push("ls: cannot access '" + (palavras[1] || ".") + "': No such file or directory"); codigo = 1; }
        continue;
      }
      if (cmd === "cat") {
        try { saida.push(projeto.lerTexto(R.norm(palavras[1] || "", CWD)).replace(/\n$/, "")); }
        catch (e) { saida.push("cat: " + palavras[1] + ": No such file or directory"); codigo = 1; }
        continue;
      }
      if (cmd === "pwd") { saida.push(CWD); continue; }
      if (cmd === "cd") {
        var destino = palavras[1] ? R.norm(palavras[1], CWD) : "/home/ana";
        if (projeto.existe(destino) && projeto.fs.statSync(destino).isDirectory()) { CWD = destino; }
        else { saida.push("cd: " + (palavras[1] || "") + ": No such file or directory"); erros.push("cd"); codigo = 1; }
        continue;
      }
      if (cmd === "mkdir") { try { projeto.criarDir(R.norm(palavras[palavras.length - 1], CWD)); } catch (e) { saida.push("mkdir: erro"); codigo = 1; } continue; }
      if (cmd === "touch") { var alvoT = R.norm(palavras[1], CWD); if (!projeto.existe(alvoT)) projeto.gravar(alvoT, ""); continue; }
      if (cmd === "echo") { saida.push(palavras.slice(1).join(" ").replace(/^"(.*)"$/, "$1")); continue; }

      var naoExiste = cmd + ": command not found";
      saida.push(naoExiste);
      erros.push(naoExiste);
      codigo = 1;
    }
    return { saida: saida.join("\n"), erros: erros, codigo: codigo };
  }

  function quebrarComando(linha) {
    var partes = [];
    var atual = "";
    var aspas = null;
    for (var i = 0; i < linha.length; i++) {
      var c = linha.charAt(i);
      if (aspas) {
        if (c === aspas) { aspas = null; continue; }
        if (c === "\\" && i + 1 < linha.length) { atual += linha.charAt(++i); continue; }
        atual += c;
        continue;
      }
      if (c === '"' || c === "'") { aspas = c; continue; }
      if (/\s/.test(c)) { if (atual) { partes.push(atual); atual = ""; } continue; }
      atual += c;
    }
    if (atual) partes.push(atual);
    return partes;
  }

  /* ==================================================================
     2. modo http: a mensagem crua do servidor da Ana
     ================================================================== */
  async function rodarHttp(codigo, extras) {
    var projeto = R.criarProjeto();
    var proc = R.criarProcesso({ projeto: projeto, cwd: R.CWD, argv: ["servidor.js"], env: {} });
    var r = await proc.executarCodigo(codigo, R.CWD + "/servidor.js", []);
    if (!proc.servidores.length) {
      return {
        saida: (r.saida || "") + (r.erros || []).join("") + "\nerro: o código não abriu um servidor (falta http.createServer(...).listen(porta))",
        erros: [{ texto: "sem servidor" }], codigo: 1, status: 0
      };
    }
    var pedido = (extras && extras.pedido) || { method: "GET", url: "/", headers: { host: "loja.test" } };
    var resposta = await proc.despachar(Object.assign({ porta: proc.servidores[0].porta, host: "loja.test" }, pedido));
    var linhas = [];
    linhas.push(pedido.method + " " + pedido.url + " HTTP/1.1");
    linhas.push("Host: " + ((pedido.headers && pedido.headers.host) || "loja.test"));
    Object.keys(pedido.headers || {}).forEach(function (k) { if (k.toLowerCase() !== "host") linhas.push(k + ": " + pedido.headers[k]); });
    linhas.push("");
    linhas.push("HTTP/1.1 " + resposta.status + " " + resposta.statusText);
    Object.keys(resposta.headers).forEach(function (k) {
      if (k === "content-length") return;
      var nome = k.split("-").map(function (p) { return p.charAt(0).toUpperCase() + p.slice(1); }).join("-");
      linhas.push(nome + ": " + resposta.headers[k]);
    });
    linhas.push("Content-Length: " + resposta.headers["content-length"]);
    linhas.push("");
    if (resposta.corpo) linhas.push(resposta.corpo.replace(/\n$/, ""));
    return { saida: linhas.join("\n"), erros: [], codigo: 0, status: resposta.status };
  }

  /* ==================================================================
     3. API e metas
     ================================================================== */
  var procDaVez = null;
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("unhandledrejection", function (ev) {
      if (!procDaVez || !procDaVez.registrarRejeicao) return;
      ev.preventDefault();
      procDaVez.registrarRejeicao(ev.reason);
    });
  }

  /* No Node (CLI e testadores) a rejeição também é capturada aqui, para não derrubar o
   * processo nem imprimir o caminho da máquina: o recorte é o mesmo da página. */
  if (typeof process !== "undefined" && process.on) {
    process.on("unhandledRejection", function (motivo) {
      if (procDaVez && procDaVez.registrarRejeicao) procDaVez.registrarRejeicao(motivo);
    });
  }

  async function rodar(texto, extras) {
    var e = extras || {};
    await carregarRuntime();
    var modo = e.modo || "terminal";
    var corpo = String(texto == null ? "" : texto).replace(/\s+$/, "");
    var r;
    if (modo === "js") {
      var projeto = R.criarProjeto();
      Object.keys(e.arquivos || {}).forEach(function (rel) { projeto.gravar(R.norm(String(rel).replace(/^\/+/, ""), R.CWD), e.arquivos[rel]); });
      var proc = R.criarProcesso({ projeto: projeto, cwd: R.CWD, argv: ["app.js"], env: {} });
      procDaVez = proc;
      var res = await proc.executarCodigo(corpo, R.CWD + "/app.js", e.argv || []);
      procDaVez = null;
      r = { saida: res.saida, erros: res.erros.map(function (t) { return { texto: t }; }), codigo: res.codigo };
      if (r.saida && r.saida.slice(-1) !== "\n") r.saida += "\n";
    } else if (modo === "http") {
      r = await rodarHttp(corpo, e);
    } else {
      var t = await rodarTerminal(corpo, R.criarProjeto());
      r = { saida: t.saida, erros: (t.erros || []).map(function (x) { return typeof x === "string" ? { texto: x } : x; }), codigo: t.codigo };
      if (r.saida && r.saida.slice(-1) !== "\n") r.saida += "\n";
    }
    var final = { ok: true, motivo: "", saida: r.saida, erros: r.erros || [], codigo: r.codigo === undefined ? 0 : r.codigo, status: r.status };
    if (e.meta) {
      var m = avaliarMeta(e.meta, final);
      final.ok = m.ok;
      final.motivo = m.motivo;
      if (!m.ok) final.saida = "⨯ meta não cumprida: " + m.motivo + "\n" + final.saida;
    }
    return final;
  }

  /* metas: ok: · erro:<trecho> · texto:<trecho> · nao:<trecho> · codigo:<n> · status:<n> */
  function avaliarMeta(meta, resultado) {
    var partes = String(meta).split(";;").map(function (s) { return s.trim(); }).filter(Boolean);
    for (var i = 0; i < partes.length; i++) {
      var p = partes[i];
      var sep = p.indexOf(":");
      var tipo = sep === -1 ? "texto" : p.slice(0, sep).trim();
      var alvo = sep === -1 ? p : p.slice(sep + 1).trim();
      if (tipo === "ok") {
        if (resultado.erros && resultado.erros.length) return { ok: false, motivo: "ainda tem erro: " + String(resultado.erros[0].texto).split("\n")[0] };
        if (resultado.codigo && resultado.codigo !== 0) return { ok: false, motivo: "o programa saiu com código " + resultado.codigo };
      } else if (tipo === "erro") {
        var achou = (resultado.erros || []).some(function (e) { return String(e.texto).indexOf(alvo) !== -1; });
        if (!achou) return { ok: false, motivo: "o erro esperado não apareceu: «" + alvo + "»" };
      } else if (tipo === "texto") {
        if (resultado.saida.indexOf(alvo) === -1) return { ok: false, motivo: "não apareceu «" + alvo + "» na saída" };
      } else if (tipo === "nao") {
        if (resultado.saida.indexOf(alvo) !== -1) return { ok: false, motivo: "não devia aparecer «" + alvo + "»" };
      } else if (tipo === "codigo") {
        if (Number(resultado.codigo) !== Number(alvo)) return { ok: false, motivo: "o código de saída foi " + resultado.codigo + " (esperado " + alvo + ")" };
      } else if (tipo === "status") {
        if (Number(resultado.status) !== Number(alvo)) return { ok: false, motivo: "a resposta foi " + (resultado.status || "sem status") + " (esperado " + alvo + ")" };
      } else {
        return { ok: false, motivo: "meta desconhecida «" + tipo + "» (use ok, erro, texto, nao, codigo ou status)" };
      }
    }
    return { ok: true, motivo: "" };
  }

  /* ==================================================================
     4. interface das caixas
     ================================================================== */
  function montarCaixa(cx) {
    if (cx.getAttribute("data-montada")) return;
    cx.setAttribute("data-montada", "1");
    var editor = cx.querySelector("pre.net");
    var painel = cx.querySelector("pre.out");
    var solucao = cx.querySelector("pre.solucao");
    if (!editor || !painel) return;
    var fonte = editor.textContent.replace(/^\n/, "");
    var modo = cx.getAttribute("data-modo") || "terminal";

    var nome = document.createElement("p");
    nome.className = "try-nome";
    nome.textContent = modo === "js" ? "app.js · ana@notebook · node 20"
      : modo === "http" ? "servidor.js · ana@notebook · HTTP/1.1"
        : "ana@notebook: ~/loja";
    cx.insertBefore(nome, editor);

    editor.setAttribute("contenteditable", "true");
    editor.setAttribute("spellcheck", "false");
    editor.setAttribute("role", "textbox");
    editor.setAttribute("aria-label", modo === "terminal" ? "terminal do projeto" : "arquivo do projeto");
    editor.classList.add("try-editor");

    var barra = document.createElement("div");
    barra.className = "try-bar";
    var status = document.createElement("p");
    status.className = "try-status";
    status.setAttribute("aria-live", "polite");
    var seq = 0;

    function botao(rotulo, classe, acao) {
      var b = document.createElement("button");
      b.type = "button"; b.className = classe; b.textContent = rotulo;
      b.addEventListener("click", acao);
      return b;
    }
    function lerEditor() { return editor.textContent.replace(/^\n/, ""); }
    function escreverEditor(t) { editor.textContent = t; }

    async function rodarAgora() {
      var meu = ++seq;
      barra.classList.add("rodando");
      status.textContent = "rodando…";
      status.className = "try-status";
      try {
        var r = await rodar(lerEditor(), { modo: modo });
        if (meu !== seq) return;
        painel.textContent = "\n" + (r.saida || "") + "\n";
        status.textContent = r.erros && r.erros.length ? "saiu com erro" : "rodou";
        status.className = "try-status " + (r.erros && r.erros.length ? "falhou" : "ok");
      } catch (err) {
        if (meu !== seq) return;
        painel.textContent = "\n⨯ " + ((err && err.message) || err) + "\n";
        status.textContent = "erro";
        status.className = "try-status falhou";
      } finally {
        if (meu === seq) barra.classList.remove("rodando");
      }
    }

    async function verificar() {
      var meta = cx.getAttribute("data-goal") || "";
      if (!meta) { status.textContent = "esta caixa não tem meta"; return; }
      var meu = ++seq;
      try {
        var r = await rodar(lerEditor(), { modo: modo, meta: meta });
        if (meu !== seq) return;
        painel.textContent = "\n" + (r.saida || "") + "\n";
        status.textContent = r.ok ? "isso! missão cumprida" : "ainda não: " + (r.motivo || "a meta não foi cumprida");
        status.className = "try-status " + (r.ok ? "ok" : "falhou");
      } catch (err) {
        if (meu !== seq) return;
        status.textContent = "ainda não: " + ((err && err.message) || err);
        status.className = "try-status falhou";
      }
    }

    barra.appendChild(botao("Rodar", "try-rodar", rodarAgora));
    barra.appendChild(botao("Verificar", "try-verificar secondary", verificar));
    if (solucao) {
      barra.appendChild(botao("Ver solução", "try-solucao secondary", function () {
        escreverEditor(solucao.textContent.replace(/^\n/, ""));
        rodarAgora();
      }));
    }
    barra.appendChild(botao("Restaurar", "try-restaurar secondary", function () {
      escreverEditor(fonte);
      painel.textContent = "";
      status.textContent = "";
      status.className = "try-status";
    }));
    var versao = document.createElement("span");
    versao.className = "try-largura";
    versao.textContent = "node 20.11";
    barra.appendChild(versao);

    cx.insertBefore(barra, painel);
    cx.appendChild(status);
  }

  function iniciarUI() {
    document.querySelectorAll(".trynode").forEach(montarCaixa);
    raiz.__pgPronto = true;
    raiz.__pgDiag = function () {
      return { caixas: document.querySelectorAll(".trynode").length, versao: "nodesim " + VERSAO, node: false };
    };
  }

  var api = { rodar: rodar, avaliarMeta: avaliarMeta, versao: VERSAO, montarCaixa: montarCaixa, runtime: carregarRuntime };

  if (typeof document !== "undefined" && !ehNode) {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", iniciarUI);
    else iniciarUI();
  }
  return api;
});
