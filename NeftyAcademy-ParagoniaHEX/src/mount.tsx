/**
 * 문서를 열었을 때 틀을 붙인다. 틀 스크립트(app.js)가 맨 끝에서 한 번 부른다.
 *
 * 문서에는 빌드가 그려 둔 화면이 이미 들어 있다:
 *
 *   <div id="root" data-root="../../" data-route="read/c-basic/abi"> …상단바, 본문, 같이 보기, 이전·다음… </div>
 *
 * 그래서 스크립트가 오기 전에도 읽을 수 있다. 여기서 하는 일은
 *  1. data-route 로 이 문서가 어느 쪽인지 알고
 *  2. 본문(.bf-prose 안의 노드들)을 떼어 두었다가
 *  3. 같은 화면을 React 로 다시 그리면서 본문은 떼어 둔 것을 그대로 꽂는 것이다.
 * 본문은 다시 그려지지 않고 노드째 옮겨지므로, 본문의 크기와 상관없이 빠르고 브라우저가 맞춰 둔 스크롤 자리도 그대로다.
 */
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { BookApp } from './BookApp';
import { href, parseHash, parseRoute, setPlace } from './router';
import type { Library } from './types';

export function mount(library: Library, host: HTMLElement | null = document.getElementById('root')): void {
  if (!host) throw new Error('mount(): 틀을 붙일 자리(#root)가 문서에 없습니다');
  const route = parseRoute(host.dataset.route ?? '');
  setPlace({ root: host.dataset.root ?? '', route });

  // 예전 주소(index.html#/read/책/챕터)로 들어왔으면 그 쪽의 문서로 넘긴다
  if (window.location.hash.startsWith('#/')) {
    const old = parseHash(window.location.hash);
    if (old.name !== 'front') {
      window.location.replace(href(old));
      return;
    }
  }

  // 본문을 떼어 둔다. React 가 #root 를 비우고 다시 그릴 때 함께 지워지지 않게
  const prose = route.name === 'read' ? host.querySelector('.bf-prose[data-static]') : null;
  const body = prose ? document.createDocumentFragment() : null;
  if (prose && body) body.append(...Array.from(prose.childNodes));

  const y = window.scrollY;
  const root = createRoot(host);
  // 한 번에(그리는 도중의 화면이 보이지 않게) 그린다. 읽기 화면이 그려지면서 body 를 제자리에 꽂는다
  flushSync(() => root.render(<BookApp library={library} route={route} body={body} />));
  if (window.scrollY !== y) window.scrollTo(0, y);
}
