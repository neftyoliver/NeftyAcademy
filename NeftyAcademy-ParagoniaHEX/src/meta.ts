/**
 * 차례 데이터: Library 에서 본문(Content)만 뺀 것.
 *
 * 쪽마다 문서가 따로 있으니, 브라우저가 받는 틀 스크립트에는 본문이 들어가지 않는다. 들어가는 것은 이 차례뿐이다:
 * 책과 챕터의 id·제목·요약, 그리고 어느 쪽이 어느 쪽을 가리키는지(links). 지도, 메뉴, 이전·다음, 「같이 보기」가 이것으로 그려진다.
 * 본문은 그 쪽의 HTML 안에 글자로 들어 있고, 읽기 화면이 그것을 그대로 받아 쓴다.
 *
 * 빌드(Node)에서 toMeta 로 만들어 JSON 으로 적고, 브라우저에서 fromMeta 로 다시 Library 모양으로 되돌린다.
 */
import type { Book, Category, Chapter, Library } from './types';

export interface ChapterMeta {
  id: string;
  title: string;
  summary?: string;
  draft?: true;
  /** 본문이 있는 쪽(그 쪽의 HTML 에 미리 그려져 있다) */
  page?: true;
  links?: string[];
  children?: ChapterMeta[];
}

export interface BookMeta {
  id: string;
  title: string;
  subtitle?: string;
  category: string;
  color?: string;
  firstNumber?: number;
  chapters: ChapterMeta[];
  books?: BookMeta[];
}

export interface LibraryMeta {
  title: string;
  subtitle?: string;
  categories: Category[];
  books: BookMeta[];
  storageKey: string;
  /** 글자로 적은 바닥글만 넘어간다 */
  footer?: string;
}

/**
 * 본문이 미리 그려져 있다는 표시. 브라우저에서는 본문 컴포넌트 대신 이것이 Chapter.Content 자리에 들어간다.
 * 그려질 일은 없다: 읽기 화면은 Content 가 이것이면 문서에 이미 있는 본문을 받아 쓴다.
 */
export function StaticPage(): null {
  return null;
}

/**
 * 빌드에서 본문의 앞뒤에 끼워 두는 표시. 다 그린 뒤 이 사이만 잘라 손보고(링크 주소, 단락 id) 표시는 지운다.
 * 본문에 나올 리 없는 글자(U+E000 대의 사용자 정의 영역)로 적는다.
 */
export const BODY_START = 'paragonia-body';
export const BODY_END = 'paragonia-body';

function chapterMeta(c: Chapter): ChapterMeta {
  const out: ChapterMeta = { id: c.id, title: c.title };
  if (c.summary) out.summary = c.summary;
  if (c.draft) out.draft = true;
  if (c.Content) out.page = true;
  if (c.links?.length) out.links = [...new Set(c.links)];
  if (c.children?.length) out.children = c.children.map(chapterMeta);
  return out;
}

function bookMeta(b: Book): BookMeta {
  const out: BookMeta = { id: b.id, title: b.title, category: b.category, chapters: b.chapters.map(chapterMeta) };
  if (b.subtitle) out.subtitle = b.subtitle;
  if (b.color) out.color = b.color;
  if (b.firstNumber !== undefined) out.firstNumber = b.firstNumber;
  if (b.books?.length) out.books = b.books.map(bookMeta);
  return out;
}

export function toMeta(library: Library): LibraryMeta {
  const out: LibraryMeta = { title: library.title, categories: library.categories, books: library.books.map(bookMeta), storageKey: library.storageKey };
  if (library.subtitle) out.subtitle = library.subtitle;
  if (typeof library.footer === 'string') out.footer = library.footer;
  return out;
}

function chapterOf(m: ChapterMeta): Chapter {
  return {
    id: m.id,
    title: m.title,
    summary: m.summary,
    draft: m.draft,
    Content: m.page ? StaticPage : undefined,
    links: m.links,
    children: m.children?.map(chapterOf),
  };
}

function bookOf(m: BookMeta): Book {
  return { id: m.id, title: m.title, subtitle: m.subtitle, category: m.category, color: m.color, firstNumber: m.firstNumber, chapters: m.chapters.map(chapterOf), books: m.books?.map(bookOf) };
}

export function fromMeta(meta: LibraryMeta): Library {
  return { title: meta.title, subtitle: meta.subtitle, categories: meta.categories, books: meta.books.map(bookOf), storageKey: meta.storageKey, footer: meta.footer };
}
