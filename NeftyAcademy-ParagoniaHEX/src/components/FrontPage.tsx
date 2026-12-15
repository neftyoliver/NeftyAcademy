import { useBook } from '../context';
import { href } from '../router';
import type { Book, FrontView } from '../types';
import { GalleryView } from './GalleryView';
import { ListView } from './ListView';
import { TopView } from './TopView';
import { WebView } from './WebView';

const VIEWS: { id: FrontView; label: string }[] = [
  { id: 'web', label: '지도' },
  { id: 'list', label: '목록' },
  { id: 'gallery', label: '갤러리' },
  { id: 'top', label: '자주 본 쪽' },
];

/** 카테고리 고르기. 어느 보기에서든 늘 보이도록 상단바 오른쪽에 들어간다. */
export function CategoryPicker() {
  const { library, category, setCategory } = useBook();
  return (
    <label className="bf-select">
      <span className="bf-sr">카테고리</span>
      <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="카테고리">
        <option value="">모든 카테고리</option>
        {library.categories.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * 빌드가 문서에 적어 두는 책 목록. 지도·목록·갤러리는 브라우저에서 그려지므로(저장해 둔 보기와 화면 크기에 달렸다),
 * 스크립트가 오기 전이나 스크립트 없이 연 문서에는 이 목록이 보인다. 틀이 붙으면 고른 보기로 바뀐다.
 */
function StaticShelf({ books }: { books: Book[] }) {
  return (
    <ul className="bf-static-shelf">
      {books.map((b) => (
        <li key={b.id}>
          <a href={href({ name: 'book', bookId: b.id })}>{b.title}</a>
          {b.subtitle ? <span> {b.subtitle}</span> : null}
        </li>
      ))}
    </ul>
  );
}

/** 책 여러 권을 지도·목록·갤러리 가운데 고른 보기로 보여 준다. 앞표지와 서가(책 속의 책) 쪽이 함께 쓴다. */
export function Shelf({ books, tabs }: { books: Book[]; tabs?: boolean }) {
  const { view, setView, server } = useBook();
  if (server) return <StaticShelf books={books} />;
  return (
    <>
      {tabs ? <ViewTabs /> : null}
      <section className="bf-front-view" role="tabpanel">
        {view === 'web' ? <WebView books={books} /> : view === 'list' ? <ListView books={books} /> : view === 'top' ? <TopView books={books} /> : <GalleryView books={books} />}
      </section>
    </>
  );

  function ViewTabs() {
    return (
      <div className="bf-tabs" role="tablist" aria-label="보기">
        {VIEWS.map((v) => (
          <button key={v.id} type="button" role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
    );
  }
}

export function FrontPage() {
  const { library, view, setView, category, server } = useBook();
  const books = category ? library.books.filter((b) => b.category === category) : library.books;

  return (
    <main className="bf-front">
      <div className="bf-front-head">
        <div>
          <h1>{library.title}</h1>
          {library.subtitle ? <p className="bf-lead">{library.subtitle}</p> : null}
        </div>
        {server ? null : (
          <div className="bf-tabs" role="tablist" aria-label="보기">
            {VIEWS.map((v) => (
              <button key={v.id} type="button" role="tab" aria-selected={view === v.id} onClick={() => setView(v.id)}>
                {v.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <Shelf books={books} />

      {library.footer ? <footer className="bf-footer">{library.footer}</footer> : null}
    </main>
  );
}
