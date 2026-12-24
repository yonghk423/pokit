import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import * as previews from '../lib/heroPhotoPreview';
import { HeroCalendarPhoto } from './HeroCalendarPhoto';
import { CalendarWidgetRenderReadyContext, CalendarWidgetTrackPhotoContext } from '../model/calendarWidgetRenderReady';

it('keeps a displayed photo visible on rerenders and waits for the replacement to display', () => {
  const ready = jest.fn();
  const render = (uri: string) => <CalendarWidgetRenderReadyContext.Provider value={ready}><HeroCalendarPhoto uri={uri} /></CalendarWidgetRenderReadyContext.Provider>;
  let tree!: ReactTestRenderer;
  act(() => { tree = create(render('file:///first.jpg')); });
  const image = () => tree.root.findAll(node => !!node.props.onDisplay && !!node.props.source)[0];
  expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' }).length).toBeGreaterThan(0);
  act(() => image().props.onDisplay());
  expect(ready).toHaveBeenCalledTimes(1);
  act(() => tree.update(render('file:///first.jpg')));
  expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
  expect(image().props.transition).toBe(0);
  expect(image().props.cachePolicy).toBe('memory-disk');
  act(() => tree.update(render('file:///second.jpg')));
  expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' }).length).toBeGreaterThan(0);
  expect(image().props.recyclingKey).toBe('file:///second.jpg');
  act(() => image().props.onDisplay());
  expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
  act(() => tree.unmount());
});

it('loads a local calendar thumbnail before displaying the photo and falls back if it disappears', async () => {
  const original = 'file:///Documents/hero-photos/photo-old.jpg';
  const thumb = 'file:///Caches/hero-previews-v1/photo-old.jpg.webp';
  const lookup = jest.spyOn(previews, 'photoPreview').mockResolvedValue(thumb);
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(<HeroCalendarPhoto uri={original} />); });
    const image = () => tree.root.findAll(node => !!node.props.onDisplay && !!node.props.source)[0];
    expect(lookup).toHaveBeenCalledWith(original);
    expect(image().props.source.uri).toBe(thumb);
    act(() => image().props.onError());
    expect(image().props.source.uri).toBe(original);
    expect(tree.root.findByProps({ testID: 'calendar-photo-skeleton' })).toBeDefined();
    act(() => image().props.onDisplay());
    expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
  } finally {
    lookup.mockRestore();
    act(() => tree.unmount());
  }
});

it('attaches a cached thumbnail immediately when returning to a remounted calendar', () => {
  jest.useFakeTimers();
  const original = 'file:///Documents/hero-photos/return.jpg';
  const thumb = 'file:///Caches/return.webp';
  const cache = jest.spyOn(previews, 'cachedPhotoPreview').mockReturnValue(thumb);
  const lookup = jest.spyOn(previews, 'photoPreview').mockReturnValue(new Promise(() => {}));
  let tree!: ReactTestRenderer;
  const image = () => tree.root.findAll(node => !!node.props.onDisplay && !!node.props.source)[0];
  try {
    act(() => { tree = create(<HeroCalendarPhoto uri={original} />); });
    expect(image().props.source.uri).toBe(thumb);
    expect(tree.root.findByProps({ testID: 'calendar-photo-skeleton' })).toBeDefined();
    act(() => image().props.onDisplay());
    act(() => tree.unmount());
    act(() => { tree = create(<HeroCalendarPhoto uri={original} />); });
    expect(image().props.source.uri).toBe(thumb);
    expect(lookup).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
    act(() => { jest.advanceTimersByTime(150); });
    expect(tree.root.findByProps({ testID: 'calendar-photo-skeleton' })).toBeDefined();
    act(() => image().props.onDisplay());
    expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
    act(() => tree.unmount());
    act(() => { tree = create(<HeroCalendarPhoto uri={original} />); });
    act(() => image().props.onDisplay());
    act(() => { jest.advanceTimersByTime(150); });
    expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
  } finally {
    act(() => tree.unmount()); cache.mockRestore(); lookup.mockRestore();
    jest.useRealTimers();
  }
});

it('releases the widget and stops loading if the original also fails', () => {
  const finish = jest.fn();
  let tree!: ReactTestRenderer;
  act(() => {
    tree = create(<CalendarWidgetTrackPhotoContext.Provider value={() => finish}>
      <HeroCalendarPhoto uri="file:///missing.jpg" />
    </CalendarWidgetTrackPhotoContext.Provider>);
  });
  try {
    const image = tree.root.findAll(node => !!node.props.onDisplay && !!node.props.source)[0];
    act(() => image.props.onError());
    expect(finish).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByProps({ testID: 'calendar-photo-skeleton' })).toHaveLength(0);
  } finally { act(() => tree.unmount()); }
});
