/* Erkam mini runtime: şablonu durum (state) ile çizer, değişen yerleri günceller. */
(function () {
  'use strict';
  var TOK = /<(sc-if|sc-for)\b([^>]*)>|<\/(sc-if|sc-for)>/g;

  function parse(src) {
    var root = [], stack = [root], pos = 0, m;
    TOK.lastIndex = 0;
    while ((m = TOK.exec(src))) {
      stack[stack.length - 1].push(src.slice(pos, m.index));
      pos = TOK.lastIndex;
      if (m[1]) {
        var node = { tag: m[1], attrs: m[2], kids: [] };
        stack[stack.length - 1].push(node);
        stack.push(node.kids);
      } else {
        stack.pop();
      }
    }
    stack[stack.length - 1].push(src.slice(pos));
    return root;
  }

  function look(path, scope) {
    var parts = path.split('.'), cur, found = false;
    for (var i = scope.length - 1; i >= 0; i--) {
      if (scope[i] && Object.prototype.hasOwnProperty.call(scope[i], parts[0])) { cur = scope[i][parts[0]]; found = true; break; }
    }
    if (!found) return undefined;
    for (var j = 1; j < parts.length; j++) cur = cur == null ? undefined : cur[parts[j]];
    return cur;
  }

  function esc(v) {
    return String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function Renderer() { this.fns = []; }
  Renderer.prototype.subst = function (txt, scope) {
    var self = this;
    // olay bağlama: onClick="{{fn}}" -> data-on-click="n"
    txt = txt.replace(/\bon([A-Z][a-zA-Z]*)="\{\{\s*([\w.$]+)\s*\}\}"/g, function (_, ev, key) {
      var f = look(key, scope);
      if (typeof f !== 'function') return '';
      self.fns.push(f);
      return 'data-on-' + ev.toLowerCase() + '="' + (self.fns.length - 1) + '"';
    });
    // Mantıksal öznitelikler: false ise hiç yazılmaz (disabled="false" yine de kilitler)
    txt = txt.replace(/\b(disabled|checked|hidden|readonly|selected)="\{\{\s*([\w.$]+)\s*\}\}"/g, function (_, at, key) {
      var v = look(key, scope);
      return (v === true || v === 'true') ? at : '';
    });
    return txt.replace(/\{\{\s*([\w.$]+)\s*\}\}/g, function (_, key) {
      var v = look(key, scope);
      if (v === true) return 'true';
      if (v === false) return 'false';
      if (v == null || typeof v === 'function') return '';
      return esc(v);
    });
  };
  Renderer.prototype.render = function (nodes, scope) {
    var out = '';
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (typeof n === 'string') { out += this.subst(n, scope); continue; }
      if (n.tag === 'sc-if') {
        var k = /value="\{\{\s*([\w.$]+)\s*\}\}"/.exec(n.attrs)[1];
        if (look(k, scope)) out += this.render(n.kids, scope);
      } else {
        var lk = /list="\{\{\s*([\w.$]+)\s*\}\}"/.exec(n.attrs)[1];
        var as = /as="(\w+)"/.exec(n.attrs)[1];
        var list = look(lk, scope) || [];
        for (var j = 0; j < list.length; j++) {
          var sc = {}; sc[as] = list[j]; sc.$index = j;
          out += this.render(n.kids, scope.concat([sc]));
        }
      }
    }
    return out;
  };

  /* Basit DOM eşitleme: yalnızca değişen düğümleri günceller (resimler yeniden yüklenmez, yazılan metin kaybolmaz). */
  function morph(from, to) {
    if (from.nodeType !== to.nodeType || from.nodeName !== to.nodeName) {
      from.parentNode.replaceChild(to.cloneNode(true), from);
      return;
    }
    if (from.nodeType === 1 && from.hasAttribute('data-static')) return; // içini dış kod yönetir (ör. Turnstile)
    if (from.nodeType === 3 || from.nodeType === 8) {
      if (from.nodeValue !== to.nodeValue) from.nodeValue = to.nodeValue;
      return;
    }
    if (from.nodeType !== 1) return;
    var a, i;
    for (i = from.attributes.length - 1; i >= 0; i--) {
      a = from.attributes[i];
      if (!to.hasAttribute(a.name)) from.removeAttribute(a.name);
    }
    for (i = 0; i < to.attributes.length; i++) {
      a = to.attributes[i];
      if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
    }
    var fk = from.childNodes, tk = Array.prototype.slice.call(to.childNodes);
    for (i = 0; i < tk.length; i++) {
      var t = tk[i], f = fk[i];
      if (!f) { from.appendChild(t.cloneNode(true)); continue; }
      if (!same(f, t)) {
        // Bir blok eklendi ya da kalktıysa: id'si tutan düğümü ileride ara, aradakileri kaldır
        var hit = -1;
        if (t.nodeType === 1 && t.id) {
          for (var j = i + 1; j < fk.length; j++) { if (same(fk[j], t)) { hit = j; break; } }
        }
        if (hit > 0) { for (var r = hit - i; r > 0; r--) from.removeChild(fk[i]); f = fk[i]; }
        else if (f.nodeType === 1 && f.id) { from.insertBefore(t.cloneNode(true), f); continue; }
      }
      morph(f, t);
    }
    while (fk.length > tk.length) from.removeChild(fk[fk.length - 1]);
  }
  // Aynı tür düğüm mü? id'si olanlar yalnızca aynı id ile eşleşir.
  function same(a, b) {
    if (!a || !b || a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
    if (a.nodeType !== 1) return true;
    return (a.id || '') === (b.id || '');
  }

  function DCLogic() {}
  DCLogic.prototype.setState = function (patch) {
    var p = typeof patch === 'function' ? patch(this.state) : patch;
    for (var k in p) this.state[k] = p[k];
    var self = this;
    if (!this._queued) {
      this._queued = true;
      (window.requestAnimationFrame || setTimeout)(function () { self._queued = false; self._paint(); });
    }
  };

  function mount(root, tplSrc, Component, initial) {
    var tree = parse(tplSrc);
    var c = new Component();
    c.props = {};
    if (initial) for (var k in initial) c.state[k] = initial[k];
    var first = true;
    c._paint = function () {
      var r = new Renderer();
      var html = r.render(tree, [c.renderVals()]);
      c._fns = r.fns;
      if (first) { root.innerHTML = html; first = false; return; }
      var tmp = root.cloneNode(false);
      tmp.innerHTML = html;
      morph(root, tmp);
      if (c.componentDidUpdate) c.componentDidUpdate();
    };
    function handle(type) {
      root.addEventListener(type, function (e) {
        var el = e.target.closest ? e.target.closest('[data-on-' + type + ']') : null;
        if (!el || !root.contains(el)) return;
        var f = c._fns && c._fns[+el.getAttribute('data-on-' + type)];
        if (f) f(e);
      });
    }
    ['click', 'submit', 'change', 'input', 'keydown', 'mouseover', 'mouseout'].forEach(handle);
    c._paint();
    if (c.componentDidMount) c.componentDidMount();
    return c;
  }

  window.DCLogic = DCLogic;
  window.ErkamMount = mount;
})();
