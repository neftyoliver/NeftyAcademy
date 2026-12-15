import { useEffect, useRef, useState } from 'react';
import { bookColor, useBook } from '../context';
import { href } from '../router';
import type { Book } from '../types';
import { allBooks, flatChapters } from './common';
import { RecordPanel } from './RecordPanel';

/**
 * 왼쪽에서 내려오는 메뉴. 상단바와 다른 빛깔의 반투명 판.
 * 차례 / 북마크 / 줄친 곳 세 묶음이 접혔다 펴진다.
 */
export function SideMenu({ open, onClose, current }: { open: boolean; onClose: () => void; current?: { bookId: string; chapterId?: string } }) {
  const { library, bookmarks, marks, removeMark, findChapter, record } = useBook();
  const panel = useRef<HTMLElement>(null);
  // 열람 기록 묶음: 손볼 것이 있으면(세이브 파일을 정해야 하거나 다시 이어야 하면) 펴 두고, 그 밖에는 사용자가 편 대로 둔다
  const needsCare = record.status === 'pick' || record.status === 'locked' || record.status === 'error';
  const [recordOpen, setRecordOpen] = useState(needsCare);
  useEffect(() => {
    if (needsCare) setRecordOpen(true);
  }, [needsCare]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('hashchange', onClose);
    panel.current?.querySelector<HTMLElement>('a, button')?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('hashchange', onClose);
    };
  }, [open, onClose]);

  return (
    <>
      <div className={`bf-scrim${open ? ' is-open' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside ref={panel} className={`bf-sidemenu${open ? ' is-open' : ''}`} aria-label="메뉴" aria-hidden={!open} inert={!open}>
        <details open>
          <summary>차례</summary>
          {library.books.map((book) => (
            <MenuBook key={book.id} book={book} current={current} />
          ))}
        </details>

        <details open={bookmarks.length > 0}>
          <summary>북마크 <span className="bf-count">{bookmarks.length}</span></summary>
          {bookmarks.length === 0 ? (
            <p className="bf-empty">읽기 화면 위쪽의 책갈피 단추로 지금 단락을 꽂아 둘 수 있습니다.</p>
          ) : (
            <ul className="bf-menu-list">
              {[...bookmarks]
                .sort((a, b) => b.at - a.at)
                .map((b) => {
                  const found = findChapter(b.bookId, b.chapterId);
                  return (
                    <li key={`${b.bookId}/${b.chapterId}/${b.section}`}>
                      <a href={href({ name: 'read', bookId: b.bookId, chapterId: b.chapterId, section: b.section < 0 ? undefined : b.section })}>
                        <small>{found ? `${found.book.title} · ${found.label}` : '사라진 챕터'}</small>
                        {b.label}
                      </a>
                    </li>
                  );
                })}
            </ul>
          )}
        </details>

        <details open={recordOpen} onToggle={(e) => setRecordOpen(e.currentTarget.open)}>
          <summary>
            열람 기록 <span className="bf-count">{record.status === 'ready' ? '켜짐' : record.status === 'off' || record.status === 'unsupported' ? '꺼짐' : '이어야 함'}</span>
          </summary>
          <RecordPanel />
        </details>

        <details open={marks.length > 0}>
          <summary>줄친 곳 <span className="bf-count">{marks.length}</span></summary>
          {marks.length === 0 ? (
            <p className="bf-empty">본문을 드래그해 고른 뒤 「줄치기」를 누르면 여기에 모입니다.</p>
          ) : (
            <ul className="bf-menu-list">
              {[...marks]
                .sort((a, b) => b.at - a.at)
                .map((m) => {
                  const found = findChapter(m.bookId, m.chapterId);
                  return (
                    <li key={m.id} className="bf-mark-item">
                      <a href={href({ name: 'read', bookId: m.bookId, chapterId: m.chapterId })}>
                        <small>{found ? `${found.book.title} · ${found.chapter.title}` : '사라진 챕터'}</small>
                        <span className="bf-mark-text">{m.text.length > 80 ? `${m.text.slice(0, 80)}…` : m.text}</span>
                      </a>
                      <button type="button" className="bf-x" aria-label="줄 지우기" onClick={() => removeMark(m.id)}>
                        ×
                      </button>
                    </li>
                  );
                })}
            </ul>
          )}
        </details>
      </aside>
    </>
  );
}

/** 메뉴의 책 한 권. 서가면 안쪽 책들이 한 단 들어가서 나온다. 지금 읽는 책이 이 안에 있으면 펴 둔다. */
function MenuBook({ book, current }: { book: Book; current?: { bookId: string; chapterId?: string } }) {
  const { library } = useBook();
  const inside = current ? allBooks([book]).some((b) => b.id === current.bookId) : false;
  // 펴지 않은 책의 차례는 그리지 않는다. 책이 수백 권이면 접혀 있는 줄만 수천 개가 된다
  const [open, setOpen] = useState(inside);
  return (
    <details className="bf-menu-book" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="bf-dot" style={{ background: bookColor(library, book) }} />
        {book.title}
      </summary>
      {open && book.chapters.length > 0 ? (
        <ol className="bf-menu-chapters">
          {flatChapters(book).map(({ chapter: ch, label, depth }) => (
            <li key={ch.id} className={depth ? 'bf-sub' : undefined}>
              <a
                href={href({ name: 'read', bookId: book.id, chapterId: ch.id })}
                aria-current={current?.bookId === book.id && current.chapterId === ch.id ? 'page' : undefined}
                className={ch.draft ? 'is-draft' : undefined}
              >
                <span className="bf-num">{label}</span>
                {ch.title}
              </a>
            </li>
          ))}
        </ol>
      ) : null}
      {open && book.books?.length ? (
        <div className="bf-menu-inner">
          <a className="bf-menu-open" href={href({ name: 'book', bookId: book.id })}>
            라이브러리 열기
          </a>
          {book.books.map((b) => (
            <MenuBook key={b.id} book={b} current={current} />
          ))}
        </div>
      ) : null}
    </details>
  );
}
