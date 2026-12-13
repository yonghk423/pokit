import { memo } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CalendarShelf } from './StoreShelf';

it('builds each preview only on first visit and exposes one active list', () => {
  const renders: number[] = [];
  const Preview = memo(function Preview({ id }: { id: number }) {
    renders.push(id);
    return null;
  });
  const shelves = (active: number) => <>{[0, 1, 2].map(id =>
    <CalendarShelf key={id} active={active === id}><Preview id={id} /></CalendarShelf>
  )}</>;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(shelves(0)); });
  expect(renders).toEqual([0]);
  for (const index of [1, 2, 0, 2, 1, 0]) {
    act(() => tree.update(shelves(index)));
    const active = tree.root.findByProps({ testID: 'store-product-list' });
    expect(active.findByProps({ id: index })).toBeDefined();
  }
  expect(renders).toEqual([0, 1, 2]);
  act(() => tree.unmount());
});
