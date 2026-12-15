import type { ViteDevServer } from 'vite';

export interface SiteOptions {
  /** 도서관 프로젝트 폴더. 기본은 지금 폴더 */
  root?: string;
  /** Library 객체를 `library` 라는 이름으로 내보내는 파일. 기본 src/library.tsx */
  library?: string;
  /** 도서관만의 모양(CSS). 기본 src/style.css (있을 때만) */
  style?: string;
  /** 결과를 둘 폴더. 기본 dist */
  outDir?: string;
  /** 문서의 언어(<html lang>). 기본 ko */
  lang?: string;
  /** dev 서버가 들을 주소 */
  host?: string;
  /** dev 서버의 포트 */
  port?: number;
}

/** 도서관을 쪽마다 HTML 한 장으로 내보낸다 */
export function buildSite(options?: SiteOptions): Promise<{ outDir: string; pages: number; broken: string[] }>;

/** 빌드한 결과와 같은 주소로 열리는 dev 서버를 띄운다 */
export function devSite(options?: SiteOptions): Promise<ViteDevServer>;
