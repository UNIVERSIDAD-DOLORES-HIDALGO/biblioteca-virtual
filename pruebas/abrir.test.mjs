// Pruebas de apps-script/Code.gs sin Google: se carga el archivo en un contexto de Node con
// Session, CacheService, SpreadsheetApp, PropertiesService y Drive simulados.
// Correr con: node --test (desde la raíz del repo; sin dependencias).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const CODIGO = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8');
const ID_OK = '1AbCdEfGhIjKlMnOpQrStUvWxYz_-0123';

function cargar({ correo = 'alumna@udhi.edu.mx', catalogo } = {}) {
  const filas = [];
  const cache = new Map();
  const cat = catalogo ?? [{ c: 'Literatura', l: [[ID_OK, 'Un libro', '']] }];
  const s = JSON.stringify(cat);
  // El catálogo ya está en caché: catalogo_() no toca Drive.
  cache.set('cat_n', '1');
  cache.set('cat_0', s);
  const ctx = {
    console,
    Session: { getActiveUser: () => ({ getEmail: () => correo }) },
    CacheService: {
      getScriptCache: () => ({
        get: (k) => (cache.has(k) ? cache.get(k) : null),
        getAll: (ks) => Object.fromEntries(ks.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)])),
        put: (k, v) => cache.set(k, v),
        putAll: (o) => Object.entries(o).forEach(([k, v]) => cache.set(k, v)),
        remove: (k) => cache.delete(k),
      }),
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k === 'LOG_ID' ? 'hoja' : null), setProperty() {} }) },
    SpreadsheetApp: { openById: () => ({ getSheets: () => [{ appendRow: (r) => filas.push(r) }] }) },
    Drive: { Files: { list: () => { throw new Error('no debe consultar Drive con caché'); } } },
  };
  vm.createContext(ctx);
  vm.runInContext(CODIGO, ctx);
  return { ctx, filas };
}

test('anota la apertura con el título y la categoría del catálogo, no los de la página', () => {
  const { ctx, filas } = cargar();
  assert.equal(ctx.abrir(ID_OK, '=IMPORTDATA("https://x")', '@malo'), true);
  assert.equal(filas.length, 1);
  const [, correo, accion, categoria, titulo] = filas[0];
  assert.deepEqual([correo, accion, categoria, titulo], ['alumna@udhi.edu.mx', 'ABRIR', 'Literatura', 'Un libro']);
});

test('rechaza ids que no son de Drive o que no están en el catálogo', () => {
  const { ctx, filas } = cargar();
  for (const id of ['', 'corto', '=HYPERLINK("x")', 'a'.repeat(101), '1AbCdEfGhIjKlMnOpQrStUvWxYz_-9999', 123, null, undefined, {}]) {
    assert.equal(ctx.abrir(id), false, String(id));
  }
  assert.equal(filas.length, 0);
});

test('rechaza a quien no trae cuenta del dominio', () => {
  for (const correo of ['', 'alguien@gmail.com', 'x@udhi.edu.mx.evil.com']) {
    const { ctx, filas } = cargar({ correo });
    assert.equal(ctx.abrir(ID_OK), false, correo);
    assert.equal(filas.length, 0);
  }
});

test('tope de aperturas por persona en la ventana', () => {
  const { ctx, filas } = cargar();
  const max = vm.runInContext('ABRIR_MAX', ctx);
  for (let i = 0; i < max; i++) assert.equal(ctx.abrir(ID_OK), true);
  assert.equal(ctx.abrir(ID_OK), false);
  assert.equal(filas.length, max);
});

test('celda_: neutraliza fórmulas, quita controles y corta el largo', () => {
  const { ctx } = cargar();
  const celda = (v) => vm.runInContext('celda_', ctx)(v);
  for (const v of ['=1+1', '+1', '-1', '@a', '  =HYPERLINK("x")', '\t=1', '\r=1']) {
    assert.ok(celda(v).startsWith("'"), JSON.stringify(v));
  }
  assert.equal(celda('Un libro'), 'Un libro');
  assert.equal(celda('a\u0000b\nc'), 'a b c');
  assert.equal(celda('x'.repeat(500)).length, vm.runInContext('CELDA_MAX', ctx));
  assert.equal(celda(null), '');
});

test('un título del catálogo con forma de fórmula también se neutraliza al anotarlo', () => {
  const { ctx, filas } = cargar({ catalogo: [{ c: '+Cat', l: [[ID_OK, '=IMPORTXML("x")', '']] }] });
  assert.equal(ctx.abrir(ID_OK), true);
  assert.equal(filas[0][3], "'+Cat");
  assert.equal(filas[0][4], `'=IMPORTXML("x")`);
});

test('doGet escapa < en el catálogo que se inyecta en la página', () => {
  const { ctx } = cargar({ catalogo: [{ c: 'C', l: [[ID_OK, '</script><script>alert(1)</script>', '']] }] });
  let datos;
  ctx.HtmlService = {
    createTemplateFromFile: () => {
      const t = { evaluate: () => ({ setTitle: () => ({ addMetaTag: () => 'ok' }) }) };
      return new Proxy(t, { set: (o, k, v) => { if (k === 'datos') datos = v; o[k] = v; return true; } });
    },
    createHtmlOutput: () => ({ setTitle: () => 'fuera' }),
  };
  assert.equal(ctx.doGet(), 'ok');
  assert.ok(!datos.includes('<'));
  assert.equal(JSON.parse(datos)[0].l[0][1], '</script><script>alert(1)</script>');
});
