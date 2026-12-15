/**
 * 주소. 쪽마다 문서(HTML 파일)가 하나이고, 주소는 그 파일의 경로다.
 *
 *   index.html                       앞표지
 *   book/<책>.html                   책 차례
 *   read/<책>/<챕터>.html            읽기
 *   read/<책>/<챕터>.html#s<n>       읽기, n번째 단락으로 이동(본문 h2 의 id 가 s0, s1, … 이다)
 *
 * 링크를 누르면 화면을 고쳐 그리는 것이 아니라 브라우저가 그 문서를 새로 연다.
 * 링크는 모두 지금 문서에서 본 상대 경로라서, 폴더째 file:// 로 열어도, 서버의 어느 아래 경로에 올려도 그대로 돈다.
 * 폴더 주소(…/)가 아니라 index.html 까지 적는 것도 file:// 때문이다(폴더를 열면 파일 목록이 나온다).
 *
 * 예전에는 HTML 한 파일 안에서 해시(#/read/책/챕터)로 움직였다. 그 표기는 본문 링크를 적는 법으로 남아 있고
 * (빌드할 때 위의 주소로 바뀐다), 예전 주소로 들어온 사람은 앞표지가 새 주소로 넘겨 준다.
 */
import type { Route } from './types';

/** 지금 문서가 어디인가. root 는 이 문서에서 맨 위 폴더까지의 상대 경로('' · '../' · '../../') */
export interface Place {
  root: string;
  route: Route;
}

let place: Place = { root: '', route: { name: 'front' } };

/** 지금 문서의 자리를 정한다. 문서를 열 때 한 번(mount), 그리고 빌드에서 쪽을 그리기 직전에 부른다 */
export function setPlace(next: Place): void {
  place = next;
}

export function currentRoute(): Route {
  return place.route;
}

/** 맨 위 폴더에서 본 이 쪽의 경로. 단락 번호는 넣지 않는다 */
export function pathOf(route: Route): string {
  const enc = encodeURIComponent;
  switch (route.name) {
    case 'front':
      return 'index.html';
    case 'book':
      return `book/${enc(route.bookId)}.html`;
    case 'read':
      return `read/${enc(route.bookId)}/${enc(route.chapterId)}.html`;
  }
}

/** 맨 위 폴더에서 본 이 쪽의 파일 이름. pathOf 와 같되 주소용으로 바꾸지(%XX) 않은 그대로다. 빌드가 파일을 적을 때 쓴다 */
export function fileOf(route: Route): string {
  switch (route.name) {
    case 'front':
      return 'index.html';
    case 'book':
      return `book/${route.bookId}.html`;
    case 'read':
      return `read/${route.bookId}/${route.chapterId}.html`;
  }
}

/** 이 쪽의 문서에서 맨 위 폴더까지 올라가는 상대 경로 */
export function rootOf(route: Route): string {
  return route.name === 'front' ? '' : route.name === 'book' ? '../' : '../../';
}

/** 지금 문서에서 그 쪽으로 가는 주소 */
export function href(route: Route): string {
  const section = route.name === 'read' && route.section !== undefined ? `#s${route.section}` : '';
  return `${place.root}${pathOf(route)}${section}`;
}

export function navigate(route: Route): void {
  window.location.href = href(route);
}

/** 문서에 적어 둔 자리(data-route="read/책/챕터")를 읽는다. pathOf 에서 .html 을 뗀 모양이다 */
export function parseRoute(text: string): Route {
  const parts = text.split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'book' && parts[1]) return { name: 'book', bookId: parts[1] };
  if (parts[0] === 'read' && parts[1] && parts[2]) return { name: 'read', bookId: parts[1], chapterId: parts[2] };
  return { name: 'front' };
}

/** pathOf 의 반대쪽: 문서에 적는 자리 */
export function routeKey(route: Route): string {
  return pathOf(route).replace(/\.html$/, '');
}

/**
 * 예전 해시 주소(#/book/책, #/read/책/챕터, #/read/책/챕터/n)를 읽는다.
 * 본문에 링크를 적을 때는 지금도 이 표기를 쓴다: [ABI](#/read/c-basic/abi)
 */
export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  if (parts[0] === 'book' && parts[1]) return { name: 'book', bookId: parts[1] };
  if (parts[0] === 'read' && parts[1] && parts[2]) {
    const n = parts[3] === undefined ? undefined : Number(parts[3]);
    return { name: 'read', bookId: parts[1], chapterId: parts[2], section: Number.isInteger(n) ? n : undefined };
  }
  return { name: 'front' };
}
