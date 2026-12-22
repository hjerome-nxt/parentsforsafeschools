/*
 * Small page runtime for the Parents for Safe Schools site.
 *
 * Each page holds its markup in <template id="dc-tpl"> and its behaviour in
 * <script type="text/x-dc" id="dc-logic"> (a `class Component extends DCLogic`).
 * The template supports:
 *   {{path}}                      text or attribute value from renderVals()
 *   <template data-if value>      render the children when the value is truthy
 *   <template data-for list as>   repeat the children for each item
 *   onClick / onChange / onSubmit / onInput = "{{fn}}"   event handlers
 *   ref="{{fn}}"                  called with the live element
 * Re-renders patch the live DOM in place, so focus, form input and video
 * playback survive state changes. Pages are also prerendered, so the
 * content is readable before (and without) JavaScript.
 */
(function () {
  'use strict';

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch) {
    var next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = Object.assign({}, this.state, next);
    schedule();
  };
  window.DCLogic = DCLogic;

  var HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  var ONLY = /^\{\{\s*([^}]+?)\s*\}\}$/;

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function interpolate(str, scope) {
    return str.replace(HOLE, function (_, p) {
      var v = lookup(p, scope);
      return v == null ? '' : String(v);
    });
  }

  function value(str, scope) {
    var m = ONLY.exec(str.trim());
    return m ? lookup(m[1], scope) : interpolate(str, scope);
  }

  // Build fresh nodes from template nodes for the given scope.
  function build(nodes, scope, out) {
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (n.nodeType === 3) {
        out.push(document.createTextNode(interpolate(n.nodeValue, scope)));
      } else if (n.nodeType === 1) {
        if (n.tagName === 'TEMPLATE' && n.hasAttribute('data-if')) {
          if (value(n.getAttribute('value') || '', scope)) build(n.content.childNodes, scope, out);
        } else if (n.tagName === 'TEMPLATE' && n.hasAttribute('data-for')) {
          var list = value(n.getAttribute('list') || '', scope) || [];
          var as = n.getAttribute('as') || 'item';
          for (var j = 0; j < list.length; j++) {
            var s = Object.create(scope);
            s[as] = list[j];
            build(n.content.childNodes, s, out);
          }
        } else {
          out.push(element(n, scope));
        }
      }
    }
    return out;
  }

  var SVG = 'http://www.w3.org/2000/svg';

  function element(n, scope) {
    var tag = n.localName;
    var inSvg = tag === 'svg' || n.namespaceURI === SVG;
    var el = inSvg ? document.createElementNS(SVG, tag) : document.createElement(tag);
    el.__on = {};
    var selectValue;
    for (var i = 0; i < n.attributes.length; i++) {
      var a = n.attributes[i];
      var name = a.name;
      if (name.indexOf('hint-') === 0) continue;
      if (name.length > 2 && name.indexOf('on') === 0) {
        var fn = value(a.value, scope);
        if (typeof fn === 'function') el.__on[name.slice(2)] = fn;
        continue;
      }
      if (name === 'ref') {
        var r = value(a.value, scope);
        if (typeof r === 'function') el.__ref = r;
        continue;
      }
      var v = value(a.value, scope);
      if (name === 'value' && n.tagName === 'SELECT') { selectValue = v; continue; }
      if (v === false || v == null) continue;
      el.setAttribute(name, v === true ? '' : String(v));
    }
    var kids = build((n.tagName === 'TEMPLATE' ? n.content : n).childNodes, scope, []);
    for (var k = 0; k < kids.length; k++) el.appendChild(kids[k]);
    if (selectValue !== undefined) el.__value = String(selectValue);
    return el;
  }

  var pendingRefs = [];

  function bind(live, fresh) {
    live.__on = fresh.__on || {};
    live.__bound = live.__bound || {};
    for (var type in live.__on) {
      if (!live.__bound[type]) {
        live.__bound[type] = true;
        (function (t) {
          live.addEventListener(t, function (e) {
            var h = live.__on && live.__on[t];
            if (h) h(e);
          });
        })(type);
      }
    }
    if (fresh.__ref) pendingRefs.push([fresh.__ref, live]);
  }

  function patchAttrs(live, fresh) {
    var i, a;
    for (i = live.attributes.length - 1; i >= 0; i--) {
      a = live.attributes[i];
      if (!fresh.hasAttribute(a.name)) live.removeAttribute(a.name);
    }
    for (i = 0; i < fresh.attributes.length; i++) {
      a = fresh.attributes[i];
      if (live.getAttribute(a.name) !== a.value) live.setAttribute(a.name, a.value);
    }
    if (live.tagName === 'VIDEO') live.muted = live.hasAttribute('muted');
  }

  function morph(parent, freshKids) {
    var liveKids = Array.prototype.slice.call(parent.childNodes);
    for (var i = 0; i < freshKids.length; i++) {
      var f = freshKids[i];
      var l = liveKids[i];
      if (l && l.nodeType === f.nodeType && (f.nodeType !== 1 || (l.tagName === f.tagName && l.namespaceURI === f.namespaceURI))) {
        if (f.nodeType === 3) {
          if (l.nodeValue !== f.nodeValue) l.nodeValue = f.nodeValue;
        } else {
          patchAttrs(l, f);
          morph(l, Array.prototype.slice.call(f.childNodes));
          bindTree(l, f);
        }
      } else {
        if (f.nodeType === 1) bindDeep(f);
        if (l) parent.replaceChild(f, l); else parent.appendChild(f);
      }
    }
    for (var j = liveKids.length - 1; j >= freshKids.length; j--) {
      if (liveKids[j].parentNode === parent) parent.removeChild(liveKids[j]);
    }
  }

  function bindTree(live, fresh) {
    bind(live, fresh);
    if (fresh.__value !== undefined) live.value = fresh.__value;
    if (live.tagName === 'VIDEO') live.muted = live.hasAttribute('muted');
  }

  // A freshly inserted node becomes live itself: bind it and its subtree.
  function bindDeep(el) {
    bindTree(el, el);
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) bindDeep(c);
  }

  var comp, tpl, root, queued = false, mounted = false;

  function render() {
    queued = false;
    var vals = comp.renderVals ? comp.renderVals() : {};
    var fresh = build(tpl.content.childNodes, vals, []);
    pendingRefs = [];
    morph(root, fresh);
    var refs = pendingRefs;
    pendingRefs = [];
    for (var i = 0; i < refs.length; i++) refs[i][0](refs[i][1]);
    if (!mounted) {
      mounted = true;
      root.removeAttribute('data-prerendered');
      if (comp.componentDidMount) comp.componentDidMount();
    }
  }

  function schedule() {
    if (!mounted) return;
    if (queued) return;
    queued = true;
    Promise.resolve().then(render);
  }

  function start() {
    tpl = document.getElementById('dc-tpl');
    root = document.getElementById('app');
    var src = document.getElementById('dc-logic');
    if (!tpl || !root || !src) return;
    var Component = new Function('DCLogic', src.textContent + '\nreturn Component;')(DCLogic);
    comp = new Component({});
    comp.props = comp.props || {};
    comp.state = comp.state || {};
    render();
    window.addEventListener('pagehide', function () {
      if (comp.componentWillUnmount) comp.componentWillUnmount();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
