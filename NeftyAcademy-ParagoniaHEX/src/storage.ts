/**
 * localStorage에 붙는 상태. 사생활 보호 창처럼 저장소가 막혀도 화면은 그대로 돌아가야 하므로
 * 읽기·쓰기를 모두 try로 감싸고, 실패하면 메모리에서만 들고 있는다.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** 빌드 쪽(Node)에서 쪽을 그리는 중에는 저장소를 건드리지 않는다. 새 Node 는 localStorage 에 손만 대도 경고를 낸다 */
const SERVER = typeof window === 'undefined';

function read<T>(key: string, fallback: T): T {
  if (SERVER) return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  if (SERVER) return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장 못 해도 계속 */
  }
}

export function useStored<T>(key: string, fallback: T): [T, (next: T | ((prev: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback));
  // 가장 새 값. 저장은 값을 정하는 그 자리에서 바로 한다: 링크를 누르면 문서가 바뀌므로,
  // 화면을 다시 그릴 때까지 미뤄 두면 적기 전에 문서가 닫힐 수 있다
  const latest = useRef(value);

  // 다른 탭에서 바꾼 것도 따라간다.
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key !== key) return;
      latest.current = read(key, fallback);
      setValue(latest.current);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
    // fallback은 처음 값만 의미가 있다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback(
    (next: T | ((prev: T) => T)) => {
      const v = typeof next === 'function' ? (next as (p: T) => T)(latest.current) : next;
      latest.current = v;
      write(key, v);
      setValue(v);
    },
    [key],
  );
  return [value, set];
}
