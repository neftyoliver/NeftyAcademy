import { Fragment, useCallback, useState } from 'react';
import { BookPage } from './components/BookPage';
import { allBooks, flatChapters } from './components/common';
import { CategoryPicker, FrontPage } from './components/FrontPage';
import { Reader } from './components/Reader';
import { RecordChip } from './components/RecordPanel';
import { SideMenu } from './components/SideMenu';
import { TopBar } from './components/TopBar';
import { BookProvider, useBook } from './context';
import { href } from './router';
import type { Library, Route } from './types';

/**
 * 쪽 하나의 화면 전체. 문서마다 이것 하나를 그린다.
 *
 *  - route: 이 문서가 어느 쪽인가. 문서 안에서는 바뀌지 않는다(다른 쪽으로 가면 브라우저가 그 문서를 새로 연다)
 *  - body: 빌드할 때 미리 그려 둔 본문. 읽기 화면이 이것을 그대로 받아 쓴다(mount.tsx 가 문서에서 떼어 건넨다)
 *
 * 브라우저에서 쓸 때는 mount(library) 가 대신 불러 준다. 빌드는 prerender.tsx 가 같은 것을 글자(HTML)로 그린다.
 */
export function BookApp({ library, route, body }: { library: Library; route: Route; body?: DocumentFragment | null }) {
  return (
    <BookProvider library={library} body={body ?? null}>
      <Screens route={route} />
    </BookProvider>
  );
}

/** 이 쪽의 문서 제목(탭·방문 기록에 보이는 이름). 빌드가 <title> 에 적는다 */
export function titleOf(library: Library, route: Route): string {
  if (route.name === 'front') return library.title;
  const book = allBooks(library.books).find((b) => b.id === route.bookId);
  if (!book) return library.title;
  if (route.name === 'book') return `${book.title} · ${library.title}`;
  const hit = flatChapters(book).find((f) => f.chapter.id === route.chapterId);
  return hit ? `${hit.chapter.title} · ${book.title}` : library.title;
}

function Screens({ route }: { route: Route }) {
  const { findBook, findChapter, bookPath, server } = useBook();
  const [menuOpen, setMenuOpen] = useState(false);
  /** 메뉴는 처음 열 때 그린다. 차례 전체(수천 줄)가 들어 있어서, 열지 않는 쪽에서는 그리지 않는다 */
  const [menuUsed, setMenuUsed] = useState(false);
  const closeMenu = useCallback(() => setMenuOpen(false), []);
  const openMenu = useCallback(() => {
    if (menuUsed) return setMenuOpen(true);
    setMenuUsed(true);
    // 닫힌 모양으로 먼저 한 번 그려야 미끄러져 나오는 움직임이 보인다
    requestAnimationFrame(() => requestAnimationFrame(() => setMenuOpen(true)));
  }, [menuUsed]);

  // 상단바의 길: 서가 › 책 › 챕터. 마지막 것만 글자, 앞의 것들은 링크
  const crumbs = (bookId: string, last: boolean) =>
    bookPath(bookId).map((b, i, all) => (
      <Fragment key={b.id}>
        {i > 0 && <span aria-hidden="true">›</span>}
        {last && i === all.length - 1 ? <span>{b.title}</span> : <a href={href({ name: 'book', bookId: b.id })}>{b.title}</a>}
      </Fragment>
    ));

  let trail = null;
  let current: { bookId: string; chapterId?: string } | undefined;
  if (route.name === 'book') {
    current = { bookId: route.bookId };
    trail = findBook(route.bookId) ? <>{crumbs(route.bookId, true)}</> : null;
  } else if (route.name === 'read') {
    const f = findChapter(route.bookId, route.chapterId);
    current = { bookId: route.bookId, chapterId: route.chapterId };
    trail = f ? (
      <>
        {crumbs(f.book.id, false)}
        <span aria-hidden="true">›</span>
        <span>
          {f.label}. {f.chapter.title}
        </span>
      </>
    ) : null;
  }

  return (
    <div className="bf-root">
      <TopBar
        onMenu={() => (menuOpen ? closeMenu() : openMenu())}
        menuOpen={menuOpen}
        trail={trail}
        right={
          <>
            <RecordChip onMenu={openMenu} />
            {route.name === 'front' ? <CategoryPicker /> : null}
          </>
        }
      />
      {menuUsed && !server ? <SideMenu open={menuOpen} onClose={closeMenu} current={current} /> : null}
      {route.name === 'front' && <FrontPage />}
      {route.name === 'book' && <BookPage bookId={route.bookId} />}
      {route.name === 'read' && <Reader bookId={route.bookId} chapterId={route.chapterId} />}
    </div>
  );
}
