/**
 * 움직이는 그림(섬). 본문은 빌드할 때 글자(HTML)로 굳어서, 그 안의 컴포넌트는 브라우저에서 다시 그려지지 않는다.
 * 단추를 누르면 바뀌는 그림처럼 상태가 있는 컴포넌트만 이것으로 감싸 두면, 그 쪽을 열었을 때 그 자리에서 살아난다.
 *
 *   function TuringStepperView() { const [m, setM] = useState(…); … }
 *   export const TuringStepper = island('TuringStepper', TuringStepperView);
 *
 * 본문에서는 전과 똑같이 <TuringStepper /> 로 쓴다.
 *
 *  - 빌드: 처음 모습을 글자로 그리고, 바깥에 이름표(data-island)와 받은 값(data-props)을 적어 둔다
 *  - 브라우저: 섬들을 모은 스크립트(islands.js)가 이름표를 보고 그 자리에 컴포넌트를 다시 그린다
 *
 * 받는 값(props)은 JSON 으로 적을 수 있는 것만 된다(글자, 수, 배열, 객체). 함수나 children 은 넘어가지 않는다.
 * 이름은 도서관 안에서 겹치지 않게 짓는다. 상태가 없는 그림(SVG 를 그리기만 하는 것)은 감쌀 필요가 없다.
 */
import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';

// 받는 값의 모양은 섬마다 다르다. 이름표로 찾아 쓰는 자리라서 여기서는 묻지 않는다
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const registry = new Map<string, ComponentType<any>>();

export function island<P extends object>(name: string, Component: ComponentType<P>): ComponentType<P> {
  registry.set(name, Component);
  function Island(props: P) {
    // 브라우저에서 그리는 중이면(섬이 살아난 뒤, 또는 본문을 브라우저에서 그리는 경우) 그냥 그린다
    if (typeof document !== 'undefined') return <Component {...props} />;
    return (
      <div data-island={name} data-props={JSON.stringify(props)} style={{ display: 'contents' }}>
        <Component {...props} />
      </div>
    );
  }
  Island.displayName = `island(${name})`;
  return Island;
}

/** 문서에 있는 섬들을 살린다. islands.js 가 불린다. 이미 살린 섬은 건너뛴다 */
export function mountIslands(scope: ParentNode = document): void {
  for (const el of scope.querySelectorAll<HTMLElement>('[data-island]')) {
    if (el.dataset.mounted) continue;
    const Component = registry.get(el.dataset.island ?? '');
    if (!Component) continue;
    let props: object = {};
    try {
      props = JSON.parse(el.dataset.props || '{}') as object;
    } catch {
      /* 값을 읽지 못하면 기본값으로 그린다 */
    }
    el.dataset.mounted = '1';
    createRoot(el).render(<Component {...props} />);
  }
}
