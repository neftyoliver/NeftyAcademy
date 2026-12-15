/**
 * ParagoniaHEX.js 로 만든 도서관을 내보내는 도구: 빌드(buildSite)와 dev 서버(devSite).
 * 명령으로는 site/cli.mjs 가 부른다:  paragoniahex build  /  paragoniahex dev
 *
 * 내보낸 결과(dist/)는 쪽마다 문서가 하나다.
 *
 *   index.html                    앞표지
 *   book/<책>.html                책 차례
 *   read/<책>/<챕터>.html         읽기. 본문이 HTML 안에 글자로 들어 있다
 *   assets/app.js                 틀(React 와 ParagoniaHEX.js). 모든 쪽이 함께 쓴다
 *   assets/library.js             차례 데이터(책·챕터의 제목과 요약, 서로 가리키는 줄). 본문은 없다
 *   assets/islands.js             움직이는 그림들. 그런 그림이 있는 쪽만 싣는다
 *   assets/*.css                  모양
 *
 * 링크는 모두 상대 경로이고 스크립트는 예전 방식(<script src>, 모듈이 아님)이라서,
 * 폴더째 옮겨 index.html 을 file:// 로 열어도 서버에 올린 것과 똑같이 돈다.
 *
 * 빌드는 세 걸음이다.
 *  1. 도서관 전체를 Node 에서 돌아가는 묶음으로 만든다(본문 MDX 가 여기서 React 컴포넌트가 된다)
 *  2. 그 묶음을 불러 쪽마다 HTML 을 그리고, 차례 데이터를 뽑는다
 *  3. 브라우저에 실을 틀과 움직이는 그림을 묶는다. 본문은 여기에 들어가지 않는다
 *
 * 도서관 쪽의 vite.config 는 그대로 쓰인다(MDX 플러그인, minify 설정 등). 이 도구는 거기에 자기 플러그인 하나를 얹는다.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const VIRTUAL = 'virtual:paragonia/';
const RESOLVED = `\0${VIRTUAL}`;
/** 차례 데이터를 문서에 건네는 전역 이름 */
const LIBRARY_GLOBAL = '__PARAGONIA_LIBRARY__';
/** 틀이 움직이는 그림 묶음에 React 따위를 건네는 전역 이름 */
const RUNTIME_GLOBAL = '__PARAGONIA_RUNTIME__';

/**
 * @typedef {object} SiteOptions
 * @property {string} [root]     도서관 프로젝트 폴더. 기본은 지금 폴더
 * @property {string} [library]  Library 객체를 `library` 라는 이름으로 내보내는 파일. 기본 src/library.tsx
 * @property {string} [style]    도서관만의 모양(CSS). 기본 src/style.css (있을 때만)
 * @property {string} [outDir]   결과를 둘 폴더. 기본 dist
 * @property {string} [lang]     문서의 언어(<html lang>). 기본 ko
 * @property {string} [host]     dev 서버가 들을 주소
 * @property {number} [port]     dev 서버의 포트
 */

/** 프로젝트 폴더의 node_modules 에서 vite 를 찾아 불러온다. 이 파일은 도서관 밖(틀의 폴더)에 있어서 그냥 import 하면 못 찾을 수 있다 */
async function loadVite(root) {
  for (let dir = root; ; dir = path.dirname(dir)) {
    const pkgFile = path.join(dir, 'node_modules', 'vite', 'package.json');
    if (existsSync(pkgFile)) {
      const pkg = JSON.parse(readFileSync(pkgFile, 'utf8'));
      const main = pkg.exports?.['.'];
      const entry = typeof main === 'string' ? main : typeof main?.import === 'string' ? main.import : (main?.import?.default ?? main?.default ?? pkg.module ?? pkg.main);
      return import(pathToFileURL(path.join(path.dirname(pkgFile), entry)).href);
    }
    if (path.dirname(dir) === dir) throw new Error(`vite 를 찾을 수 없습니다. ${root} 에서 npm install 을 먼저 해 주세요`);
  }
}

function settle(options = {}) {
  const root = path.resolve(options.root ?? process.cwd());
  const asUrl = (file) => `/${path.relative(root, path.resolve(root, file)).split(path.sep).join('/')}`;
  const library = asUrl(options.library ?? 'src/library.tsx');
  if (!existsSync(path.join(root, library))) throw new Error(`도서관 파일이 없습니다: ${path.join(root, library)}`);
  const styleFile = options.style ?? 'src/style.css';
  const style = existsSync(path.resolve(root, styleFile)) ? asUrl(styleFile) : null;
  if (options.style && !style) throw new Error(`모양 파일이 없습니다: ${path.resolve(root, styleFile)}`);
  // public/ 에 파비콘이 있으면 그것을 쓰고, 없으면 브라우저가 /favicon.ico 를 찾다 404 를 내지 않게 빈 것을 적어 둔다
  const icon = ['favicon.svg', 'favicon.png', 'favicon.ico'].find((name) => existsSync(path.join(root, 'public', name))) ?? null;
  return { root, library, style, icon, outDir: path.resolve(root, options.outDir ?? 'dist'), lang: options.lang ?? 'ko', host: options.host, port: options.port };
}

/**
 * 이 도구가 얹는 vite 플러그인. 가짜 모듈 넷을 내놓는다.
 *
 *   virtual:paragonia/server    Node 에서 쪽을 그리는 쪽: prerender(library)
 *   virtual:paragonia/client    브라우저의 틀: 모양을 싣고 mount(차례)
 *   virtual:paragonia/meta      차례 데이터(dev 서버에서만. 빌드에서는 assets/library.js 가 전역으로 건넨다)
 *   virtual:paragonia/islands   움직이는 그림을 감싼 모듈들을 불러 살린다
 *
 * 그리고 지나가는 모든 모듈에서 island('이름', …) 을 찾아 어느 파일이 어느 섬을 만드는지 적어 둔다.
 * 그래서 움직이는 그림을 새로 만들 때 따로 등록할 곳이 없다: 컴포넌트를 island() 로 감싸고 본문에서 쓰면 된다.
 */
function sitePlugin(ctx) {
  return {
    name: 'paragoniahex:site',
    enforce: 'pre',
    resolveId(id) {
      if (id.includes('\0')) return undefined;
      // 진입점으로 넘긴 이름에는 프로젝트 폴더가 앞에 붙어 올 수 있고(/…/virtual:paragonia/server),
      // 윈도우에서는 그 구분자가 역슬래시일 수 있다. 그래서 구분자를 맞춘 뒤 어디에 있든 찾는다
      const plain = id.replace(/\\/g, '/');
      const i = plain.indexOf(VIRTUAL);
      return i >= 0 ? `\0${plain.slice(i)}` : undefined;
    },
    async load(id) {
      if (!id.startsWith(RESOLVED)) return undefined;
      const name = id.slice(RESOLVED.length);
      if (name === 'server') {
        return [`import { prerender } from 'paragoniahex/prerender';`, `import { library } from ${JSON.stringify(ctx.library)};`, `export default prerender(library);`, ''].join('\n');
      }
      // 차례는 몇 MB 짜리 글자다. 소스맵을 만들지 않게 빈 것을 준다(붙으면 dev 서버가 내주는 크기가 몇 배가 된다)
      if (name === 'meta') return { code: `export default ${JSON.stringify(await ctx.meta())};\n`, map: { mappings: '' } };
      if (name === 'client') {
        const lines = [`import 'paragoniahex/style.css';`];
        if (ctx.style) lines.push(`import ${JSON.stringify(ctx.style)};`);
        lines.push(`import * as api from 'paragoniahex';`);
        if (ctx.dev) {
          lines.push(`import meta from '${VIRTUAL}meta';`, `api.mount(api.fromMeta(meta));`);
        } else {
          // 움직이는 그림 묶음(islands.js)이 React 와 틀을 다시 싣지 않고 이것을 받아 쓴다
          lines.push(
            `import * as React from 'react';`,
            `import * as ReactDOM from 'react-dom';`,
            `import * as ReactDOMClient from 'react-dom/client';`,
            `import * as jsxRuntime from 'react/jsx-runtime';`,
            `window.${RUNTIME_GLOBAL} = { React, ReactDOM, ReactDOMClient, jsxRuntime, api };`,
            `api.mount(api.fromMeta(window.${LIBRARY_GLOBAL}));`,
          );
        }
        return `${lines.join('\n')}\n`;
      }
      if (name === 'islands') {
        const files = [...new Set(ctx.islandFiles())];
        return [...files.map((f) => `import ${JSON.stringify(f)};`), `import { mountIslands } from 'paragoniahex';`, `mountIslands();`, ''].join('\n');
      }
      return undefined;
    },
    transform(code, id) {
      // island 를 paragoniahex 에서 들여온 파일만 본다(island 를 설명하는 글이나 틀 자신의 코드에 걸리지 않게)
      if (id.includes('\0') || id.includes('/node_modules/') || !code.includes('island(')) return undefined;
      if (!/import\s*\{[^}]*\bisland\b[^}]*\}\s*from\s*['"]paragoniahex['"]/.test(code)) return undefined;
      for (const m of code.matchAll(/\bisland\(\s*(['"])([^'"\n]+)\1/g)) {
        const name = m[2];
        const file = id.split('?')[0];
        const other = ctx.islands.get(name);
        if (other && other !== file) this.warn(`섬의 이름이 겹칩니다: '${name}' (${other} 와 ${file})`);
        ctx.islands.set(name, file);
      }
      return undefined;
    },
  };
}

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 쪽 하나의 문서 전체. head 에 실을 것은 주소가 이미 이 문서 기준으로 맞춰진 태그 글자들이다 */
function documentOf(page, { lang, icon }, head) {
  return [
    '<!doctype html>',
    `<html lang="${escapeHtml(lang)}">`,
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    `<title>${escapeHtml(page.title)}</title>`,
    ...(page.description ? [`<meta name="description" content="${escapeHtml(page.description)}">`] : []),
    `<link rel="icon" href="${icon ? `${page.root}${icon}` : 'data:,'}">`,
    ...head,
    '</head>',
    '<body>',
    `<div id="root" data-root="${escapeHtml(page.root)}" data-route="${escapeHtml(page.key)}">${page.html}</div>`,
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** 차례 데이터를 사람이 읽을 수 있게 적는다: 책과 챕터를 한 줄에 하나씩, 안쪽 것은 한 칸 들여서 */
function printLibrary(meta, title) {
  const j = JSON.stringify;
  const fields = (o, skip) =>
    Object.entries(o)
      .filter(([k, v]) => !skip.includes(k) && v !== undefined)
      .map(([k, v]) => `${j(k)}:${j(v)}`);
  const chapter = (c, pad) => {
    const own = fields(c, ['children']);
    if (!c.children?.length) return `${pad}{${own.join(',')}}`;
    return `${pad}{${[...own, `"children":[\n${c.children.map((x) => chapter(x, `${pad} `)).join(',\n')}\n${pad}]`].join(',')}}`;
  };
  const book = (b, pad) => {
    const parts = fields(b, ['chapters', 'books']);
    parts.push(b.chapters.length ? `"chapters":[\n${b.chapters.map((c) => chapter(c, `${pad} `)).join(',\n')}\n${pad}]` : `"chapters":[]`);
    if (b.books?.length) parts.push(`"books":[\n${b.books.map((x) => book(x, `${pad} `)).join(',\n')}\n${pad}]`);
    return `${pad}{${parts.join(',')}}`;
  };
  const top = fields(meta, ['categories', 'books']);
  top.push(`"categories":[\n${meta.categories.map((c) => ` ${j(c)}`).join(',\n')}\n]`);
  top.push(`"books":[\n${meta.books.map((b) => book(b, ' ')).join(',\n')}\n]`);
  return `/* ${title} 의 차례. ParagoniaHEX.js 의 빌드가 만든 파일이다. 책과 챕터의 제목·요약과 서로 가리키는 줄만 있고 본문은 없다. */\nwindow.${LIBRARY_GLOBAL} = {\n${top.join(',\n')}\n};\n`;
}

const stamp = (text) => createHash('sha1').update(text).digest('hex').slice(0, 10);

/**
 * 도서관을 dist/ 로 내보낸다.
 * @param {SiteOptions} [options]
 */
export async function buildSite(options) {
  const o = settle(options);
  const started = Date.now();
  const { build } = await loadVite(o.root);
  process.env.NODE_ENV ??= 'production';
  const log = (text) => console.log(`[paragoniahex] ${text}`);

  /** @type {Map<string, string>} 섬의 이름 → 그 섬을 만든 파일 */
  const islands = new Map();
  let used = new Set();
  const ctx = { ...o, dev: false, islands, meta: async () => ({}), islandFiles: () => [...used].map((name) => islands.get(name)).filter(Boolean) };
  const plugin = () => sitePlugin(ctx);

  // ---------- 1. Node 에서 돌아가는 묶음 ----------
  const work = path.join(o.root, 'node_modules', '.paragonia');
  await rm(work, { recursive: true, force: true });
  await build({
    root: o.root,
    logLevel: 'warn',
    plugins: [plugin()],
    ssr: { noExternal: ['paragoniahex'] },
    build: {
      // 진입점은 rollupOptions.input 으로 넘긴다. ssr 에 이름을 적으면 vite 가 그것을 파일 경로로 보고 프로젝트 폴더에 이어 붙인다
      ssr: true,
      outDir: work,
      emptyOutDir: true,
      copyPublicDir: false,
      rollupOptions: { input: `${VIRTUAL}server`, output: { format: 'es', entryFileNames: 'server.mjs' } },
    },
  });
  log(`본문 묶음 ${((Date.now() - started) / 1000).toFixed(1)}초`);

  // ---------- 2. 쪽 그리기 ----------
  const t2 = Date.now();
  const site = (await import(`${pathToFileURL(path.join(work, 'server.mjs')).href}?t=${started}`)).default;
  const pages = site.routes.map((route) => site.render(route));
  used = new Set();
  for (const page of pages) for (const m of page.html.matchAll(/ data-island="([^"]+)"/g)) used.add(m[1]);
  for (const name of used) if (!islands.has(name)) throw new Error(`움직이는 그림 '${name}' 을 만든 파일을 찾지 못했습니다. island('${name}', …) 의 이름을 글자 그대로 적었는지 확인해 주세요`);
  log(`쪽 ${pages.length}개를 그림 ${((Date.now() - t2) / 1000).toFixed(1)}초`);

  // ---------- 3. 브라우저에 실을 틀과 움직이는 그림 ----------
  const t3 = Date.now();
  await rm(o.outDir, { recursive: true, force: true });
  const emitted = (result) => (Array.isArray(result) ? result : [result]).flatMap((r) => r.output ?? []);
  const app = emitted(
    await build({
      root: o.root,
      logLevel: 'warn',
      plugins: [plugin()],
      build: {
        outDir: o.outDir,
        emptyOutDir: true,
        cssCodeSplit: false,
        rollupOptions: { input: `${VIRTUAL}client`, output: { format: 'iife', entryFileNames: 'assets/app.js', assetFileNames: 'assets/[name][extname]' } },
      },
    }),
  );
  const isle = used.size
    ? emitted(
        await build({
          root: o.root,
          logLevel: 'warn',
          plugins: [plugin()],
          build: {
            outDir: o.outDir,
            emptyOutDir: false,
            copyPublicDir: false,
            cssCodeSplit: false,
            rollupOptions: {
              input: `${VIRTUAL}islands`,
              external: ['react', 'react-dom', 'react-dom/client', 'react/jsx-runtime', 'paragoniahex'],
              output: {
                format: 'iife',
                entryFileNames: 'assets/islands.js',
                assetFileNames: 'assets/islands-[name][extname]',
                globals: {
                  react: `${RUNTIME_GLOBAL}.React`,
                  'react-dom': `${RUNTIME_GLOBAL}.ReactDOM`,
                  'react-dom/client': `${RUNTIME_GLOBAL}.ReactDOMClient`,
                  'react/jsx-runtime': `${RUNTIME_GLOBAL}.jsxRuntime`,
                  paragoniahex: `${RUNTIME_GLOBAL}.api`,
                },
              },
            },
          },
        }),
      )
    : [];

  log(`틀 묶기 ${((Date.now() - t3) / 1000).toFixed(1)}초`);
  const t4 = Date.now();
  const libraryJs = printLibrary(site.meta, site.meta.title);
  await writeFile(path.join(o.outDir, 'assets', 'library.js'), libraryJs);

  // 파일 이름은 늘 같고, 내용이 바뀌면 주소 끝의 ?v= 가 바뀐다(서버에 올렸을 때 브라우저가 옛 파일을 붙들지 않게)
  const css = (list) => list.filter((x) => x.type === 'asset' && x.fileName.endsWith('.css'));
  const js = (list) => list.filter((x) => x.type === 'chunk' && x.isEntry);
  const urlOf = (x) => `${x.fileName}?v=${stamp(x.type === 'chunk' ? x.code : x.source)}`;
  // 쪽마다 달라지는 것은 맨 위 폴더까지의 경로(page.root)뿐이다. 나머지 주소는 한 번만 만든다
  const links = { style: css(app).map(urlOf), script: [`assets/library.js?v=${stamp(libraryJs)}`, ...js(app).map(urlOf)], islandStyle: css(isle).map(urlOf), islandScript: js(isle).map(urlOf) };
  const headOf = (page) => [
    ...[...links.style, ...(page.islands ? links.islandStyle : [])].map((u) => `<link rel="stylesheet" href="${page.root}${u}">`),
    ...[...links.script, ...(page.islands ? links.islandScript : [])].map((u) => `<script defer src="${page.root}${u}"></script>`),
  ];
  const dirs = new Set(pages.map((p) => path.dirname(path.join(o.outDir, p.file))));
  for (const dir of dirs) await mkdir(dir, { recursive: true });
  let bytes = 0;
  // 문서가 수천 개라서 여러 개씩 한꺼번에 적는다
  for (let i = 0; i < pages.length; i += 64) {
    await Promise.all(
      pages.slice(i, i + 64).map((page) => {
        const html = documentOf(page, o, headOf(page));
        bytes += Buffer.byteLength(html);
        return writeFile(path.join(o.outDir, page.file), html);
      }),
    );
  }
  log(`문서 적기 ${((Date.now() - t4) / 1000).toFixed(1)}초`);

  for (const line of site.broken.slice(0, 20)) console.warn(`[paragoniahex] 가리키는 쪽이 없는 링크: ${line}`);
  if (site.broken.length > 20) console.warn(`[paragoniahex] … 그리고 ${site.broken.length - 20}개 더`);
  const kb = (n) => `${(n / 1024).toFixed(0)} kB`;
  const sizeOf = (x) => Buffer.byteLength(x.type === 'chunk' ? x.code : x.source);
  log(`문서 ${pages.length}개 (모두 ${(bytes / 1024 / 1024).toFixed(1)} MB, 평균 ${kb(bytes / pages.length)})`);
  for (const x of [...js(app), ...css(app), ...js(isle), ...css(isle)]) log(`${x.fileName}  ${kb(sizeOf(x))}`);
  log(`assets/library.js  ${kb(Buffer.byteLength(libraryJs))}`);
  // Node 에서 돌린 묶음은 쪽을 다 그렸으니 치운다(본문 전체가 든 큰 파일이다)
  await rm(work, { recursive: true, force: true });
  log(`${path.relative(o.root, o.outDir) || '.'}/ 에 내보냄, 모두 ${((Date.now() - started) / 1000).toFixed(1)}초`);
  return { outDir: o.outDir, pages: pages.length, broken: site.broken };
}

/**
 * dev 서버. 빌드한 결과와 같은 주소로 열리고, 쪽은 요청이 올 때 그린다. 파일을 고치면 화면을 새로 연다.
 * @param {SiteOptions} [options]
 */
export async function devSite(options) {
  const o = settle(options);
  const { createServer } = await loadVite(o.root);
  const islands = new Map();
  /** @type {import('vite').ViteDevServer} */
  let server;
  const site = async () => (await server.ssrLoadModule(`${VIRTUAL}server`)).default;
  const ctx = { ...o, dev: true, islands, meta: async () => (await site()).meta, islandFiles: () => [...islands.values()] };
  const idUrl = (name) => `/@id/__x00__${VIRTUAL}${name}`;

  const pages = {
    name: 'paragoniahex:dev',
    configureServer(s) {
      // 무엇을 고치든 화면을 통째로 다시 연다. 본문은 서버가 그린 글자라서, 고친 것을 보려면 문서를 다시 받아야 한다
      const reload = () => {
        for (const name of ['meta', 'islands']) {
          const mod = s.moduleGraph.getModuleById(`${RESOLVED}${name}`);
          if (mod) s.moduleGraph.invalidateModule(mod);
        }
        s.ws.send({ type: 'full-reload' });
      };
      s.watcher.on('change', reload);
      s.watcher.on('add', reload);
      s.watcher.on('unlink', reload);

      s.middlewares.use(async (req, res, next) => {
        const url = (req.url ?? '/').split(/[?#]/)[0];
        if (req.method !== 'GET' || !/^\/(?:index\.html)?$|^\/(?:book|read)\/.+\.html$/.test(url)) return next();
        try {
          const wanted = decodeURIComponent(url.replace(/^\//, '') || 'index.html');
          const current = await site();
          const route = current.at(wanted);
          const page = route ? current.render(route) : null;
          if (!page) {
            res.statusCode = 404;
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            return res.end(`그런 쪽이 없습니다: ${wanted}`);
          }
          const head = [`<script type="module" src="${idUrl('client')}"></script>`, ...(page.islands ? [`<script type="module" src="${idUrl('islands')}"></script>`] : [])];
          const html = await s.transformIndexHtml(url, documentOf(page, o, head));
          res.statusCode = 200;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (e) {
          s.ssrFixStacktrace(e);
          next(e);
        }
      });
    },
    // 모듈만 갈아 끼우는 일(HMR)은 하지 않는다. 위에서 화면을 통째로 다시 연다
    handleHotUpdate: () => [],
  };

  server = await createServer({
    root: o.root,
    appType: 'custom',
    plugins: [sitePlugin(ctx), pages],
    ssr: { noExternal: ['paragoniahex'] },
    server: { host: o.host, port: o.port },
  });
  await server.listen();
  server.printUrls();
  return server;
}
