import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { FilterImage } from 'react-native-svg/filter-image';
import { inlineNoteHtml } from '../lib/inlineNoteHtml';
import { noteColorStyles } from '../lib/noteIllustrationStyle';
import { noteSources } from '../model/noteIllustrations';
import { NoteIllustration } from './NoteIllustration';
import { NoteIllustrationPicker } from './NoteIllustrationPicker';

jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ locale: 'en', t: (key: string) => key }) }));
jest.mock('@shared/ui/themed-text', () => ({ ThemedText: jest.requireActual('react-native').Text }));
jest.mock('../model/noteIllustrations', () => ({
  noteIllustrations: ['left', 'right', 'down'],
  noteSources: { left: 1, right: 2, down: 3, ...jest.requireActual('@shared/ui/icon-symbol/noteColorIllustrationSources').noteColorIllustrationSources },
}));

it.each(['tea', 'baking', 'lunchbox'])('centers the color %s inside its original line box', name => {
  const monoId = `routine:${name}`;
  const colorId = `color:${monoId}`;
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<NoteIllustration id={colorId} inlineSource={1} size={24} />); });
    const image = () => tree.root.findAllByProps({ source: 1 }, { deep: false })[0];
    expect(image().props.style).toMatchObject({ width: 24, height: 24, transform: [{ scale: 0.875 }] });
    expect(inlineNoteHtml).toContain(`img[data-id="${colorId}"]{transform:scale(0.875);`);
    act(() => tree.update(<NoteIllustration id={monoId} inlineSource={1} size={24} />));
    expect(image().props.style.transform).toBeUndefined();
    expect(image().props.filters).toBeUndefined();
    expect(inlineNoteHtml).not.toContain(`img[data-id="${monoId}"]`);
  } finally {
    act(() => tree?.unmount());
  }
});

it('applies the same food tones in the picker and the note editor', () => {
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<NoteIllustration id="color:routine:fruit" />); });
    expect(tree.root.findByType(FilterImage).props.filters[0].values[0]).toBeLessThan(1);
    for (const [id, { saturation }] of noteColorStyles) {
      expect(noteSources[id]).toBeDefined();
      if (!saturation) continue;
      expect(id).toMatch(/^color:/);
      act(() => tree.update(<NoteIllustration id={id} />));
      const image = tree.root.findByType(FilterImage);
      expect(image.props.source).toBe(noteSources[id]);
      expect(image.props.filters).toEqual([{ name: 'feColorMatrix', type: 'saturate', values: [saturation] }]);
      const rule = inlineNoteHtml.split(`img[data-id="${id}"]{`)[1].split('}')[0];
      expect(rule).toContain(`filter:saturate(${saturation});`);
    }
  } finally {
    act(() => tree?.unmount());
  }
});

it.each([2, 3, 4])('fits %i whole rows and clips stray edges in both arrow palettes', rows => {
  const onSelect = jest.fn();
  let tree!: ReactTestRenderer;
  try {
    act(() => { tree = create(<NoteIllustrationPicker rows={rows} onSelect={onSelect} ink="#333" />); });
    const grid = tree.root.findByProps({ testID: 'note-illustration-grid' });
    const button = (accessibilityLabel: string) => grid.findByProps({ accessibilityLabel });
    expect(grid.props.snapToInterval).toBe(button('left').props.style.height);
    expect(grid.props.style.height).toBe(rows * grid.props.snapToInterval);
    for (const prefix of ['', 'color:']) {
      if (prefix) act(() => tree.root.findAllByProps({ accessibilityRole: 'tab' }, { deep: false })[1].props.onPress());
      for (const id of ['left', 'right', 'down']) {
        const arrow = button(id);
        const clip = arrow.find(node => node.props.style?.overflow === 'hidden');
        expect(clip.props.style.bottom).toBeGreaterThan(0);
        if (id === 'down') expect(clip.props.style.top).toBeGreaterThan(0);
        expect(inlineNoteHtml).toContain(`img[data-id="${prefix + id}"]`);
        act(() => arrow.props.onPress());
        expect(onSelect).toHaveBeenLastCalledWith(prefix + id);
      }
    }
  } finally {
    act(() => tree?.unmount());
  }
});
