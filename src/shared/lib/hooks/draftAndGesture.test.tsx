import { useLayoutEffect, useState } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { useDraftReset } from './useDraftReset';
import { useNativeCallback } from './useNativeCallback';

it('keeps edits on unrelated renders and commits only the next record when switching', () => {
  const committed = jest.fn();
  function Editor({ id, text }: { id: number; text: string }) {
    const [draft, setDraft] = useState(text);
    useDraftReset([id], () => setDraft(text), { onMount: false });
    useLayoutEffect(() => { committed(id, draft, setDraft); }, [id, draft]);
    return null;
  }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Editor id={1} text="first" />); });
  act(() => { committed.mock.calls[0][2]('my edit'); });
  act(() => tree.update(<Editor id={1} text="background refresh" />));
  expect(committed).toHaveBeenLastCalledWith(1, 'my edit', expect.any(Function));
  committed.mockClear();
  act(() => tree.update(<Editor id={2} text="second" />));
  expect(committed.mock.calls).toEqual([[2, 'second', expect.any(Function)]]);
  act(() => tree.unmount());
});

it('uses the latest committed bounds even when a native gesture retains its original listener', () => {
  const listen = jest.fn();
  function Drag({ max }: { max: number }) {
    const clamp = useNativeCallback((position: number) => Math.min(max, position));
    useLayoutEffect(() => { listen(clamp); }, [clamp]);
    return null;
  }
  let tree!: ReactTestRenderer;
  act(() => { tree = create(<Drag max={100} />); });
  const initial = listen.mock.calls[0][0];
  expect(initial(90)).toBe(90);
  act(() => tree.update(<Drag max={50} />));
  expect(listen).toHaveBeenCalledTimes(1);
  expect(initial(90)).toBe(50);
  act(() => tree.unmount());
});
