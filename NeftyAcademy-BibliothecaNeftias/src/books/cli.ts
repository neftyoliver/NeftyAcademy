/**
 * 명령줄: 명령을 이어 치고, 파이프로 넘기고, 정규식으로 거르고, 스크립트로 굳히기까지.
 * 쪽마다 bash(맥·리눅스·MSYS2)와 PowerShell을 나란히 둔다. 마지막 장은 실제로 겪은 일(catwalk 개발 환경 설치)을 사례로 쓴다.
 * 「컴퓨터의 입문」의 「리눅스 명령어와 POSIX」(basics/commands)가 명령 하나하나를 다룬다면, 이 책은 명령을 엮는 법을 다룬다.
 */
import { book } from './outline';

export const cli = book('cli', '명령줄', '이어 치고, 넘기고, 거르고, 스크립트로 굳히기', 'intro', `
shell             셸이 하는 일
  sh-terminal       터미널, 셸, 프로그램
  sh-anatomy        명령의 생김새: 이름, 옵션, 인수
  sh-path           PATH와 명령을 찾는 순서
  sh-help           도움말 읽기: man, --help, Get-Help
  sh-kinds          셸의 종류: sh, bash, zsh, PowerShell, cmd
chain             이어 치기
  ch-semicolon      ;로 차례대로
  ch-and-or         &&와 ||
  ch-exit-code      종료 코드: $?와 $LASTEXITCODE
  ch-group          묶기: { }와 ( )
pipes             흐름 잇기
  pp-streams        표준 입력, 표준 출력, 표준 오류
  pp-pipe           파이프 |
  pp-redirect       리디렉션: >, >>, <
  pp-stderr         오류 흐름 다루기: 2>와 2>&1
  pp-tee            tee와 히어 독
filter            거르기
  ft-grep           grep
  ft-rg             ripgrep
  ft-head-tail      head와 tail
  ft-sort-uniq      sort와 uniq
  ft-wc-cut         wc와 cut
regex             정규식
  rx-literal        글자 그대로와 특수 문자
  rx-class          문자 집합: [abc]와 \\d
  rx-repeat         반복: *, +, ?, {n,m}
  rx-anchor         자리: ^, $, \\b
  rx-group          묶음과 캡처, 뒤 참조
  rx-greedy         욕심 많은 반복과 게으른 반복
  rx-flavors        도구마다 다른 정규식: BRE, ERE, PCRE, .NET
find              찾아서 넘기기
  fd-find           find
  fd-xargs          xargs
  fd-subst          명령 치환 $( )
  fd-loop           for와 while read
quoting           따옴표
  qt-bash           bash의 작은따옴표와 큰따옴표
  qt-expand         변수 펼치기와 단어 쪼개기
  qt-escape         이스케이프와 백슬래시
  qt-powershell     PowerShell의 따옴표
  qt-native         PowerShell 5.1이 외부 프로그램에 넘기는 인수
rewrite           고쳐 쓰기
  rw-sed            sed
  rw-awk            awk
  rw-jq             jq로 JSON 다루기
powershell        PowerShell
  ps-objects        글자가 아니라 객체가 흐르는 파이프라인
  ps-cmdlets        동사-명사 명령과 별명
  ps-select-where   Select-Object와 Where-Object
  ps-json           ConvertFrom-Json과 ConvertTo-Json
  ps-side-by-side   같은 일을 bash와 나란히
script            스크립트로 굳히기
  sc-first          첫 스크립트: 셔뱅과 실행 권한
  sc-strict         set -euo pipefail
  sc-args           인수 받기
  sc-ps1            PowerShell 스크립트와 실행 정책
  sc-idempotent     다시 돌려도 안전하게
investigate       조사하는 습관
  iv-logs           추측 전에 기록 보기
  iv-error-codes    오류 코드 풀기: 부호, 16진수, 소스에서 찾기
  iv-verify         고친 뒤 확인하는 명령
  iv-case           사례: catwalk 개발 환경 설치에서 생긴 두 실패
`);
