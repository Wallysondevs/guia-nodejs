/* =====================================================================
   nodesim-runtime.js — a biblioteca do Node dentro do navegador.

   Aqui mora o que o Guia Node.js chama de "o Node de mentira que não mente":
     · fs em memória com os erros e os códigos do Node (ENOENT, EISDIR…);
     · path, os, url, util, events, buffer, crypto, http, stream, timers/promises;
     · process com argv, env, cwd, exit e nextTick;
     · o console com o util.inspect do Node 20 (mesmo formato de objeto e array).

   O JavaScript que roda aqui é o de verdade: quem executa é o motor do
   navegador (V8). O relógio e o sorteio são fixos para a saída ser estável.

   Exporta __NODESIM_RUNTIME (navegador) e module.exports (Node).
   ===================================================================== */
(function (raiz, fabrica) {
  var api = fabrica(raiz);
  if (typeof module === "object" && module.exports) module.exports = api;
  if (raiz) raiz.__NODESIM_RUNTIME = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (raiz) {
  "use strict";

  var NODE = "v20.11.1";
  var CWD = "/home/ana/loja";
  var AGORA = 1732850000000; /* 2024-11-29T02:53:20.000Z */

  /* ============================== inspect ============================== */
  function ehErro(v) {
    return v instanceof Error || (v && typeof v === "object" && typeof v.message === "string" && typeof v.stack === "string");
  }
  function aspas(s) {
    var t = String(s).replace(/\\/g, "\\\\").replace(/'/g, "\\'").replace(/\n/g, "\\n").replace(/\t/g, "\\t").replace(/\r/g, "\\r");
    return "'" + t + "'";
  }
  function nomeDeFuncao(f) {
    var n = f && f.name;
    if (!n) return "[Function (anonymous)]";
    var tipo = "Function";
    try {
      var src = Function.prototype.toString.call(f);
      if (/^class[\s{]/.test(src)) return "[class " + n + "]";
      if (/^async/.test(src)) tipo = "AsyncFunction";
      else if (/^function\*/.test(src) || /^async function\*/.test(src)) tipo = "GeneratorFunction";
    } catch (e) { /* proxy */ }
    return "[" + tipo + ": " + n + "]";
  }
  function chaveValida(k) { return /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k); }

  function inspecionar(valor, opcoes) {
    var o = opcoes || {};
    var profundidade = o.profundidade === undefined ? 2 : o.profundidade;
    var visto = [];

    function emBloco(itens, abre, fecha, nivel) {
      if (!itens.length) return abre + fecha;
      var curto = abre + " " + itens.join(", ") + " " + fecha;
      if (curto.length + nivel * 2 <= 80 && curto.indexOf("\n") === -1) return curto;
      var pad = new Array((nivel + 1) * 2 + 1).join(" ");
      var padFim = new Array(nivel * 2 + 1).join(" ");
      return abre + "\n" + pad + itens.join(",\n" + pad) + "\n" + padFim + fecha;
    }

    function andar(v, nivel) {
      if (nivel > profundidade) return Array.isArray(v) ? "[Array]" : "[Object]";
      if (v === null) return "null";
      var t = typeof v;
      if (t === "undefined") return "undefined";
      if (t === "string") return aspas(v);
      if (t === "number") return Object.is(v, -0) ? "-0" : String(v);
      if (t === "bigint") return String(v) + "n";
      if (t === "boolean") return String(v);
      if (t === "symbol") return String(v);
      if (t === "function") return nomeDeFuncao(v);
      for (var i = 0; i < visto.length; i++) if (visto[i] === v) return "[Circular *1]";
      if (v instanceof raiz.Date) {
        try { return isNaN(v.getTime()) ? "Invalid Date" : v.toISOString(); } catch (e) { return "Invalid Date"; }
      }
      if (v instanceof raiz.RegExp) return String(v);
      /* O estado da promessa o navegador não entrega; o Node imprime "Promise { <pending> }"
       * e é isso que o leitor vê quando esquece o await. */
      if (Object.prototype.toString.call(v) === "[object Promise]") return "Promise { <pending> }";
      if (ehBuffer(v)) return "<Buffer " + Array.prototype.map.call(v._u, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(" ") + ">";
      if (Array.isArray(v)) {
        if (!v.length) return "[]";
        visto.push(v);
        var itensArr = v.map(function (x) { return andar(x, nivel + 1); });
        visto.pop();
        return emBloco(itensArr, "[", "]", nivel);
      }
      if (v instanceof raiz.Map) {
        var entradas = Array.from(v.entries()).map(function (e) { return andar(e[0], nivel + 1) + " => " + andar(e[1], nivel + 1); });
        return "Map(" + v.size + ") " + emBloco(entradas, "{", "}", nivel);
      }
      if (v instanceof raiz.Set) {
        var vals = Array.from(v.values()).map(function (x) { return andar(x, nivel + 1); });
        return "Set(" + v.size + ") " + emBloco(vals, "{", "}", nivel);
      }
      if (raiz.ArrayBuffer && ArrayBuffer.isView(v) && !ehBuffer(v)) {
        var nome = (v.constructor && v.constructor.name) || "TypedArray";
        return nome + "(" + v.length + ") [ " + Array.prototype.join.call(v, ", ") + " ]";
      }
      if (ehErro(v)) return String(v.name || "Error") + ": " + String(v.message || "");
      var chaves;
      try { chaves = Object.keys(v); } catch (e) { chaves = []; }
      var nomeClasse = "";
      var proto = Object.getPrototypeOf(v);
      if (proto && proto !== Object.prototype && proto.constructor && proto.constructor.name &&
          !/^(Object|Array|Map|Set)$/.test(proto.constructor.name)) nomeClasse = proto.constructor.name + " ";
      if (!chaves.length) return nomeClasse ? nomeClasse + "{}" : "{}";
      visto.push(v);
      var itens = chaves.map(function (k) {
        var rotulo = chaveValida(k) ? k : aspas(k);
        var txt;
        try { txt = andar(v[k], nivel + 1); } catch (e) { txt = "[Getter]"; }
        return rotulo + ": " + txt;
      });
      visto.pop();
      return nomeClasse + emBloco(itens, "{", "}", nivel);
    }
    return andar(valor, 0);
  }

  function formatar(args) {
    args = Array.prototype.slice.call(args);
    if (!args.length) return "";
    var primeiro = args[0];
    if (typeof primeiro === "string" && /%[sdifjoO%]/.test(primeiro)) {
      var i = 1;
      var txt = primeiro.replace(/%([sdifjoO%])/g, function (m, marca) {
        if (marca === "%") return "%";
        if (i >= args.length) return m;
        var a = args[i++];
        if (marca === "s") return typeof a === "string" ? a : inspecionar(a);
        if (marca === "d") return typeof a === "object" ? "NaN" : String(Number(a));
        if (marca === "i") return String(parseInt(a, 10));
        if (marca === "f") return String(parseFloat(a));
        if (marca === "j") { try { return JSON.stringify(a); } catch (e) { return "[Circular]"; } }
        return inspecionar(a);
      });
      var resto = args.slice(i).map(function (a) { return typeof a === "string" ? a : inspecionar(a); });
      return [txt].concat(resto).join(" ");
    }
    return Array.prototype.map.call(args, function (a) { return typeof a === "string" ? a : inspecionar(a); }).join(" ");
  }

  function tabela(dados, colunas) {
    var linhas = [];
    if (Array.isArray(dados)) {
      dados.forEach(function (v, i) {
        var o = { "(index)": i };
        if (v && typeof v === "object") Object.keys(v).forEach(function (k) { o[k] = v[k]; }); else o.Value = v;
        linhas.push(o);
      });
    } else if (dados && typeof dados === "object") {
      Object.keys(dados).forEach(function (k) {
        var o = { "(index)": k };
        if (dados[k] && typeof dados[k] === "object") Object.keys(dados[k]).forEach(function (c) { o[c] = dados[k][c]; }); else o.Value = dados[k];
        linhas.push(o);
      });
    }
    if (!linhas.length) return "";
    var cols = colunas && colunas.length ? colunas : Object.keys(linhas[0]);
    var celulas = linhas.map(function (l) {
      return cols.map(function (c) {
        var v = l[c];
        if (v === undefined) return "";
        if (typeof v === "string") return aspas(v);
        if (typeof v === "object" && v !== null) return inspecionar(v);
        return String(v);
      });
    });
    var larguras = cols.map(function (c, i) {
      return Math.max(c.length, Math.max.apply(null, celulas.map(function (r) { return r[i].length; })));
    });
    function linha(vals) {
      return "│ " + vals.map(function (v, i) { return v + new Array(larguras[i] - v.length + 1).join(" "); }).join(" │ ") + " │";
    }
    function sep(e, m, d) { return e + larguras.map(function (w) { return new Array(w + 3).join("─"); }).join(m) + d; }
    var out = [sep("┌", "┬", "┐"), linha(cols), sep("├", "┼", "┤")];
    celulas.forEach(function (r) { out.push(linha(r)); });
    out.push(sep("└", "┴", "┘"));
    return out.join("\n");
  }

  /* =============================== Buffer =============================== */
  function paraBytes(s, enc) {
    s = String(s);
    if (enc === "hex") {
      var limpo = s.replace(/[^0-9a-f]/gi, "");
      var out = new Uint8Array(Math.floor(limpo.length / 2));
      for (var i = 0; i < out.length; i++) out[i] = parseInt(limpo.substr(i * 2, 2), 16);
      return out;
    }
    if (enc === "base64") {
      var bin = typeof atob === "function" ? atob(s) : "";
      var o = new Uint8Array(bin.length);
      for (var j = 0; j < bin.length; j++) o[j] = bin.charCodeAt(j);
      return o;
    }
    if (enc === "latin1" || enc === "binary") {
      var l = new Uint8Array(s.length);
      for (var k = 0; k < s.length; k++) l[k] = s.charCodeAt(k) & 255;
      return l;
    }
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s);
    var u = new Uint8Array(s.length);
    for (var m = 0; m < s.length; m++) u[m] = s.charCodeAt(m) & 255;
    return u;
  }
  function deBytes(u, enc) {
    if (enc === "hex") return Array.prototype.map.call(u, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    if (enc === "base64") {
      var s = "";
      for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
      return typeof btoa === "function" ? btoa(s) : "";
    }
    if (enc === "latin1" || enc === "binary") {
      var l = "";
      for (var j = 0; j < u.length; j++) l += String.fromCharCode(u[j]);
      return l;
    }
    if (typeof TextDecoder !== "undefined") return new TextDecoder("utf-8").decode(u);
    return Array.prototype.map.call(u, function (b) { return String.fromCharCode(b); }).join("");
  }

  function B(dados) {
    var u;
    if (typeof dados === "number") u = new Uint8Array(dados);
    else if (Array.isArray(dados)) u = new Uint8Array(dados);
    else if (typeof dados === "string") u = paraBytes(dados, "utf8");
    else if (dados instanceof Uint8Array) u = new Uint8Array(dados);
    else if (dados instanceof ArrayBuffer) u = new Uint8Array(dados);
    else u = new Uint8Array(0);
    var b = Object.create(B.prototype);
    b._u = u;
    return b;
  }
  Object.defineProperty(B.prototype, "length", { get: function () { return this._u.length; } });
  B.prototype.toString = function (enc, ini, fim) {
    return deBytes(this._u.subarray(ini || 0, fim === undefined ? this._u.length : fim), enc || "utf8");
  };
  B.prototype.toJSON = function () { return { type: "Buffer", data: Array.prototype.slice.call(this._u) }; };
  B.prototype.equals = function (outro) {
    if (this._u.length !== outro._u.length) return false;
    for (var i = 0; i < this._u.length; i++) if (this._u[i] !== outro._u[i]) return false;
    return true;
  };
  B.prototype.subarray = function (i, f) { var b = Object.create(B.prototype); b._u = this._u.subarray(i, f); return b; };
  B.prototype.slice = B.prototype.subarray;
  B.prototype.write = function (s, ini) {
    var bytes = paraBytes(s, "utf8");
    var i = ini || 0;
    for (var k = 0; k < bytes.length && i + k < this._u.length; k++) this._u[i + k] = bytes[k];
    return bytes.length;
  };
  B.prototype[Symbol.iterator] = function () { return this._u[Symbol.iterator](); };
  B.from = function (v, enc) {
    if (typeof v === "string") { var b = Object.create(B.prototype); b._u = paraBytes(v, enc || "utf8"); return b; }
    if (v instanceof B) { var c = Object.create(B.prototype); c._u = new Uint8Array(v._u); return c; }
    var d = Object.create(B.prototype); d._u = new Uint8Array(v); return d;
  };
  B.alloc = function (n, valor) {
    var b = Object.create(B.prototype); b._u = new Uint8Array(n);
    if (valor !== undefined) b._u.fill(typeof valor === "string" ? valor.charCodeAt(0) : valor);
    return b;
  };
  B.allocUnsafe = B.alloc;
  B.concat = function (lista, total) {
    var tam = total === undefined ? lista.reduce(function (n, b) { return n + b._u.length; }, 0) : total;
    var out = new Uint8Array(tam); var pos = 0;
    lista.forEach(function (b) { out.set(b._u, pos); pos += b._u.length; });
    var r = Object.create(B.prototype); r._u = out; return r;
  };
  B.isBuffer = function (v) { return v instanceof B; };
  B.byteLength = function (s, enc) { return typeof s === "string" ? paraBytes(s, enc || "utf8").length : s.length; };
  function ehBuffer(v) { return v instanceof B; }

  /* ================================ FS ================================ */
  function erroNode(code, syscall, caminho) {
    var mensagens = {
      ENOENT: "no such file or directory",
      EISDIR: "illegal operation on a directory",
      ENOTDIR: "not a directory",
      EEXIST: "file already exists",
      ENOTEMPTY: "directory not empty",
      EACCES: "permission denied",
      EINVAL: "invalid argument"
    };
    /* EISDIR vem do `read` num descritor de diretório: o Node não põe o caminho na mensagem
     * ("EISDIR: illegal operation on a directory, read"). Nos outros erros ele põe. */
    var e = new Error(code + ": " + mensagens[code] + ", " + syscall +
      (code === "EISDIR" ? "" : " '" + caminho + "'"));
    e.code = code;
    e.errno = code === "ENOENT" ? -2 : code === "EEXIST" ? -17 : code === "EISDIR" ? -21 : code === "ENOTDIR" ? -20 : code === "ENOTEMPTY" ? -39 : code === "EACCES" ? -13 : -22;
    e.syscall = syscall;
    e.path = caminho;
    return e;
  }

  function norm(p, cwd) {
    p = String(p);
    if (!p) return cwd;
    if (p.charAt(0) !== "/") p = cwd + "/" + p;
    var pilha = [];
    p.split("/").forEach(function (x) {
      if (!x || x === ".") return;
      if (x === "..") pilha.pop();
      else pilha.push(x);
    });
    return "/" + pilha.join("/");
  }

  function promessa(fn) {
    return function () {
      var args = arguments;
      return new Promise(function (ok, falha) {
        try { var r = fn.apply(null, args); queueMicrotask(function () { ok(r); }); }
        catch (e) { queueMicrotask(function () { falha(e); }); }
      });
    };
  }
  /* O `fs` com callback cobra o callback: sem ele o Node lança ERR_INVALID_ARG_TYPE na hora.
   * Sem essa checagem, o motor chamava `cb(null, …)` e estourava depois, num microtask. */
  function exigirCallback(cb) {
    if (typeof cb === "function") return;
    var e = new TypeError('The "cb" argument must be of type function. Received ' + (cb === undefined ? "undefined" : typeof cb));
    e.code = "ERR_INVALID_ARG_TYPE";
    throw e;
  }
  function tentar(acao, cb) {
    exigirCallback(cb);
    try { acao(); } catch (e) { queueMicrotask(function () { cb(e); }); }
  }

  function criarEventEmitter() {
    function Emissor() { this._ev = {}; }
    Emissor.prototype.on = function (nome, fn) { (this._ev[nome] = this._ev[nome] || []).push(fn); return this; };
    Emissor.prototype.addListener = Emissor.prototype.on;
    Emissor.prototype.once = function (nome, fn) {
      var alvo = this;
      function uma() { alvo.off(nome, uma); fn.apply(null, arguments); }
      return this.on(nome, uma);
    };
    Emissor.prototype.off = function (nome, fn) { var l = this._ev[nome] || []; this._ev[nome] = l.filter(function (f) { return f !== fn; }); return this; };
    Emissor.prototype.removeListener = Emissor.prototype.off;
    Emissor.prototype.emit = function (nome) {
      var args = Array.prototype.slice.call(arguments, 1);
      var l = (this._ev[nome] || []).slice();
      if (!l.length && nome === "error") throw args[0] instanceof Error ? args[0] : new Error(String(args[0]));
      l.forEach(function (f) { f.apply(null, args); });
      return l.length > 0;
    };
    Emissor.prototype.listenerCount = function (nome) { return (this._ev[nome] || []).length; };
    return Emissor;
  }
  var EventEmitter = criarEventEmitter();

  function criarStreamLeitura(buffer) {
    var s = new EventEmitter();
    var pos = 0;
    var pedaco = 64 * 1024;
    s.readable = true;
    s.read = function () {
      queueMicrotask(function () {
        if (pos < buffer.length) {
          var fim = Math.min(pos + pedaco, buffer.length);
          s.emit("data", buffer.subarray(pos, fim));
          pos = fim;
          s.read();
        } else {
          s.emit("end");
          s.emit("close");
        }
      });
    };
    s.pipe = function (destino) {
      s.on("data", function (b) { if (destino.write) destino.write(b); });
      s.on("end", function () { if (destino.end) destino.end(); });
      return destino;
    };
    s.setEncoding = function () { return s; };
    if (!s._esperando) queueMicrotask(s.read);
    return s;
  }

  function criarStreamEscrita(aoFechar) {
    var s = new EventEmitter();
    var pedacos = [];
    s.write = function (b) { pedacos.push(B.from(typeof b === "string" ? b : b)); return true; };
    s.end = function (b) {
      if (b) s.write(b);
      aoFechar(B.concat(pedacos));
      queueMicrotask(function () { s.emit("finish"); s.emit("close"); });
    };
    s.pipe = function (origem) { origem.pipe(s); return origem; };
    return s;
  }

  function novoFS() {
    var nos = new Map();
    function criarDir(p) {
      var atual = "";
      p.split("/").filter(Boolean).forEach(function (parte) {
        atual += "/" + parte;
        if (!nos.has(atual)) nos.set(atual, { tipo: "dir", mtime: AGORA, modo: 0o755 });
      });
    }
    function gravar(p, conteudo) {
      var pai = p.replace(/\/[^/]*$/, "") || "/";
      criarDir(pai);
      nos.set(p, { tipo: "arq", conteudo: ehBuffer(conteudo) || conteudo instanceof Uint8Array ? B.from(conteudo) : B.from(String(conteudo)), mtime: AGORA, modo: 0o644 });
    }
    function dadosDiretos(p, original) {
      var no = nos.get(p);
      if (!no) throw erroNode("ENOENT", "open", original || p);
      if (no.tipo === "dir") throw erroNode("EISDIR", "read", original || p);
      return no.conteudo;
    }
    function ehDir(p) { var no = nos.get(p); return !!no && no.tipo === "dir"; }
    function existe(p) { return nos.has(p); }
    function listar(p) {
      if (!nos.has(p)) throw erroNode("ENOENT", "scandir", p);
      if (!ehDir(p)) throw erroNode("ENOTDIR", "scandir", p);
      var base = p === "/" ? "" : p;
      var nomes = [];
      nos.forEach(function (_, chave) {
        if (chave === p || chave.indexOf(base + "/") !== 0) return;
        var resto = chave.slice(base.length + 1);
        if (resto && resto.indexOf("/") === -1) nomes.push(resto);
      });
      return nomes.sort();
    }
    function apagar(p, recursivo) {
      if (!nos.has(p)) throw erroNode("ENOENT", "rm", p);
      if (ehDir(p)) {
        var filhos = Array.from(nos.keys()).filter(function (k) { return k.indexOf(p + "/") === 0; });
        if (filhos.length && !recursivo) throw erroNode("ENOTEMPTY", "rm", p);
        nos.delete(p);
        filhos.forEach(function (f) { nos.delete(f); });
      } else nos.delete(p);
    }

    var fs = {
      readFileSync: function (p, opcoes) {
        var enc = typeof opcoes === "string" ? opcoes : (opcoes && opcoes.encoding);
        var b = dadosDiretos(norm(p, CWD), String(p));
        return enc ? b.toString(enc) : b;
      },
      writeFileSync: function (p, conteudo, opcoes) {
        var alvo = norm(p, CWD);
        if (ehDir(alvo)) throw erroNode("EISDIR", "open", alvo);
        var flag = typeof opcoes === "string" ? opcoes : (opcoes && opcoes.flag) || "w";
        /* A pasta tem de existir: o Node não cria diretório no meio do caminho (dá ENOENT).
         * E as flags que o guia ensina precisam valer: w (padrão), a, wx, ax. */
        var pai = alvo.replace(/\/[^/]*$/, "") || "/";
        if (pai !== alvo && !ehDir(pai)) throw erroNode("ENOENT", "open", alvo);
        if ((flag === "wx" || flag === "ax") && existe(alvo)) throw erroNode("EEXIST", "open", alvo);
        if (flag === "a" || flag === "ax") {
          var atual = existe(alvo) ? dadosDiretos(alvo) : B.from("");
          gravar(alvo, B.concat([atual, B.from(String(conteudo))]));
        } else gravar(alvo, typeof conteudo === "string" ? conteudo : B.from(conteudo));
      },
      appendFileSync: function (p, conteudo) {
        var alvo = norm(p, CWD);
        var atual = existe(alvo) ? dadosDiretos(alvo) : B.from("");
        gravar(alvo, B.concat([atual, B.from(String(conteudo))]));
      },
      existsSync: function (p) { try { return existe(norm(p, CWD)); } catch (e) { return false; } },
      mkdirSync: function (p, opcoes) {
        var alvo = norm(p, CWD);
        if (existe(alvo)) {
          if (opcoes && opcoes.recursive) return undefined;
          throw erroNode("EEXIST", "mkdir", alvo);
        }
        if (opcoes && opcoes.recursive) { criarDir(alvo); return undefined; }
        var pai = alvo.replace(/\/[^/]*$/, "") || "/";
        if (!existe(pai)) throw erroNode("ENOENT", "mkdir", alvo);
        nos.set(alvo, { tipo: "dir", mtime: AGORA, modo: 0o755 });
      },
      readdirSync: function (p, opcoes) {
        var alvo = norm(p, CWD);
        var nomes = listar(alvo);
        if (typeof opcoes === "object" && opcoes && opcoes.withFileTypes) {
          return nomes.map(function (n) {
            var cheio = (alvo === "/" ? "" : alvo) + "/" + n;
            return { name: n, isDirectory: function () { return ehDir(cheio); }, isFile: function () { return !ehDir(cheio); } };
          });
        }
        return nomes;
      },
      statSync: function (p) {
        var alvo = norm(p, CWD);
        var no = nos.get(alvo);
        if (!no) throw erroNode("ENOENT", "stat", alvo);
        return {
          isDirectory: function () { return no.tipo === "dir"; },
          isFile: function () { return no.tipo === "arq"; },
          size: no.tipo === "arq" ? no.conteudo.length : 4096,
          mode: no.modo,
          mtime: new Date(no.mtime),
          mtimeMs: no.mtime
        };
      },
      rmSync: function (p, opcoes) {
        var alvo = norm(p, CWD);
        if (!existe(alvo) && opcoes && opcoes.force) return undefined;
        apagar(alvo, !!(opcoes && opcoes.recursive));
      },
      unlinkSync: function (p) {
        var alvo = norm(p, CWD);
        if (!existe(alvo)) throw erroNode("ENOENT", "unlink", alvo);
        if (ehDir(alvo)) throw erroNode("EISDIR", "unlink", alvo);
        nos.delete(alvo);
      },
      renameSync: function (de, para) {
        var a = norm(de, CWD), b = norm(para, CWD);
        if (!existe(a)) throw erroNode("ENOENT", "rename", a);
        var conteudo = ehDir(a) ? null : dadosDiretos(a);
        apagar(a, true);
        if (conteudo === null) criarDir(b); else gravar(b, conteudo);
      },
      copyFileSync: function (de, para) { gravar(norm(para, CWD), dadosDiretos(norm(de, CWD))); },
      createReadStream: function (p) { return criarStreamLeitura(dadosDiretos(norm(p, CWD))); },
      createWriteStream: function (p) {
        var alvo = norm(p, CWD);
        return criarStreamEscrita(function (total) { gravar(alvo, total); });
      }
    };
    fs.readFile = function (p, opcoes, cb) { if (typeof opcoes === "function") { cb = opcoes; opcoes = undefined; } tentar(function () { cb(null, fs.readFileSync(p, opcoes)); }, cb); };
    fs.writeFile = function (p, c, opcoes, cb) { if (typeof opcoes === "function") { cb = opcoes; opcoes = undefined; } tentar(function () { fs.writeFileSync(p, c, opcoes); cb(null); }, cb); };
    fs.appendFile = function (p, c, cb) { tentar(function () { fs.appendFileSync(p, c); cb(null); }, cb); };
    fs.mkdir = function (p, opcoes, cb) { if (typeof opcoes === "function") { cb = opcoes; opcoes = undefined; } tentar(function () { fs.mkdirSync(p, opcoes); cb(null); }, cb); };
    fs.readdir = function (p, opcoes, cb) { if (typeof opcoes === "function") { cb = opcoes; opcoes = undefined; } tentar(function () { cb(null, fs.readdirSync(p, opcoes)); }, cb); };
    fs.stat = function (p, cb) { tentar(function () { cb(null, fs.statSync(p)); }, cb); };
    fs.rm = function (p, opcoes, cb) { if (typeof opcoes === "function") { cb = opcoes; opcoes = undefined; } tentar(function () { fs.rmSync(p, opcoes); cb(null); }, cb); };
    fs.promises = {
      readFile: promessa(function (p, o) { return fs.readFileSync(p, o); }),
      writeFile: promessa(function (p, c, o) { return fs.writeFileSync(p, c, o); }),
      appendFile: promessa(function (p, c) { return fs.appendFileSync(p, c); }),
      mkdir: promessa(function (p, o) { return fs.mkdirSync(p, o); }),
      readdir: promessa(function (p, o) { return fs.readdirSync(p, o); }),
      stat: promessa(function (p) { return fs.statSync(p); }),
      rm: promessa(function (p, o) { return fs.rmSync(p, o); }),
      unlink: promessa(function (p) { return fs.unlinkSync(p); }),
      copyFile: promessa(function (a, b) { return fs.copyFileSync(a, b); })
    };

    return {
      fs: fs, gravar: gravar, criarDir: criarDir,
      ler: function (p) { return dadosDiretos(norm(p, CWD)); },
      lerTexto: function (p) { return dadosDiretos(norm(p, CWD)).toString("utf8"); },
      existe: function (p) { return existe(norm(p, CWD)); },
      listar: function (p) { return listar(norm(p, CWD)); },
      semear: function (mapa) {
        Object.keys(mapa).forEach(function (chave) {
          var valor = mapa[chave];
          if (typeof valor === "string" && valor !== "") gravar(chave, valor);
          else criarDir(chave);
        });
      },
      nos: nos
    };
  }

  /* ============================== processo ============================== */
  function simplesHash(t) {
    var h = 5381;
    for (var i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
    return ("00000000" + h.toString(16)).slice(-8).repeat(8);
  }
  function sha256(t) {
    function rr(x, n) { return (x >>> n) | (x << (32 - n)); }
    var K = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
    var H = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
    var bytes = [];
    for (var i = 0; i < t.length; i++) bytes.push(t.charCodeAt(i) & 255);
    var bits = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (var k = 7; k >= 0; k--) bytes.push((bits / Math.pow(2, k * 8)) & 255);
    for (var b0 = 0; b0 < bytes.length; b0 += 64) {
      var w = new Array(64);
      for (var w1 = 0; w1 < 16; w1++) w[w1] = (bytes[b0 + w1 * 4] << 24) | (bytes[b0 + w1 * 4 + 1] << 16) | (bytes[b0 + w1 * 4 + 2] << 8) | bytes[b0 + w1 * 4 + 3];
      for (var w2 = 16; w2 < 64; w2++) {
        var s0 = rr(w[w2 - 15], 7) ^ rr(w[w2 - 15], 18) ^ (w[w2 - 15] >>> 3);
        var s1 = rr(w[w2 - 2], 17) ^ rr(w[w2 - 2], 19) ^ (w[w2 - 2] >>> 10);
        w[w2] = (w[w2 - 16] + s0 + w[w2 - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (var m = 0; m < 64; m++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[m] + w[m]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
    }
    return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
  }

  /* ESM didático: transforma import/export no CommonJS equivalente antes de compilar.
     Cobre as formas que o guia usa (default, nomeado, namespace, side effect, export
     const/let/var/function/class, export default e export { a, b as c }). */
  function paraCJS(src) {
    var codigo = String(src);
    if (!/^\s*(import|export)\b/m.test(codigo)) return { codigo: codigo, esm: false };
    var exportados = [];
    var padrao = [];

    codigo = codigo
      .replace(/^\s*import\s+([\w$]+)\s*,\s*\{([^}]*)\}\s*from\s*(['"][^'"]+['"]);?/gm, function (m, def, nomes, de) {
        return "const __m" + (padrao.length) + " = require(" + de + "); const " + def + " = __m" + (padrao.push(1) - 1) + ".default !== undefined ? __m" + (padrao.length - 1) + ".default : __m" + (padrao.length - 1) + "; const {" + nomes + "} = __m" + (padrao.length - 1) + ";";
      })
      .replace(/^\s*import\s*\{([^}]*)\}\s*from\s*(['"][^'"]+['"]);?/gm, function (m, nomes, de) {
        return "const {" + nomes + "} = require(" + de + ");";
      })
      .replace(/^\s*import\s+([\w$]+)\s+from\s*(['"][^'"]+['"]);?/gm, function (m, def, de) {
        return "const __m" + (padrao.push(1) - 1) + " = require(" + de + "); const " + def + " = __m" + (padrao.length - 1) + ".default !== undefined ? __m" + (padrao.length - 1) + ".default : __m" + (padrao.length - 1) + ";";
      })
      .replace(/^\s*import\s*\*\s*as\s+([\w$]+)\s+from\s*(['"][^'"]+['"]);?/gm, function (m, ns, de) {
        return "const " + ns + " = require(" + de + ");";
      })
      .replace(/^\s*import\s*(['"][^'"]+['"]);?/gm, function (m, de) { return "require(" + de + ");"; });

    codigo = codigo.replace(/^\s*export\s+default\s+(async\s+)?function\s*([\w$]*)/gm, function (m, assinc, nome) {
      exportados.push("default");
      return (assinc || "") + "function " + (nome || "__padrao") + (nome ? "" : " ");
    });
    if (/export\s+default\s+(async\s+)?function\s*\n/.test(codigo) === false && /__padrao\b/.test(codigo)) {
      codigo = codigo.replace(/__padrao\s*\(/g, "__padrao(");
    }
    codigo = codigo.replace(/^\s*export\s+default\s+(async\s+)?function\b/gm, function (m, a) { exportados.push("default"); return (a || "") + "function __padrao"; });
    codigo = codigo.replace(/^\s*export\s+default\s+class\s*([\w$]*)/gm, function (m, nome) {
      exportados.push("default");
      var n = nome || "__Padrao";
      padrao.push("classe:" + n);
      return "class " + n;
    });
    codigo = codigo.replace(/^\s*export\s+default\s+([^;\n]+);?/gm, function (m, valor) {
      exportados.push("default");
      return "const __padrao = " + valor.trim().replace(/;$/, "") + ";";
    });
    codigo = codigo.replace(/^\s*export\s+(const|let|var)\s+([\w$]+)/gm, function (m, tipo, nome) {
      exportados.push(nome);
      return tipo + " " + nome;
    });
    codigo = codigo.replace(/^\s*export\s+(async\s+)?function\s*([\w$]+)/gm, function (m, a, nome) {
      exportados.push(nome);
      return (a || "") + "function " + nome;
    });
    codigo = codigo.replace(/^\s*export\s+class\s+([\w$]+)/gm, function (m, nome) {
      exportados.push(nome);
      return "class " + nome;
    });
    codigo = codigo.replace(/^\s*export\s*\{([^}]*)\};?/gm, function (m, lista) {
      lista.split(",").map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (par) {
        var partes = par.split(/\s+as\s+/);
        var local = partes[0].trim();
        var externo = (partes[1] || partes[0]).trim();
        exportados.push(externo + ":" + local);
      });
      return "";
    });

    var rodape = exportados.map(function (item) {
      if (item === "default") return "module.exports.default = typeof __padrao !== 'undefined' ? __padrao : module.exports.default;";
      if (item.indexOf(":") > -1) {
        var p2 = item.split(":");
        return "module.exports." + p2[0] + " = " + p2[1] + ";";
      }
      return "module.exports." + item + " = " + item + ";";
    }).join("\n");
    if (/classe:__Padrao/.test(padrao.join(","))) {
      rodape = rodape.replace("typeof __padrao !== 'undefined' ? __padrao : module.exports.default", "typeof __Padrao !== 'undefined' ? __Padrao : module.exports.default");
    }
    return { codigo: codigo + "\n" + rodape, esm: true };
  }

  function stackDoNode(e) {
    var nome = (e && e.name) || "Error";
    var msg = (e && e.message) || String(e);
    /* Só os frames do projeto: os internos (JSON.parse, node:fs:750) o Node também mostra, mas
     * o guia corta com "« mais N linhas". Ficar com eles invertia a ordem e punha o
     * Module._compile acima do ponto do programa. */
    var frames = String((e && e.stack) || "").split("\n")
      .filter(function (l) { return /^\s+at /.test(l); })
      .filter(function (l) { return l.indexOf("nodesim-runtime") === -1 && l.indexOf("nodesim.js") === -1; })
      .map(function (l) {
        var m = /^\s+at (.*)$/.exec(l);
        var texto = m ? m[1] : l.trim();
        if (/^eval \(/.test(texto)) {
          var dentro = /\((.*)\)$/.exec(texto);
          texto = "Object.<anonymous> (" + (dentro ? dentro[1] : texto) + ")";
        }
        return texto;
      })
      .filter(function (texto) { return texto.indexOf("/home/ana/") !== -1; })
      .slice(0, 2)
      .map(function (texto) { return "    at " + texto; });
    frames.push("    at Module._compile (node:internal/modules/cjs/loader:1241:14)");
    if (!frames.length) frames = ["    at Object.<anonymous> (/home/ana/loja/app.js:1:1)"];
    /* Erro de API do Node imprime o código no nome: "TypeError [ERR_INVALID_ARG_TYPE]: …".
     * Erro de sistema (ENOENT) não: "Error: ENOENT: …". */
    var etiqueta = nome + (e && typeof e.code === "string" && e.code.indexOf("ERR_") === 0 ? " [" + e.code + "]" : "");
    return etiqueta + ": " + msg + "\n" + frames.join("\n");
  }

  function criarProcesso(opcoes) {
    var o = opcoes || {};
    var projeto = o.projeto || novoFS();
    var pedacos = [];
    var erros = [];
    var codigoSaida = 0;
    var agora = AGORA;
    var semente = 123456789;
    var proximos = [];
    var timers = [];
    var proximoId = 1;
    var servidores = [];

    function aleatorio() {
      semente = (semente * 1103515245 + 12345) & 0x7fffffff;
      return semente / 0x7fffffff;
    }
    function escrever(txt, canal) {
      pedacos.push(txt);
      if (canal === "err") erros.push(txt);
    }

    function agendar(fn, ms, args, repete, imediato) {
      var t = { id: proximoId++, quando: agora + (ms || 0), fn: fn, args: args || [], repete: !!repete, ms: ms || 0, cancelado: false, imediato: !!imediato };
      timers.push(t);
      return t;
    }
    function cancelar(id) {
      if (!id) return;
      var n = id.id === undefined ? id : id.id;
      timers.forEach(function (t) { if (t.id === n) t.cancelado = true; });
    }

    var console_ = {
      log: function () { escrever(formatar(arguments) + "\n", "out"); },
      info: function () { escrever(formatar(arguments) + "\n", "out"); },
      debug: function () { escrever(formatar(arguments) + "\n", "out"); },
      error: function () { escrever(formatar(arguments) + "\n", "err"); },
      warn: function () { escrever(formatar(arguments) + "\n", "err"); },
      table: function (d, cols) { escrever(tabela(d, cols) + "\n", "out"); },
      dir: function (v) { escrever(inspecionar(v) + "\n", "out"); },
      time: function () { console_._tempos = console_._tempos || {}; console_._tempos[arguments[0] || "default"] = agora; },
      timeEnd: function (rotulo) {
        rotulo = rotulo || "default";
        var ini = (console_._tempos || {})[rotulo];
        delete (console_._tempos || {})[rotulo];
        escrever(rotulo + ": " + ((agora - (ini || agora)) / 1000).toFixed(3) + "ms\n", "out");
      },
      assert: function (cond) {
        if (!cond) escrever("Assertion failed\n", "err");
      },
      count: function () { },
      trace: function () { escrever("Trace\n", "err"); }
    };

    var process_ = {
      argv: ["/usr/bin/node"].concat(o.argv || ["app.js"]),
      env: Object.assign({ HOME: "/home/ana", PATH: "/usr/local/bin:/usr/bin:/bin", NODE_ENV: "development", USER: "ana" }, o.env || {}),
      cwd: function () { return o.cwd || CWD; },
      exit: function (codigo) {
        var e = new Error("__SAIR__");
        e.__sair = true;
        e.codigo = codigo === undefined ? codigoSaida : codigo;
        throw e;
      },
      nextTick: function (fn) { proximos.push(fn); },
      platform: "linux",
      arch: "x64",
      version: NODE,
      versions: { node: NODE.replace("v", ""), npm: "10.2.4", v8: "11.8.172.17-node.28" },
      pid: 4242,
      stdout: { write: function (t) { escrever(String(t), "out"); return true; }, isTTY: false },
      stderr: { write: function (t) { escrever(String(t), "err"); return true; }, isTTY: false },
      memoryUsage: function () { return { rss: 50331648, heapTotal: 9437184, heapUsed: 6291456, external: 2097152 }; },
      hrtime: Object.assign(function () { return [Math.floor(agora / 1000), (agora % 1000) * 1e6]; }, { bigint: function () { return BigInt(agora) * 1000000n; } })
    };

    var timersApi = {
      setTimeout: function (fn, ms) {
        var args = Array.prototype.slice.call(arguments, 2);
        var t = agendar(fn, ms, args, false);
        var id = { id: t.id, unref: function () { return id; }, ref: function () { return id; } };
        return id;
      },
      setInterval: function (fn, ms) {
        var args = Array.prototype.slice.call(arguments, 2);
        var t = agendar(fn, ms, args, true);
        var id = { id: t.id, unref: function () { return id; }, ref: function () { return id; } };
        return id;
      },
      setImmediate: function (fn) {
        var args = Array.prototype.slice.call(arguments, 1);
        var t = agendar(fn, 0, args, false, true);
        var id = { id: t.id, unref: function () { return id; }, ref: function () { return id; } };
        return id;
      },
      clearTimeout: cancelar,
      clearInterval: cancelar,
      clearImmediate: cancelar
    };

    var DateFixa = function () {
      if (!(this instanceof DateFixa)) return new raiz.Date(AGORA);
      var args = Array.prototype.slice.call(arguments);
      if (!args.length) return new raiz.Date(AGORA);
      return new (Function.prototype.bind.apply(raiz.Date, [null].concat(args)))();
    };
    DateFixa.now = function () { return AGORA; };
    DateFixa.parse = raiz.Date.parse;
    DateFixa.UTC = raiz.Date.UTC;
    DateFixa.prototype = raiz.Date.prototype;
    var performance_ = { now: function () { return agora - AGORA; } };

    /* ------------------------------ módulos ------------------------------ */
    var pathMod = {
      /* path.join normaliza "." e ".." (path.join('/a', 'b', '..') = '/a'). A versão antiga só
       * colava as partes, e a aula de caminhos mostrava saída que o Node não dá. */
      join: function () {
        var partes = Array.prototype.slice.call(arguments).filter(Boolean).map(String);
        if (!partes.length) return ".";
        var absoluto = partes[0].charAt(0) === "/";
        var pilha = [];
        partes.join("/").split("/").forEach(function (x) {
          if (!x || x === ".") return;
          if (x === "..") {
            if (pilha.length && pilha[pilha.length - 1] !== "..") pilha.pop();
            else if (!absoluto) pilha.push("..");
            return;
          }
          pilha.push(x);
        });
        var r = pilha.join("/");
        return absoluto ? "/" + r : (r || ".");
      },
      resolve: function () {
        var partes = Array.prototype.slice.call(arguments);
        var p = partes.join("/");
        if (p.charAt(0) !== "/") p = (o.cwd || CWD) + "/" + p;
        var r = norm(p, "/");
        return r;
      },
      basename: function (p, ext) {
        var b = String(p).replace(/\/+$/, "").split("/").pop() || "";
        if (ext && b.slice(-ext.length) === ext) b = b.slice(0, -ext.length);
        return b;
      },
      dirname: function (p) {
        var s = String(p).replace(/\/+$/, "");
        var i = s.lastIndexOf("/");
        if (i < 0) return ".";
        if (i === 0) return "/";
        return s.slice(0, i);
      },
      extname: function (p) {
        var b = String(p).split("/").pop() || "";
        var i = b.lastIndexOf(".");
        return i <= 0 ? "" : b.slice(i);
      },
      sep: "/",
      delimiter: ":",
      relative: function (de, para) {
        var a = norm(de, "/").split("/").filter(Boolean);
        var b = norm(para, "/").split("/").filter(Boolean);
        var i = 0;
        while (i < a.length && i < b.length && a[i] === b[i]) i++;
        return a.slice(i).map(function () { return ".."; }).concat(b.slice(i)).join("/");
      },
      parse: function (p) {
        var ext = pathMod.extname(p), base = pathMod.basename(p), dir = pathMod.dirname(p);
        return { root: p.charAt(0) === "/" ? "/" : "", dir: dir, base: base, ext: ext, name: ext ? base.slice(0, -ext.length) : base };
      }
    };

    var cryptoMod = {
      createHash: function (algoritmo) {
        var lista = [];
        return {
          update: function (b) { lista.push(B.from(typeof b === "string" ? b : b)); return this; },
          digest: function (enc) {
            var texto = B.concat(lista).toString("latin1");
            var hex = algoritmo === "sha256" ? sha256(texto) : simplesHash(algoritmo + ":" + texto);
            if (enc === "hex") return hex;
            if (enc === "base64") {
              var s = "";
              for (var i = 0; i < hex.length; i += 2) s += String.fromCharCode(parseInt(hex.substr(i, 2), 16));
              return typeof btoa === "function" ? btoa(s) : "";
            }
            return B.from(hex, "hex");
          }
        };
      },
      randomUUID: function () {
        var hex = "";
        for (var i = 0; i < 32; i++) hex += Math.floor(aleatorio() * 16).toString(16);
        return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-4" + hex.slice(13, 16) + "-a" + hex.slice(17, 20) + "-" + hex.slice(20, 32);
      },
      randomBytes: function (n) {
        var b = B.alloc(n);
        for (var i = 0; i < n; i++) b._u[i] = Math.floor(aleatorio() * 256);
        return b;
      },
      timingSafeEqual: function (a, b) { return a.equals(b); },
      randomInt: function (min, max) { if (max === undefined) { max = min; min = 0; } return min + Math.floor(aleatorio() * (max - min)); }
    };

    var utilMod = {
      inspect: function (v, op) { return inspecionar(v, typeof op === "object" ? op : {}); },
      format: function () { return formatar(arguments); },
      promisify: function (fn) {
        return function () {
          var args = Array.prototype.slice.call(arguments);
          return new Promise(function (ok, falha) { fn.apply(null, args.concat(function (e, r) { e ? falha(e) : ok(r); })); });
        };
      },
      callbackify: function (fn) {
        return function () {
          var args = Array.prototype.slice.call(arguments);
          var cb = args.pop();
          fn.apply(null, args).then(function (r) { cb(null, r); }, function (e) { cb(e); });
        };
      },
      types: { isDate: function (v) { return v instanceof raiz.Date; }, isPromise: function (v) { return !!(v && typeof v.then === "function"); } },
      parseArgs: function (cfg) {
        var config = cfg || {};
        var opcoes = config.options || {};
        var valores = {};
        var posicionais = [];
        var lista = config.args || process_.argv.slice(2);
        for (var i = 0; i < lista.length; i++) {
          var a = lista[i];
          if (a.slice(0, 2) === "--") {
            var nome = a.slice(2);
            var igual = nome.indexOf("=");
            if (igual > -1) { valores[nome.slice(0, igual)] = nome.slice(igual + 1); continue; }
            var def = opcoes[nome];
            if (def && def.type === "boolean") valores[nome] = true;
            else valores[nome] = lista[++i];
          } else posicionais.push(a);
        }
        return { values: valores, positionals: posicionais };
      },
      styleText: function (estilo, texto) {
        var codigos = { red: 31, green: 32, yellow: 33, blue: 34, magenta: 35, cyan: 36, bold: 1, dim: 2 };
        return "\u001b[" + (codigos[estilo] || 0) + "m" + texto + "\u001b[22m\u001b[39m";
      }
    };

    var osMod = {
      platform: function () { return "linux"; },
      arch: function () { return "x64"; },
      type: function () { return "Linux"; },
      release: function () { return "6.1.0-18-amd64"; },
      hostname: function () { return "ana-notebook"; },
      homedir: function () { return "/home/ana"; },
      tmpdir: function () { return "/tmp"; },
      cpus: function () { return [{ model: "AMD Ryzen 5 5600G with Radeon Graphics", speed: 3900 }, { model: "AMD Ryzen 5 5600G with Radeon Graphics", speed: 3900 }]; },
      totalmem: function () { return 17179869184; },
      freemem: function () { return 9663676416; },
      uptime: function () { return 84532; },
      userInfo: function () { return { username: "ana", homedir: "/home/ana", shell: "/bin/bash" }; },
      EOL: "\n"
    };

    var urlMod = {
      URL: raiz.URL,
      URLSearchParams: raiz.URLSearchParams,
      fileURLToPath: function (u) { return String(u).replace(/^file:\/\//, ""); },
      pathToFileURL: function (p) {
        var href = "file://" + (String(p).charAt(0) === "/" ? "" : "/") + String(p);
        return { href: href, toString: function () { return href; } };
      }
    };

    var assertMod = (function () {
      function AssertionError(msg) {
        var e = new Error(msg);
        e.name = "AssertionError";
        e.code = "ERR_ASSERTION";
        return e;
      }
      function igual(a, b, msg) {
        if (a !== b) throw AssertionError((msg ? msg + ": " : "") + "Expected values to be strictly equal:\n\n" + inspecionar(a) + " !== " + inspecionar(b));
      }
      function profundo(a, b, msg) {
        if (JSON.stringify(a) !== JSON.stringify(b)) throw AssertionError((msg ? msg + ": " : "") + "Expected values to be deeply equal:\n\n" + inspecionar(a) + "\n\n!==\n\n" + inspecionar(b));
      }
      function lanca(fn, esperado, msg) {
        var lancou = null;
        try { fn(); } catch (e) { lancou = e; }
        if (!lancou) throw AssertionError((msg ? msg + ": " : "") + "Missing expected exception");
        if (esperado && typeof esperado === "function" && !(lancou instanceof esperado)) {
          throw AssertionError("The error message \"" + lancou.message + "\" does not match the expected");
        }
        if (esperado && typeof esperado === "object" && esperado.message && !new RegExp(esperado.message).test(lancou.message)) {
          throw AssertionError("The error message \"" + lancou.message + "\" does not match " + esperado.message);
        }
      }
      function naoLanca(fn, msg) {
        try { fn(); } catch (e) { throw AssertionError((msg ? msg + ": " : "") + "Got unwanted exception: " + e.message); }
      }
      var api = function (valor, msg) { if (!valor) throw AssertionError(msg || "The expression evaluated to a falsy value"); };
      api.equal = igual; api.strictEqual = igual; api.deepEqual = profundo; api.deepStrictEqual = profundo;
      api.throws = lanca; api.doesNotThrow = naoLanca;
      api.ok = api; api.notEqual = function (a, b, msg) { if (a === b) throw AssertionError(msg || "Expected values to be not equal"); };
      api.match = function (v, re, msg) { if (!re.test(v)) throw AssertionError(msg || "The input did not match the regular expression"); };
      api.AssertionError = AssertionError;
      api.default = api;
      return api;
    })();

    var httpMod = {
      createServer: function (handler) {
        var srv = new EventEmitter();
        srv._handler = handler;
        srv.listen = function (porta, cb) {
          srv.porta = typeof porta === "object" ? porta.port : (porta || 3000);
          servidores.push(srv);
          if (typeof cb === "function") timersApi.setTimeout(cb, 0);
          return srv;
        };
        srv.close = function (cb) {
          var i = servidores.indexOf(srv);
          if (i > -1) servidores.splice(i, 1);
          if (cb) timersApi.setTimeout(cb, 0);
          return srv;
        };
        srv.address = function () { return { address: "127.0.0.1", family: "IPv4", port: srv.porta || 3000 }; };
        return srv;
      },
      request: function (opcoes, cb) { return criarPedido(opcoes, cb); },
      get: function (opcoes, cb) { return criarPedido(opcoes, cb); },
      STATUS_CODES: { 200: "OK", 201: "Created", 204: "No Content", 301: "Moved Permanently", 302: "Found", 304: "Not Modified", 400: "Bad Request", 401: "Unauthorized", 403: "Forbidden", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict", 422: "Unprocessable Entity", 429: "Too Many Requests", 500: "Internal Server Error", 502: "Bad Gateway", 503: "Service Unavailable" }
    };

    function criarPedido(opcoes, cb) {
      var pedido = new EventEmitter();
      var partes = [];
      pedido.write = function (b) { partes.push(B.from(typeof b === "string" ? b : b)); return true; };
      pedido.end = function (b) {
        if (b) pedido.write(b);
        despachar({
          method: opcoes.method || "GET",
          url: opcoes.path || opcoes.url || "/",
          headers: opcoes.headers || {},
          corpo: B.concat(partes).toString("utf8"),
          host: opcoes.host || "127.0.0.1",
          porta: opcoes.port || opcoes.porta || 3000
        }).then(function (resposta) { if (cb) cb(resposta); }, function (e) { pedido.emit("error", e); });
        return pedido;
      };
      return pedido;
    }

    async function despachar(pedido) {
      var srv = servidores.filter(function (s) { return s.porta === pedido.porta; })[0] || servidores[0];
      if (!srv) {
        var e = new Error("connect ECONNREFUSED 127.0.0.1:" + pedido.porta);
        e.code = "ECONNREFUSED";
        throw e;
      }
      var req = new EventEmitter();
      req.method = pedido.method;
      req.url = pedido.url;
      req.httpVersion = "1.1";
      req.headers = Object.assign({ host: pedido.host || "127.0.0.1:" + pedido.porta }, pedido.headers || {});
      req.rawHeaders = Object.keys(req.headers).reduce(function (l, k) { return l.concat([k, req.headers[k]]); }, []);
      req.socket = { remoteAddress: "127.0.0.1", remotePort: 51234, localPort: pedido.porta };
      req.setEncoding = function () { return req; };
      var corpo = "";
      req.on("data", function (b) { corpo += String(b); });
      req.on("end", function () { req.body = corpo; });
      queueMicrotask(function () { req.emit("data", B.from(pedido.corpo || "")); req.emit("end"); });

      var resultado = null;
      var res = new EventEmitter();
      res.statusCode = 200;
      res.statusMessage = "";
      res._cabecalhos = {};
      res._pedacos = [];
      res.setHeader = function (nome, valor) { res._cabecalhos[String(nome).toLowerCase()] = valor; return res; };
      res.getHeader = function (nome) { return res._cabecalhos[String(nome).toLowerCase()]; };
      res.removeHeader = function (nome) { delete res._cabecalhos[String(nome).toLowerCase()]; };
      res.writeHead = function (codigo, mensagem, cabs) {
        res.statusCode = codigo;
        if (typeof mensagem === "string") res.statusMessage = mensagem;
        var mapa = typeof mensagem === "object" && mensagem ? mensagem : cabs;
        if (mapa) Object.keys(mapa).forEach(function (k) { res.setHeader(k, mapa[k]); });
        return res;
      };
      res.write = function (b) { res._pedacos.push(String(b)); return true; };
      res.end = function (b) {
        if (b) res.write(b);
        if (!resultado) resultado = { status: res.statusCode, headers: res._cabecalhos, corpo: res._pedacos.join("") };
        if (res._aoResponder) res._aoResponder();
        return res;
      };

      await new Promise(function (ok) {
        res._aoResponder = ok;
        Promise.resolve().then(function () { return srv._handler(req, res); }).catch(function (err) {
          res.statusCode = 500;
          res.end("Erro: " + err.message);
        });
      });

      var cabecalhos = {};
      Object.keys(resultado.headers || {}).forEach(function (k) { cabecalhos[k] = String(resultado.headers[k]); });
      cabecalhos["content-length"] = String(B.byteLength(resultado.corpo || ""));
      return {
        status: resultado.status,
        statusText: httpMod.STATUS_CODES[resultado.status] || "",
        headers: cabecalhos,
        corpo: resultado.corpo || "",
        _cru: resultado
      };
    }

    async function fetchMod(url, opcoes) {
      var o2 = opcoes || {};
      var u = new raiz.URL(String(url), "http://127.0.0.1:" + (servidores[0] ? servidores[0].porta : 3000));
      var resposta = await despachar({
        method: o2.method || "GET",
        url: u.pathname + (u.search || ""),
        headers: o2.headers || {},
        corpo: o2.body || "",
        host: u.host,
        porta: Number(u.port) || 80
      });
      return {
        status: resposta.status,
        statusText: resposta.statusText,
        ok: resposta.status >= 200 && resposta.status < 300,
        headers: { get: function (n) { return resposta.headers[String(n).toLowerCase()] || null; } },
        text: function () { return Promise.resolve(resposta.corpo); },
        json: function () { return Promise.resolve(JSON.parse(resposta.corpo)); }
      };
    }

    var streamMod = {
      Readable: function (op) {
        var s = new EventEmitter();
        s.push = function (b) { if (b !== null) s.emit("data", typeof b === "string" ? B.from(b) : b); };
        s.pipe = function (destino) { s.on("data", function (b) { destino.write(b); }); s.on("end", function () { destino.end(); }); return destino; };
        if (op && op.read) s._ler = op.read;
        return s;
      },
      Writable: function (op) { return criarStreamEscrita((op && op.write) || function () { }); },
      Transform: function (op) {
        var s = new EventEmitter();
        var transformar = (op && op.transform) || function (b, e, cb) { cb(null, b); };
        s.write = function (b) { transformar(b, "utf8", function (e, saida) { if (saida) s.emit("data", saida); }); return true; };
        s.end = function () { s.emit("end"); };
        s.pipe = function (destino) { s.on("data", function (b) { destino.write(b); }); s.on("end", function () { destino.end(); }); return destino; };
        return s;
      },
      pipeline: function () {
        var args = Array.prototype.slice.call(arguments);
        var cb = typeof args[args.length - 1] === "function" ? args.pop() : null;
        var p = new Promise(function (ok, falha) {
          try {
            for (var i = 0; i < args.length - 1; i++) if (args[i] && args[i].pipe) args[i].pipe(args[i + 1]);
            ok(); if (cb) cb(null);
          } catch (e) { falha(e); if (cb) cb(e); }
        });
        return cb ? undefined : p;
      },
      finished: function (s, cb) { if (cb) cb(null); }
    };

    var timersPromises = {
      setTimeout: function (ms, valor) { return new Promise(function (ok) { timersApi.setTimeout(function () { ok(valor); }, ms); }); },
      setImmediate: function (valor) { return new Promise(function (ok) { timersApi.setImmediate(function () { ok(valor); }); }); },
      scheduler: { wait: function (ms) { return timersPromises.setTimeout(ms); }, yield: function () { return Promise.resolve(); } }
    };

    var mods = { fs: projeto.fs, path: pathMod, os: osMod, util: utilMod, url: urlMod, events: { EventEmitter: EventEmitter, default: EventEmitter }, buffer: { Buffer: B, default: B }, crypto: cryptoMod, http: httpMod, stream: streamMod };
    var cache = {};

    function builtins() {
      return {
        fs: mods.fs, "node:fs": mods.fs,
        "fs/promises": mods.fs.promises, "node:fs/promises": mods.fs.promises,
        path: mods.path, "node:path": mods.path,
        os: mods.os, "node:os": mods.os,
        util: mods.util, "node:util": mods.util,
        url: mods.url, "node:url": mods.url,
        events: mods.events, "node:events": mods.events,
        buffer: mods.buffer, "node:buffer": mods.buffer,
        crypto: mods.crypto, "node:crypto": mods.crypto,
        http: mods.http, "node:http": mods.http,
        stream: mods.stream, "node:stream": mods.stream,
        assert: assertMod, "node:assert": assertMod, "assert/strict": assertMod, "node:assert/strict": assertMod,
        "timers/promises": timersPromises, "node:timers/promises": timersPromises
      };
    }

    function requireDe(base) {
      return function (pedido) {
        var b = builtins();
        if (b[pedido]) return b[pedido];
        if (b[String(pedido).replace(/^node:/, "")]) return b[String(pedido).replace(/^node:/, "")];
        if (String(pedido).replace(/^node:/, "") === "process") return process_;
        var alvo = null;
        if (pedido.charAt(0) === "." || pedido.charAt(0) === "/") {
          var raiz0 = norm(pedido, base.dir);
          var tentativas = [raiz0, raiz0 + ".js", raiz0 + ".json", raiz0 + "/index.js"];
          alvo = tentativas.filter(function (t) { return projeto.existe(t); })[0] || null;
          if (!alvo) throw moduloNaoAchado(pedido, base.arquivo);
          return carregar(alvo);
        }
        var pasta = base.dir;
        while (true) {
          var candidato = (pasta === "/" ? "" : pasta) + "/node_modules/" + pedido;
          if (projeto.existe(candidato + "/package.json")) {
            var meta = JSON.parse(projeto.lerTexto(candidato + "/package.json"));
            var principal = norm(meta.main || "index.js", candidato);
            if (!projeto.existe(principal)) principal += ".js";
            return carregar(principal);
          }
          if (projeto.existe(candidato + ".js")) return carregar(candidato + ".js");
          if (pasta === "/") break;
          pasta = pasta.replace(/\/[^/]*$/, "") || "/";
        }
        throw moduloNaoAchado(pedido, base.arquivo);
      };
    }

    function moduloNaoAchado(pedido, arquivo) {
      var e = new Error("Cannot find module '" + pedido + "'\nRequire stack:\n- " + arquivo);
      e.code = "MODULE_NOT_FOUND";
      return e;
    }

    function carregar(caminho) {
      if (cache[caminho]) return cache[caminho].exports;
      var modulo = { exports: {}, id: caminho, filename: caminho };
      cache[caminho] = modulo;
      if (caminho.slice(-5) === ".json") {
        modulo.exports = JSON.parse(projeto.lerTexto(caminho));
        return modulo.exports;
      }
      var codigo = projeto.lerTexto(caminho);
      var dir = caminho.replace(/\/[^/]*$/, "") || "/";
      var fn = montarFuncao(codigo, caminho, ["exports", "require", "module", "__filename", "__dirname"]);
      fn(modulo.exports, requireDe({ dir: dir, arquivo: caminho }), modulo, caminho, dir);
      return modulo.exports;
    }

    /* O que só existe no navegador. No Node 20 nenhum destes nomes existe, então o código do
     * aluno que toca em `window` precisa dar "window is not defined" — mas o motor roda dentro
     * de uma página, onde `window` e `document` são propriedades não configuráveis do global e
     * não dá para apagar. Sombrear com parâmetro é o jeito de o `typeof` responder "undefined"
     * aqui dentro, igual ao Node de verdade (era a caixa 1 de javascript-fora-do-navegador.html,
     * que imprimia "object" no navegador e "undefined" no node). */
    var FANTASMAS = ["window", "document", "alert", "localStorage", "sessionStorage", "navigator", "XMLHttpRequest", "HTMLElement"];

    function __fantasma(nome) {
      throw new ReferenceError(nome + " is not defined");
    }

    /* Troca o acesso `window.algo`, `document.algo`, `navigator.algo` por uma chamada que lança
     * `ReferenceError: window is not defined` — a mensagem do Node de verdade. Só mexe fora de
     * string e comentário, e nunca depois de `const`/`let`/`var`/`function`/`class` (declaração
     * do aluno continua valendo). O `typeof window` fica como está e responde "undefined". */
    function comFantasmas(codigo) {
      var saida = "", i = 0, n = codigo.length, ultima = "";
      var declaracao = { const: 1, let: 1, var: 1, function: 1, class: 1 };
      while (i < n) {
        var c = codigo.charAt(i);
        if (c === '"' || c === "'" || c === "`") {
          var j = i + 1;
          while (j < n) { var d = codigo.charAt(j); if (d === "\\") { j += 2; continue; } if (d === c) { j++; break; } j++; }
          saida += codigo.slice(i, j); i = j; ultima = ""; continue;
        }
        if (c === "/" && codigo.charAt(i + 1) === "/") {
          var k = codigo.indexOf("\n", i); if (k === -1) k = n;
          saida += codigo.slice(i, k); i = k; ultima = ""; continue;
        }
        if (c === "/" && codigo.charAt(i + 1) === "*") {
          var k2 = codigo.indexOf("*/", i); k2 = k2 === -1 ? n : k2 + 2;
          saida += codigo.slice(i, k2); i = k2; ultima = ""; continue;
        }
        if (/[A-Za-z_$]/.test(c)) {
          var m = i;
          while (m < n && /[A-Za-z0-9_$]/.test(codigo.charAt(m))) m++;
          var palavra = codigo.slice(i, m);
          var antes = saida.replace(/\s+$/, "").slice(-1);
          var depois = codigo.slice(m).replace(/^[ \t]*/, "").charAt(0);
          var vale = FANTASMAS.indexOf(palavra) !== -1 && antes !== "." &&
            (depois === "." || depois === "[" || depois === "(") && !declaracao[ultima];
          saida += vale ? '__fantasma("' + palavra + '")' : palavra;
          i = m; ultima = palavra; continue;
        }
        if (!/\s/.test(c)) ultima = "";
        saida += c; i++;
      }
      return saida;
    }

    function montarFuncao(codigo, arquivo, nomes) {
      var corpo = comFantasmas(paraCJS(codigo).codigo) + "\n//# sourceURL=" + arquivo;
      var todos = nomes.concat(FANTASMAS).concat(["__fantasma"]).concat(["console", "process", "Buffer", "setTimeout", "setInterval", "setImmediate", "clearTimeout", "clearInterval", "clearImmediate", "queueMicrotask", "fetch", "URL", "URLSearchParams", "TextEncoder", "TextDecoder", "Date", "performance"]);
      var unicos = todos.filter(function (v, i) { return todos.indexOf(v) === i; });
      var fabrica = new Function(unicos.join(","), corpo);
      return function (exports, requireFn, module, filename, dirname) {
        var mapa = {
          exports: exports, require: requireFn, module: module, __filename: filename, __dirname: dirname,
          console: console_, process: process_, Buffer: B,
          setTimeout: timersApi.setTimeout, setInterval: timersApi.setInterval, setImmediate: timersApi.setImmediate,
          clearTimeout: timersApi.clearTimeout, clearInterval: timersApi.clearInterval, clearImmediate: timersApi.clearImmediate,
          queueMicrotask: function (fn) { queueMicrotask(fn); },
          fetch: fetchMod, URL: raiz.URL, URLSearchParams: raiz.URLSearchParams,
          TextEncoder: raiz.TextEncoder, TextDecoder: raiz.TextDecoder,
          Date: DateFixa, performance: performance_, __fantasma: __fantasma
        };
        FANTASMAS.forEach(function (n) { mapa[n] = undefined; });
        return fabrica.apply(null, unicos.map(function (n) { return mapa[n]; }));
      };
    }

    function ceder() {
      return new Promise(function (ok) {
        if (typeof setImmediate === "function") setImmediate(ok);
        else setTimeout(ok, 0);
      });
    }

    async function drenar() {
      var voltas = 0, jaRodou = false;
      while (voltas++ < 400) {
        while (proximos.length) { var f = proximos.shift(); f(); }
        await ceder();
        var vencidos = timers.filter(function (t) { return !t.cancelado && !t.imediato && !t.rodando && t.quando <= agora; });
        var imediatos = timers.filter(function (t) { return !t.cancelado && t.imediato; });
        /* Fase do Node: no módulo principal o timer vence antes do check; de dentro de um
         * callback (I/O ou timer) o check vem antes do próximo timer. Sem essa distinção
         * `fs.readFile(..., () => { setTimeout(t, 0); setImmediate(i); })` saía t, i — no Node
         * de verdade sai i, t. */
        if (jaRodou && imediatos.length) {
          var im = imediatos[0];
          im.cancelado = true;
          im.fn.apply(null, im.args);
          jaRodou = true;
          continue;
        }
        if (vencidos.length) {
          var t = vencidos[0];
          t.rodando = true;
          agora = Math.max(agora, t.quando);
          t.fn.apply(null, t.args);
          t.rodando = false;
          if (t.repete && !t.cancelado) t.quando = agora + Math.max(1, t.ms);
          else t.cancelado = true;
          jaRodou = true;
          continue;
        }
        if (imediatos.length) {
          var im2 = imediatos[0];
          im2.cancelado = true;
          im2.fn.apply(null, im2.args);
          jaRodou = true;
          continue;
        }
        var futuros = timers.filter(function (t) { return !t.cancelado; });
        if (futuros.length) {
          futuros.sort(function (a, b) { return a.quando - b.quando; });
          if (futuros[0].quando - AGORA > 60000) break;
          agora = Math.max(agora, futuros[0].quando);
          continue;
        }
        break;
      }
    }

    async function executarCodigo(codigo, arquivo, argvExtra) {
      var caminho = arquivo || (o.cwd || CWD) + "/app.js";
      process_.argv = ["/usr/bin/node", caminho].concat(argvExtra || []);
      var dir = caminho.replace(/\/[^/]*$/, "") || "/";
      var modulo = { exports: {}, id: caminho, filename: caminho };
      try {
        var fn = montarFuncao(codigo, caminho, ["exports", "require", "module", "__filename", "__dirname"]);
        fn(modulo.exports, requireDe({ dir: dir, arquivo: caminho }), modulo, caminho, dir);
        await drenar();
      } catch (e) {
        if (e && e.__sair) codigoSaida = e.codigo;
        else { escrever(stackDoNode(e) + "\n", "err"); codigoSaida = 1; }
      }
      return { saida: pedacos.join(""), erros: erros, codigo: codigoSaida };
    }

    async function executarArquivo(caminho) {
      var codigo = projeto.lerTexto(caminho);
      var dir = caminho.replace(/\/[^/]*$/, "") || "/";
      var modulo = { exports: {}, id: caminho, filename: caminho };
      try {
        var fn = montarFuncao(codigo, caminho, ["exports", "require", "module", "__filename", "__dirname"]);
        fn(modulo.exports, requireDe({ dir: dir, arquivo: caminho }), modulo, caminho, dir);
        await drenar();
      } catch (e) {
        if (e && e.__sair) codigoSaida = e.codigo;
        else { escrever(stackDoNode(e) + "\n", "err"); codigoSaida = 1; }
      }
      return { saida: pedacos.join(""), erros: erros, codigo: codigoSaida };
    }

    /* Rejeição de promessa sem catch: o Node imprime "UnhandledPromiseRejection" e encerra.
     * Sem isso, o erro escapava pelo host e levava junto o caminho da máquina na pilha. */
    function registrarRejeicao(motivo) {
      var msg = motivo && motivo.message ? motivo.name + ": " + motivo.message : String(motivo);
      escrever("UnhandledPromiseRejection: " + msg + "\n", "err");
      codigoSaida = 1;
    }

    return {
      registrarRejeicao: registrarRejeicao,
      projeto: projeto, servidores: servidores,
      executarCodigo: executarCodigo, executarArquivo: executarArquivo,
      despachar: despachar, estado: function () { return { saida: pedacos.join(""), erros: erros, codigo: codigoSaida }; }
    };
  }

  /* ============================== o projeto ============================== */
  function criarProjeto() {
    var p = novoFS();
    p.semear({
      "/tmp": "",
      "/home/ana": "",
      "/home/ana/loja": "",
      "/home/ana/loja/package.json": JSON.stringify({
        name: "loja-da-ana",
        version: "1.0.0",
        description: "A loja da Ana, em Node.js",
        main: "app.js",
        scripts: { start: "node app.js", dev: "node --watch app.js", test: "node --test" },
        keywords: [],
        author: "Ana",
        license: "MIT"
      }, null, 2) + "\n",
      "/home/ana/loja/app.js": "console.log('Loja da Ana');\n",
      "/home/ana/loja/dados/produtos.json": JSON.stringify([
        { id: 1, nome: "Caneca", preco: 29.9, estoque: 12 },
        { id: 2, nome: "Camiseta", preco: 59.9, estoque: 5 },
        { id: 3, nome: "Chaveiro", preco: 9.9, estoque: 40 }
      ], null, 2) + "\n"
    });
    return p;
  }

  return {
    VERSAO: "1.0.0", NODE: NODE, CWD: CWD, AGORA: AGORA,
    inspecionar: inspecionar, formatar: formatar, tabela: tabela,
    Buffer: B, EventEmitter: EventEmitter, novoFS: novoFS, norm: norm, erroNode: erroNode,
    criarProcesso: criarProcesso, criarProjeto: criarProjeto, stackDoNode: stackDoNode
  };
});
