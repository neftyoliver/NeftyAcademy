/**
 * 빌드 쪽(Node)에서 쪽을 글자(HTML)로 그린다. 브라우저에는 실리지 않는 파일이다.
 *
 *   const site = prerender(library);
 *   site.routes            모든 쪽: 앞표지, 책마다 하나, 챕터마다 하나(아직 안 쓴 챕터도 "준비 중" 쪽이 있다)
 *   site.at(file)          파일 이름으로 쪽 찾기
 *   site.render(route)     그 쪽의 #root 안에 들어갈 HTML 과 제목 따위
 *   site.meta              틀 스크립트에 실을 차례 데이터(본문 없음)
 *
 * 문서의 겉(<html>, <head>, 스크립트 태그)은 site/index.mjs 가 씌운다. 어느 파일을 어디에 두는지는 그쪽이 안다.
 */
import { renderToStaticMarkup } from 'react-dom/server';
import { BookApp, titleOf } from './BookApp';
import { allBooks, flatChapters } from './components/common';
import { BODY_END, BODY_START, toMeta, type LibraryMeta } from './meta';
import { buildRefs, type RefIndex } from './refs';
import { fileOf, href, parseHash, rootOf, routeKey, setPlace } from './router';
import type { Library, Route } from './types';

export interface RenderedPage {
  route: Route;
  /** 맨 위 폴더에서 본 파일 경로. 주소와 달리 퍼센트로 바꾸지 않은 그대로의 이름이다: read/c-basic/abi.html */
  file: string;
  /** 이 문서에서 맨 위 폴더까지의 상대 경로 */
  root: string;
  /** 문서에 적어 둘 자리(data-route) */
  key: string;
  title: string;
  description?: string;
  /** #root 안에 들어갈 HTML */
  html: string;
  /** 움직이는 그림(섬)이 있는 쪽인가. 있으면 islands.js 를 함께 싣는다 */
  islands: boolean;
}

export interface Site {
  meta: LibraryMeta;
  routes: Route[];
  /** 파일 이름(read/c-basic/abi.html)으로 쪽을 찾는다. dev 서버가 요청받은 주소를 쪽으로 바꿀 때 쓴다 */
  at: (file: string) => Route | undefined;
  render: (route: Route) => RenderedPage;
  /** 본문의 링크 가운데 가리키는 쪽이 없는 것: '어느 쪽 → 적힌 주소' */
  broken: string[];
}

/** 윈도우의 파일 이름에 쓸 수 없는 글자와 제어 문자 */
const BAD_NAME = /[<>:"/\\|?*\u0000-\u001f]|^\.+$|[. ]$/;

const escapeAttr = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** 태그 글자(<a …>)에서 속성 하나의 값을 읽는다. React 가 그린 태그라서 값은 늘 큰따옴표 안에 있다 */
function attr(tag: string, name: string): string | undefined {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? m[1] : undefined;
}

/** 태그에 속성을 넣거나 바꾼다. value 는 이미 속성에 넣을 수 있게 바꾼 글자여야 한다 */
function setAttr(tag: string, name: string, value: string): string {
  const pattern = new RegExp(`(\\s${name}=")[^"]*(")`);
  if (pattern.test(tag)) return tag.replace(pattern, (_, a: string, b: string) => `${a}${value}${b}`);
  return tag.replace(/\s*\/?>$/, (end) => ` ${name}="${value}"${end.trim()}`);
}

/**
 * 그려진 본문을 손본다.
 *  - 단락(h2)에 id 를 준다: s0, s1, … 주소 끝의 #s3 으로 그 단락에 바로 갈 수 있다
 *  - 예전 표기(#/read/책/챕터)로 적힌 링크를 진짜 주소로 바꾸고, 올리면 보이는 이름표를 단다
 *  - 바깥(http, https)으로 나가는 링크는 새 탭에서 열리게 하고 표시(bf-ext)를 붙인다
 * 글자를 고치지는 않는다(줄치기의 자리가 본문의 글자 순서로 적혀 있어서).
 */
function fixBody(html: string, from: string, at: RefIndex['at'], broken: string[]): string {
  let n = 0;
  let out = html.replace(/<h2(?=[\s>])[^>]*>/g, (tag) => {
    const id = `s${n++}`;
    return attr(tag, 'id') === undefined ? setAttr(tag, 'id', id) : tag;
  });
  out = out.replace(/<a(?=[\s>])[^>]*>/g, (tag) => {
    const target = attr(tag, 'href');
    if (target === undefined) return tag;
    if (target.startsWith('#/')) {
      const route = parseHash(target.replace(/&amp;/g, '&'));
      let next = setAttr(tag, 'href', escapeAttr(href(route)));
      if (route.name === 'read') {
        const t = at.get(`${route.bookId}/${route.chapterId}`);
        if (!t) broken.push(`${from} → ${target}`);
        else if (attr(tag, 'title') === undefined) next = setAttr(next, 'title', escapeAttr(`${t.book.title} › ${t.label} ${t.chapter.title}`));
      }
      return next;
    }
    if (/^(?:https?:)?\/\//i.test(target)) {
      const cls = attr(tag, 'class');
      if (cls?.split(/\s+/).includes('bf-ext')) return tag;
      let next = setAttr(tag, 'class', cls ? `${cls} bf-ext` : 'bf-ext');
      next = setAttr(next, 'target', '_blank');
      next = setAttr(next, 'rel', 'noopener noreferrer');
      if (attr(tag, 'title') === undefined) next = setAttr(next, 'title', '바깥 링크 (새 탭에서 열립니다)');
      return next;
    }
    return tag;
  });
  return out;
}

export function prerender(library: Library): Site {
  const books = allBooks(library.books);
  const refs = buildRefs(library);
  const broken: string[] = [];

  const routes: Route[] = [{ name: 'front' }];
  const byFile = new Map<string, Route>([['index.html', routes[0]!]]);
  const seen = new Map<string, string>();
  const claim = (route: Route, what: string): void => {
    const file = fileOf(route);
    // 윈도우와 맥의 파일 이름은 대소문자를 가리지 않는다. 글자만 다른 두 id 는 같은 파일이 되어 버린다
    const low = file.toLowerCase();
    const other = seen.get(low);
    if (other) throw new Error(`쪽의 파일 이름이 겹칩니다: ${what} 와 ${other} (${file})`);
    seen.set(low, what);
    routes.push(route);
    byFile.set(file, route);
  };
  for (const book of books) {
    if (BAD_NAME.test(book.id)) throw new Error(`책 id 에 파일 이름으로 쓸 수 없는 글자가 있습니다: ${book.id}`);
    claim({ name: 'book', bookId: book.id }, `책 ${book.id}`);
    for (const { chapter } of flatChapters(book)) {
      if (BAD_NAME.test(chapter.id)) throw new Error(`챕터 id 에 파일 이름으로 쓸 수 없는 글자가 있습니다: ${book.id}/${chapter.id}`);
      claim({ name: 'read', bookId: book.id, chapterId: chapter.id }, `${book.id}/${chapter.id}`);
    }
  }

  const render = (route: Route): RenderedPage => {
    const root = rootOf(route);
    // href() 가 이 쪽에서 본 상대 주소를 내도록 자리를 먼저 정한다. 그리는 일은 한 번에 한 쪽씩이라 섞이지 않는다
    setPlace({ root, route });
    let html: string;
    try {
      html = renderToStaticMarkup(<BookApp library={library} route={route} />);
    } catch (e) {
      // 어느 쪽을 그리다 멈췄는지 알 수 있게 쪽의 이름을 붙인다
      throw new Error(`${fileOf(route)} 을 그리지 못했습니다: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
    }
    const a = html.indexOf(BODY_START);
    const b = html.indexOf(BODY_END);
    if (a >= 0 && b > a) {
      const key = route.name === 'read' ? `${route.bookId}/${route.chapterId}` : routeKey(route);
      html = html.slice(0, a) + fixBody(html.slice(a + BODY_START.length, b), key, refs.at, broken) + html.slice(b + BODY_END.length);
    }
    const chapter = route.name === 'read' ? refs.at.get(`${route.bookId}/${route.chapterId}`)?.chapter : undefined;
    const book = route.name === 'book' ? books.find((x) => x.id === route.bookId) : undefined;
    return {
      route,
      file: fileOf(route),
      root,
      key: routeKey(route),
      title: titleOf(library, route),
      description: chapter?.summary ?? book?.subtitle ?? (route.name === 'front' ? library.subtitle : undefined),
      html,
      islands: html.includes(' data-island="'),
    };
  };

  return { meta: toMeta(library), routes, at: (file) => byFile.get(file), render, broken };
}
