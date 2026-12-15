import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// 예시 책. `npm run dev`로 띄우고 `npm run build:demo`로 demo/dist/ 에 내보낸다(쪽마다 HTML 한 장).
// 예시가 쓰는 'paragoniahex' 는 바로 이 패키지다(package.json 의 exports 덕분에 자기 이름으로 자기를 들여올 수 있다).
export default defineConfig({
  plugins: [react()],
  build: { minify: false, cssMinify: false },
});
