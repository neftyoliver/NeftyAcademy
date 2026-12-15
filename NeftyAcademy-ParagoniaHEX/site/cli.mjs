#!/usr/bin/env node
/**
 * paragoniahex build [--out dist] [--library src/library.tsx] [--style src/style.css] [--lang ko]
 * paragoniahex dev   [--host 127.0.0.1] [--port 5173] [--library …] [--style …] [--lang …]
 *
 * 도서관 프로젝트의 폴더에서 부른다(package.json 의 scripts 에 적어 두고 npm run build / npm run dev 로).
 */
import { buildSite, devSite } from './index.mjs';

const [command, ...rest] = process.argv.slice(2);
const options = {};
for (let i = 0; i < rest.length; i++) {
  const m = /^--(root|out|library|style|lang|host|port)(?:=(.*))?$/.exec(rest[i]);
  if (!m) {
    console.error(`모르는 인자입니다: ${rest[i]}`);
    process.exit(2);
  }
  const value = m[2] ?? rest[++i];
  if (value === undefined) {
    console.error(`--${m[1]} 뒤에 값이 없습니다`);
    process.exit(2);
  }
  options[m[1] === 'out' ? 'outDir' : m[1]] = m[1] === 'port' ? Number(value) : value;
}

try {
  if (command === 'build') await buildSite(options);
  else if (command === 'dev') await devSite(options);
  else {
    console.error('쓰는 법: paragoniahex build | paragoniahex dev');
    process.exit(2);
  }
} catch (e) {
  console.error(e instanceof Error ? (e.stack ?? e.message) : e);
  process.exit(1);
}
