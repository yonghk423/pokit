import { FEATURE_FLAGS } from '@shared/config/featureFlags';
import { HeroImageActions } from './HeroImageActions';
jest.mock('./HeroPolaroidProcessor', () => ({ HeroPolaroidProcessor: () => null }));
jest.mock('../model/heroCameraStyle', () => ({ useHeroCameraStyle: () => 'mini-evo', HERO_CAMERA_IMAGES: { 'mini-evo': 1 } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
import { AppAlert } from '@shared/lib/app-alert';
import { tapHaptic } from '@shared/lib/haptics/tapHaptic';
import { AppState, Keyboard, StyleSheet } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { HeroInlineComposer, HERO_SELECTED_STYLE_KEY, HERO_SELECTED_PAPER_KEY, HERO_SELECTED_FACE_KEY } from './HeroInlineComposer';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import { saveComicCharacterName } from '../lib/heroCharacterName';
import { ThemedText } from '@shared/ui/themed-text';
import { HeroPhotoSource } from './HeroPhotoSource';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { saveHeroOriginalPhoto } from '../lib/heroOriginalPhoto';
import { loadHeroSavedFaces, deleteHeroFace } from '../lib/heroSavedFaces';
import { getHeroAiRemaining, generateHeroImages, resumeHeroAiJob, cancelHeroAiJob, dismissHeroAiJob } from '../lib/heroAiClient';
let mockIsPro = false;
jest.mock('react-native-purchases', () => ({}));
jest.mock('@features/subscriptions', () => {
  const store = jest.requireMock('@features/subscriptions/model/subscriptionStore');
  return { ...store, selectCanTestProStoreItems: store.selectIsPro };
});
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: (state: { isPro: boolean }) => state.isPro, useSubscriptionStore: (selector: (state: { isPro: boolean }) => boolean) => selector({ isPro: mockIsPro }) }));
jest.mock('../../settings/ui/ProPreviewPage', () => ({ ProPreviewPage: (props: Record<string, unknown>) => jest.requireActual('react').createElement(jest.requireActual('react-native').View, { ...props, testID: 'mock-pro-page' }) }));
beforeEach(() => { mockIsPro = false; });
jest.mock('@shared/lib/i18n', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' } }));
jest.mock('../lib/heroOriginalPhoto', () => ({ saveHeroOriginalPhoto: jest.fn(), saveHeroOriginalPhotoMetadata: jest.fn() }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('./HeroSceneImage', () => ({ ComicSceneImage: jest.requireActual('react-native').View }));
jest.mock('./HeroPhotoSource', () => ({ HeroPhotoSource: jest.requireActual('react-native').View, HeroPhotoIcon: () => null }));
jest.mock('../lib/heroSavedFaces', () => ({ loadHeroSavedFaces: jest.fn(async () => []), saveHeroFace: jest.fn(), deleteHeroFace: jest.fn() }));
jest.mock('../lib/heroAiClient', () => ({ generateHeroImages: jest.fn(), resumeHeroAiJob: jest.fn(), getHeroAiRemaining: jest.fn(async () => 3), getPendingHeroAiJob: jest.fn(async () => null), cancelHeroAiJob: jest.fn(async () => undefined), dismissHeroAiJob: jest.fn(async () => undefined), HeroAiError: class extends Error {} }));
beforeEach(() => { localStorageClient.removeItem(HERO_SELECTED_FACE_KEY); localStorageClient.removeItem(HERO_SELECTED_PAPER_KEY); localStorageClient.removeItem(HERO_SELECTED_STYLE_KEY); jest.clearAllMocks(); jest.mocked(getHeroAiRemaining).mockResolvedValue(3); jest.mocked(loadHeroSavedFaces).mockResolvedValue([{ id: 'person', uri: 'file:///person.jpg' }]); jest.mocked(generateHeroImages).mockResolvedValue({ images: [{ uri: 'file:///result.png' }], remaining: 2 }); });
it('opens face registration outside the writing scroll, dismisses the keyboard and preserves the draft', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss').mockImplementation(() => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" title="제목" memo="작성 중인 내용" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onFocus());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-add-face' })[0].props.onPress());
  expect(dismiss).toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'hero-face-registration-modal' }).length).toBeGreaterThan(0);
  const scroll = tree.root.findAllByProps({ testID: 'hero-inline-story-scroll' })[0];
  expect(scroll.findAllByProps({ testID: 'hero-face-photo-actions' })).toHaveLength(0);
  act(() => tree.root.findAllByProps({ testID: 'hero-face-registration-close' })[0].props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-face-registration-modal' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('작성 중인 내용');
  expect(tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.value).toBe('제목');
  expect(generateHeroImages).not.toHaveBeenCalled();
  act(() => tree.unmount());
  dismiss.mockRestore();
});
it('updates style labels when a character is renamed while the composer is open', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  try {
    act(() => { saveComicCharacterName('protagonist-1', '서연'); });
    expect(tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.accessibilityLabel).toBe('서연');
    act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.onPress());
    expect(tree.root.findAllByProps({ testID: 'hero-inline-style-protagonist-1' })[0].props.accessibilityLabel).toBe('서연');
    expect(tree.root.findAllByProps({ testID: 'hero-inline-style-options' })[0].props.accessibilityElementsHidden).toBe(false);
    act(() => { saveComicCharacterName('protagonist-1', '지우'); });
    expect(tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.accessibilityLabel).toBe('지우');
    expect(tree.root.findAllByProps({ testID: 'hero-inline-style-protagonist-1' })[0].props.accessibilityLabel).toBe('지우');
    expect(tree.root.findAll(node => node.props.children === '서연')).toHaveLength(0);
  } finally {
    act(() => tree.unmount());
    localStorageClient.removeItem('pokit:comic-character-name:protagonist-1');
  }
});

it('restores the selected fifth style after leaving and sends its matching reference and profile', async () => {
  let tree!: ReactTestRenderer;
  const render = () => <HeroInlineComposer sceneId="05-work" memo="공항에서 비행기를 기다렸다." ink="#222" onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />;
  await act(async () => { tree = create(render()); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.onPress());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-protagonist-5' })[0].props.onPress());
  expect(localStorageClient.getItemRaw(HERO_SELECTED_STYLE_KEY)).toBe('protagonist-5');
  act(() => tree.unmount());
  await act(async () => { tree = create(render()); });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.accessibilityLabel).toBe('comicDay.character.five');
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ scenes: ['p5-01-platform'], story: expect.objectContaining({ styleId: 'protagonist-5' }) }));
  act(() => tree.unmount());
});

it.each([
  ['protagonist-3', 'p3-14-dog-walk'],
  ['protagonist-6', 'p6-01-rush-hour-commute'],
])('sends the canonical painted reference when selecting %s', async (styleId, sceneId) => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" memo="Same diary" ink="#222" onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.onPress());
  act(() => tree.root.findAllByProps({ testID: `hero-inline-style-${styleId}` })[0].props.onPress());
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ scenes: [sceneId], story: expect.objectContaining({ styleId }) }));
  act(() => tree.unmount());
});

it('restores a pending job style ahead of a different saved preference', async () => {
  localStorageClient.setItemRaw(HERO_SELECTED_STYLE_KEY, 'protagonist-5');
  const job = { id: 'hero-style-recover', mode: 'photo' as const, count: 1, scenes: ['p2-04-birthday-surprise' as const], inputsPath: 'file:///inputs', createdAt: 0, story: { text: '기존 이야기', source: 'character' as const, styleId: 'protagonist-2' as const } };
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" recoveryJob={job} onApply={jest.fn()} onClose={jest.fn()} />); });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.accessibilityLabel).toBe('comicDay.character.two');
  act(() => tree.unmount());
});
it('creates one image from writing and commits it to the same card before acknowledging the job', async () => {
  const apply = jest.fn(async () => { expect(dismissHeroAiJob).not.toHaveBeenCalled(); });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" targetDiaryId="diary" targetSceneId="scene" onApply={apply} onClose={jest.fn()} />); });
  const button = () => tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0];
  expect(button().props.disabled).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('카페에서 책을 읽었다.'));
  await act(async () => { button().props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ mode: 'face', photo: 'file:///person.jpg', scenes: ['05-work'], photos: [], story: { cardAspectRatio: 0.8, text: '카페에서 책을 읽었다.', source: 'character', styleId: 'protagonist-1' }, targetDiaryId: 'diary', targetSceneId: 'scene' }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ memo: '카페에서 책을 읽었다.' }), 'file:///result.png', expect.any(String));
  expect(dismissHeroAiJob).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
});
it('requires one uploaded photo plus writing and sends both together', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-mode-photo' })[0].props.onPress());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('바닷가 여행'));
  expect(tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.disabled).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-original-photo-picker' })[0].props.onPress());
  const source = tree.root.findAllByType(HeroPhotoSource).find(node => node.props.mode === 'photo')!;
  const sourceChange = source.props.onChange;
  expect(source.props.selectionLimit).toBe(1);
  act(() => sourceChange('file:///source.jpg'));
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ photos: ['file:///source.jpg'], story: { cardAspectRatio: 0.8, text: '바닷가 여행', source: 'photo', styleId: 'protagonist-1' } }));
  act(() => tree.unmount());
});
it('resumes the original job without submitting a new generation', async () => {
  jest.mocked(resumeHeroAiJob).mockResolvedValue({ images: [{ uri: 'file:///recovered.png' }], remaining: 2 });
  const job = { id: 'hero-recover', mode: 'photo' as const, count: 1, scenes: ['05-work' as const], inputsPath: 'file:///inputs', createdAt: 0, targetSceneId: 'original', story: { text: '기존 이야기', source: 'character' as const } };
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" recoveryJob={job} onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(resumeHeroAiJob).toHaveBeenCalledWith(job, expect.any(Function), expect.any(AbortSignal), expect.any(Function));
  expect(generateHeroImages).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('uses the saved person and available styles without placeholder items', async () => {
  jest.mocked(loadHeroSavedFaces).mockResolvedValue([{ id: 'person', uri: 'file:///person.jpg' }]);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />); });
  expect(tree.root.findAll(node => node.props.children === 'comicDay.inline.protagonist')).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.accessibilityState.selected).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-inline-style-upcoming-0' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-style-protagonist-1' })[0].props.accessibilityState.selected).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('오늘의 이야기'));
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ mode: 'face', photo: 'file:///person.jpg', scenes: ['05-work'] }));
  act(() => tree.unmount());
});

it('caps estimated progress before the image arrives and shows 100 only for a real result', async () => {
  jest.useFakeTimers();
  let finish!: (value: { images: { uri: string }[]; remaining: number }) => void;
  jest.mocked(generateHeroImages).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const apply = jest.fn(async () => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" memo="Story" ink="#222" onApply={apply} onClose={jest.fn()} />); });
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); });
  const percent = () => tree.root.findAllByProps({ testID: 'hero-inline-progress' })[0].props.accessibilityValue.now;
  expect(percent()).toBe(0);
  const progressOpacity = () => StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-progress-surface' })[0].props.style).opacity as { __getValue: () => number };
  const nativeOpacity = progressOpacity();
  act(() => jest.advanceTimersByTime(650));
  expect(progressOpacity()).toBe(nativeOpacity);
  expect(nativeOpacity.__getValue()).toBe(1);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-keep-app-open' }).length).toBeGreaterThan(0);
  act(() => jest.advanceTimersByTime(120000));
  expect(percent()).toBeGreaterThan(0);
  act(() => jest.advanceTimersByTime(600000));
  expect(percent()).toBeLessThan(100);
  expect(apply).not.toHaveBeenCalled();
  await act(async () => { finish({ images: [{ uri: 'file:///done.png' }], remaining: 2 }); });
  expect(percent()).toBe(100);
  await act(async () => { jest.advanceTimersByTime(500); });
  expect(apply).toHaveBeenCalledTimes(1);
  act(() => tree.unmount());
  jest.useRealTimers();
});

it('cancels a running generation and never applies its late result', async () => {
  let finish!: (value: { images: { uri: string }[]; remaining: number }) => void;
  jest.mocked(generateHeroImages).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const apply = jest.fn(async () => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={apply} onClose={jest.fn()} />); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('이야기'));
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); });
  const alert = jest.spyOn(AppAlert, 'alert').mockImplementation(() => undefined);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-cancel-generation' })[0].props.onPress());
  expect(jest.mocked(generateHeroImages).mock.calls[0][0].signal?.aborted).toBe(false);
  act(() => alert.mock.calls[0][2]![0].onPress?.());
  expect(jest.mocked(generateHeroImages).mock.calls[0][0].signal?.aborted).toBe(false);
  act(() => tree.root.findAllByProps({ accessibilityLabel: 'common.close' })[0].props.onPress());
  act(() => alert.mock.calls[1][2]![1].onPress?.());
  alert.mockRestore();
  expect(jest.mocked(generateHeroImages).mock.calls[0][0].signal?.aborted).toBe(true);
  await act(async () => { finish({ images: [{ uri: 'file:///late.png' }], remaining: 2 }); });
  expect(cancelHeroAiJob).toHaveBeenCalled();
  expect(apply).not.toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' }).length).toBeGreaterThan(0);
  act(() => tree.unmount());
});

it('previews the target card colors in the composer and preserves them on completion', async () => {
  const apply = jest.fn(async () => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" paper="#B0E8D7" ink="#B22222" onApply={apply} onClose={jest.fn()} />); });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-paper' })[0].props.style[1].backgroundColor).toBe('#B0E8D7');
  const input = tree.root.findAllByProps({ testID: 'hero-inline-story' })[0];
  expect(StyleSheet.flatten(input.props.style).color).toBe('#B22222');
  act(() => input.props.onChangeText('A story'));
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ paper: '#B0E8D7', pen: '#B22222' }), expect.any(String), expect.any(String));
  act(() => tree.unmount());
});
it.each([['#FFFFFF', '#202020'], ['#000000', '#FFFFFF']])('keeps controls readable on %s paper when the writing color is white', async (paper, controlInk) => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" paper={paper} ink="#FFFFFF" onApply={jest.fn()} onClose={jest.fn()} />); });
  expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.style).color).toBe('#FFFFFF');
  expect(tree.root.findAllByProps({ testID: 'hero-inline-pen-color' })).toHaveLength(0);
  expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-remaining' })[0].props.style).color).toBe(controlInk);
  act(() => tree.unmount());
});

it('removes color selection while keeping illustration selection and writing', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" memo="Keep my story" onApply={jest.fn()} onClose={jest.fn()} />); });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-paper-color' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-pen-color' })).toHaveLength(0);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('Keep my story');
  act(() => tree.unmount());
});
it('restores chosen card colors when resuming a pending generation', async () => {
  const apply = jest.fn(async () => undefined);
  const job = { id: 'hero-recover-colors', mode: 'photo' as const, scenes: ['05-work' as const], count: 1, inputsPath: 'file:///inputs', createdAt: 0, story: { text: 'Recovered story', source: 'character' as const }, cardAppearance: { paper: '#D5E3F6', pen: '#693B48' } };
  jest.mocked(resumeHeroAiJob).mockResolvedValue({ images: [{ uri: 'file:///recovered-colors.png' }], remaining: 2 });
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" paper="#FFFFFF" ink="#222" recoveryJob={job} onApply={apply} onClose={jest.fn()} />); });
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ paper: '#D5E3F6', pen: '#693B48' }), 'file:///recovered-colors.png', job.id);
  expect(generateHeroImages).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('opens detailed help and closes it without losing the draft or generating an image', async () => {
  const close = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={close} />); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('유지할 이야기'));
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-help' })[0].props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-ai-help-modal' }).length).toBeGreaterThan(0);
  act(() => tree.root.findAllByProps({ testID: 'hero-ai-help-close' })[0].props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-ai-help-modal' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('유지할 이야기');
  expect(generateHeroImages).not.toHaveBeenCalled();
  expect(close).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('toggles a floating style list without replacing the draft and closes it on selection', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  const options = () => tree.root.findAllByProps({ testID: 'hero-inline-style-options' })[0];
  const toggle = () => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0];
  expect(options().props.pointerEvents).toBe('none');
  act(() => toggle().props.onPress());
  expect(toggle().props.accessibilityState.expanded).toBe(true);
  expect(options().props.pointerEvents).toBe('auto');
  act(() => toggle().props.onPress());
  expect(options().props.accessibilityElementsHidden).toBe(true);
  act(() => toggle().props.onPress());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-protagonist-1' })[0].props.onPress());
  expect(toggle().props.accessibilityState.expanded).toBe(false);
  expect(generateHeroImages).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('renders no bare strings outside native text elements in either mode', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  const check = (node: any): void => {
    if (!node) return;
    if (Array.isArray(node)) { node.forEach(check); return; }
    for (const child of node.children ?? []) {
      if (typeof child === 'string') expect(node.type).toMatch(/text/i);
      else check(child);
    }
  };
  check(tree.toJSON());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.onPress());
  check(tree.toJSON());
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-mode-photo' })[0].props.onPress());
  check(tree.toJSON());
  act(() => tree.unmount());
});

it('dismisses the keyboard from the bottom toolbar without clearing the story', async () => {
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" memo="Keep this draft" onApply={jest.fn()} onClose={jest.fn()} />); });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-dismiss-keyboard' })[0].props.onPress());
  expect(dismiss).toHaveBeenCalled();
  expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('Keep this draft');
  act(() => tree.unmount());
  dismiss.mockRestore();
});

it('provides a separate title and lined body, preserving the title on the generated card', async () => {
  const apply = jest.fn(async () => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={apply} onClose={jest.fn()} />); });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-notebook-lines' }).length).toBeGreaterThan(0);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.onChangeText('A quiet afternoon'));
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.onChangeText('I read a book by the window.'));
  jest.mocked(tapHaptic).mockClear();
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(tapHaptic).toHaveBeenCalledTimes(1);
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ story: { cardAspectRatio: 0.8, title: 'A quiet afternoon', text: 'I read a book by the window.', source: 'character', styleId: 'protagonist-1' } }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ title: 'A quiet afternoon', memo: 'I read a book by the window.' }), 'file:///result.png', expect.any(String));
  act(() => tree.unmount());
});


it('keeps the add person control outside the compact horizontal rail with many saved people', async () => {
  jest.mocked(loadHeroSavedFaces).mockResolvedValue(Array.from({ length: 12 }, (_, index) => ({ id: `person-${index}`, uri: `file:///person-${index}.jpg` })));
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  const rail = tree.root.findAllByProps({ testID: 'hero-inline-face-rail' })[0];
  expect(rail.props.horizontal).toBe(true);
  expect(StyleSheet.flatten(rail.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-selected-face-label' })).toHaveLength(0);
  expect(StyleSheet.flatten(rail.props.contentContainerStyle).gap).toBe(6);
  expect(rail.findAllByProps({ testID: 'hero-inline-face-11' }).length).toBeGreaterThan(0);
  expect(StyleSheet.flatten(tree.root.findAllByProps({ imageKey: 'saved-face-avatar:file:///person-0.jpg' })[0].props.style)).toMatchObject({ width: 36, height: 36 });
  expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-face-ring-11' })[0].props.style)).toMatchObject({ borderWidth: 3, borderColor: '#69B6C5', top: 9, left: 4, width: 36, height: 36 });
  expect(rail.findAllByProps({ testID: 'hero-inline-add-face' })).toHaveLength(0);
  const add = tree.root.findAllByProps({ testID: 'hero-inline-add-face' })[0];
  expect(StyleSheet.flatten(add.props.style)).toMatchObject({ width: 52, flexShrink: 0 });
  expect(StyleSheet.flatten(add.findByProps({ testID: 'hero-inline-add-face-icon-slot' }).props.style)).toMatchObject({ height: 54, alignItems: 'center', justifyContent: 'center' });
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.accessibilityState.selected).toBe(true);
  expect(StyleSheet.flatten(tree.root.findAllByProps({ imageKey: 'saved-face-avatar:file:///person-11.jpg' })[0].props.style)).toMatchObject({ width: 36, height: 36 });
  expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-face-ring-0' })[0].props.style)).toMatchObject({ borderWidth: 3, borderColor: '#69B6C5', top: 9, left: 4, width: 36, height: 36 });
  act(() => add.props.onPress());
  expect(tree.root.findAllByProps({ testID: 'hero-face-photo-actions' })[0].props.pointerEvents).toBe('auto');
  act(() => tree.unmount());
});

it('keeps the original pen style and sends the separately selected second style to generation', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" memo="오늘의 이야기" ink="#222" onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />); });
  const option = (id: number) => tree.root.findAllByProps({ testID: `hero-inline-style-protagonist-${id}` })[0];
  expect(option(1).props.accessibilityState.selected).toBe(true);
  expect(option(2).props.accessibilityState.selected).toBe(false);
  act(() => option(2).props.onPress());
  expect(option(1).props.accessibilityState.selected).toBe(false);
  expect(option(2).props.accessibilityState.selected).toBe(true);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })[0].props.accessibilityLabel).toBe('comicDay.character.two');
  await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ scenes: ['p2-04-birthday-surprise'] }));
  act(() => tree.unmount());
});

it('keeps the app-open instruction until the server confirms background processing', async () => {
 jest.mocked(generateHeroImages).mockImplementation(()=>new Promise(()=>undefined));
 let tree!: ReactTestRenderer;
 await act(async()=>{tree=create(<HeroInlineComposer sceneId="05-work" memo="My day" ink="#222" onApply={jest.fn()} onClose={jest.fn()}/>);});
 await act(async()=>{tree.root.findAllByProps({testID:'hero-inline-generate'})[0].props.onPress();});
 const instruction=()=>tree.root.findAllByProps({testID:'hero-inline-keep-app-open'})[0];
 expect(instruction().props.children).toBe('comicDay.inline.uploading');
 const input=jest.mocked(generateHeroImages).mock.calls[0][0];
 act(()=>input.onSubmitted?.());
 expect(instruction().props.children).toBe('comicDay.inline.backgroundReady');
 act(()=>tree.unmount());
});

it('anchors the toolbar to the keyboard using the current workspace bounds after the header collapses', async () => {
  const listeners = new Map<string, (event: any) => void>();
  const subscribe = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners.set(name, callback);
    return { remove: jest.fn() } as any;
  });
  let top = 180;
  let height = 620;
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />);
  });
  const workspace = tree.root.findAllByProps({ testID: 'hero-inline-composer' })[0];
  workspace.instance.measureInWindow = (callback: Function) => callback(0, top, 390, height);
  const layout = () => tree.root.findAllByProps({ testID: 'hero-inline-composer' })[0].props.onLayout();
  const padding = () => StyleSheet.flatten(tree.root.findByProps({ testID: 'hero-inline-keyboard-space' }).props.style).paddingBottom;
  act(layout);
  act(() => listeners.get('keyboardWillShow')?.({ endCoordinates: { screenY: 500 }, duration: 0 }));
  expect(padding()).toBe(300);
  top = 60;
  height = 740;
  act(layout);
  expect(padding()).toBe(300); // More writing height, same toolbar position.
  height = 440; // A resized parent already ends at the keyboard: no double inset.
  act(layout);
  expect(padding()).toBe(0);
  act(() => listeners.get('keyboardWillHide')?.({ duration: 0 }));
  expect(padding()).toBe(0);
  act(() => tree.unmount());
  subscribe.mockRestore();
});

it('generates from a title alone and rejects an entirely blank text draft', async () => {
  let tree!: ReactTestRenderer;
  const apply = jest.fn(async () => undefined);
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={apply} onClose={jest.fn()} />); });
  const button = () => tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0];
  expect(button().props.disabled).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.onChangeText('   '));
  expect(button().props.disabled).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.onChangeText('겨울에는 귤이지'));
  expect(button().props.disabled).toBe(false);
  await act(async () => { button().props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ story: expect.objectContaining({ title: '겨울에는 귤이지', text: '', source: 'character' }) }));
  expect(apply).toHaveBeenCalledWith(expect.objectContaining({ title: '겨울에는 귤이지', memo: '' }), 'file:///result.png', expect.any(String));
  act(() => tree.unmount());
});

it('requires a photo and allows its title alone without a body', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn(async () => undefined)} onClose={jest.fn()} />); });
  const button = () => tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0];
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-mode-photo' })[0].props.onPress());
  act(() => tree.root.findAllByProps({ testID: 'hero-original-photo-picker' })[0].props.onPress());
  const source = tree.root.findAllByType(HeroPhotoSource).find(node => node.props.mode === 'photo')!;
  const sourceChange = source.props.onChange;
  act(() => sourceChange('file:///source.jpg'));
  expect(button().props.disabled).toBe(true);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.onChangeText('겨울에는 귤이지'));
  expect(button().props.disabled).toBe(false);
  act(() => sourceChange(null));
  expect(button().props.disabled).toBe(true);
  act(() => sourceChange('file:///source.jpg'));
  await act(async () => { button().props.onPress(); await new Promise(resolve => setTimeout(resolve, 500)); });
  expect(generateHeroImages).toHaveBeenCalledWith(expect.objectContaining({ photos: ['file:///source.jpg'], story: expect.objectContaining({ title: '겨울에는 귤이지', text: '', source: 'photo' }) }));
  act(() => tree.unmount());
});

it('blocks text generation without a protagonist even when both title and body are present', async () => {
  jest.mocked(loadHeroSavedFaces).mockResolvedValue([]);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" title="겨울에는 귤이지" memo="귤을 먹었다" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  const button = tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0];
  expect(button.props.disabled).toBe(true);
  await act(async () => button.props.onPress());
  expect(generateHeroImages).not.toHaveBeenCalled();
  act(() => tree.unmount());
});

it('confirms a long-pressed protagonist before deleting and disables generation when the selected face is removed', async () => {
  const alert = jest.spyOn(AppAlert, 'alert').mockImplementation(() => undefined);
  jest.mocked(deleteHeroFace).mockResolvedValue([]);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" title="겨울에는 귤이지" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  expect(tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.disabled).toBe(false);
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.onLongPress());
  expect(deleteHeroFace).not.toHaveBeenCalled();
  const buttons = alert.mock.calls.at(-1)![2]!;
  expect(buttons.some(button => button.style === 'cancel')).toBe(true);
  await act(async () => { buttons.find(button => button.style === 'destructive')!.onPress?.(); });
  expect(deleteHeroFace).toHaveBeenCalledWith('person');
  expect(tree.root.findAllByProps({ testID: 'hero-inline-face-0' })).toHaveLength(0);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.disabled).toBe(true);
  act(() => tree.unmount());
  alert.mockRestore();
});

it('loads the remaining count above the generate icon and refreshes when reopened', async () => {
  let tree!: ReactTestRenderer;
  const render = (visible: boolean) => <HeroInlineComposer visible={visible} sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />;
  await act(async () => { tree = create(render(true)); });
  expect(getHeroAiRemaining).toHaveBeenCalledTimes(1);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-remaining' })[0].props.children).toBe('comicDay.inline.remaining');
  jest.mocked(getHeroAiRemaining).mockResolvedValue(100000);
  await act(async () => tree.update(render(false)));
  await act(async () => tree.update(render(true)));
  expect(getHeroAiRemaining).toHaveBeenCalledTimes(2);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-remaining' })[0].props.children).toBe('comicDay.inline.unlimited');
  act(() => tree.unmount());
});


it('does not schedule layout animations for keyboard events after returning to the cards', async () => {
  const listeners = new Map<string, (event: any) => void>();
  const subscribe = jest.spyOn(Keyboard, 'addListener').mockImplementation((name, callback) => {
    listeners.set(name, callback);
    return { remove: jest.fn() } as any;
  });
  const animate = jest.spyOn(Keyboard, 'scheduleLayoutAnimation').mockImplementation(() => undefined);
  const render = (visible: boolean) => <HeroInlineComposer visible={visible} sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />;
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(render(true)); });
    act(() => listeners.get('keyboardWillShow')?.({ endCoordinates: { screenY: 500 }, duration: 250 }));
    expect(animate).toHaveBeenCalledTimes(1);
    act(() => tree.update(render(false)));
    animate.mockClear();
    act(() => listeners.get('keyboardWillHide')?.({ duration: 250 }));
    expect(animate).not.toHaveBeenCalled();
  } finally {
    act(() => tree?.unmount());
    subscribe.mockRestore(); animate.mockRestore();
  }
});

it('restores previously saved paper without exposing color selection', async () => {
  localStorageClient.setItemRaw(HERO_SELECTED_PAPER_KEY, '#C8EBDD');
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-paper' })[0].props.style).backgroundColor).toBe('#C8EBDD');
  expect(tree.root.findAllByProps({ testID: 'hero-inline-paper-color' })).toHaveLength(0);
  act(() => tree.unmount());
});
it('retains an existing card paper without overwriting it with the new default', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" paper="#F5E8CF" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-paper' })[0].props.style).backgroundColor).toBe('#F5E8CF');
  expect(localStorageClient.getItemRaw(HERO_SELECTED_PAPER_KEY)).toBeNull();
  act(() => tree.unmount());
});

it('restores the selected person after remount and falls back when that person no longer exists', async () => {
  jest.mocked(loadHeroSavedFaces).mockResolvedValue([{ id: 'first', uri: 'file:///first.jpg' }, { id: 'second', uri: 'file:///second.jpg' }]);
  let tree!: ReactTestRenderer;
  const mount = async () => { await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); }); };
  await mount();
  act(() => tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.onPress());
  expect(localStorageClient.getItemRaw(HERO_SELECTED_FACE_KEY)).toBe('first');
  act(() => tree.unmount());
  await mount();
  expect(tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.accessibilityState.selected).toBe(true);
  expect(tree.root.findAllByProps({ testID: 'hero-inline-face-1' })[0].props.accessibilityState.selected).toBe(false);
  act(() => tree.unmount());
  jest.mocked(loadHeroSavedFaces).mockResolvedValue([{ id: 'second', uri: 'file:///second.jpg' }]);
  await mount();
  expect(tree.root.findAllByProps({ testID: 'hero-inline-face-0' })[0].props.accessibilityState.selected).toBe(true);
  act(() => tree.unmount());
});

it('skips AI quota checks when opening an album photo and returning to the app', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => {
    tree = create(<HeroInlineComposer photoOnly initialMode="original" initialOriginalPhoto={{ uri: 'file:///album/selected.jpg' }} sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />);
  });
  try {
    await act(async () => {
      for (const [event, listener] of jest.mocked(AppState.addEventListener).mock.calls) {
        if (event === 'change') { listener('background'); listener('active'); }
      }
    });
    expect(getHeroAiRemaining).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); }
});

it.each([{ title: '사진 기록', memo: '내 사진' }, { title: '', memo: '' }])('adds an original photo without AI quota or required text: %p', async ({ title, memo }) => {
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [{ uri: 'file:///cache/photo.jpg', fileName: 'photo.jpg', width: 1000, height: 1500 }] });
  jest.mocked(saveHeroOriginalPhoto).mockResolvedValue('file:///Documents/hero-photos/photo-saved.jpg');
  const onApply = jest.fn(async () => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer photoOnly initialMode="original" sceneId="05-work" title={title} memo={memo} ink="#222" onApply={onApply} onClose={jest.fn()} />); });
  try {
    expect(launchImageLibraryAsync).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'hero-inline-face-rail' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-style-toggle' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-generate' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-quota-slot' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-original-photo-save' })[0].props.disabled).toBe(true);
    await act(async () => { tree.root.findAllByProps({ testID: 'hero-original-photo-picker' })[0].props.onPress(); });
    expect(launchImageLibraryAsync).toHaveBeenCalledWith(expect.objectContaining({ presentationStyle: 'fullScreen' }));
    expect(onApply).not.toHaveBeenCalled();
    expect(saveHeroOriginalPhoto).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'hero-original-photo-save' })[0].props.disabled).toBe(false);
    jest.useFakeTimers();
    await act(async () => { tree.root.findAllByProps({ testID: 'hero-original-photo-save' })[0].props.onPress(); });
    expect(saveHeroOriginalPhoto).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'hero-original-photo-save' })[0].props.disabled).toBe(true);
    await act(async () => { jest.advanceTimersByTime(999); });
    expect(saveHeroOriginalPhoto).not.toHaveBeenCalled();
    await act(async () => { jest.advanceTimersByTime(1); });
    expect(saveHeroOriginalPhoto).toHaveBeenCalledWith('file:///cache/photo.jpg', 'photo.jpg');
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ title, memo, pen: '#222' }), 'file:///Documents/hero-photos/photo-saved.jpg', '');
    expect(getHeroAiRemaining).not.toHaveBeenCalled();
    expect(generateHeroImages).not.toHaveBeenCalled();
    expect(dismissHeroAiJob).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); jest.useRealTimers(); }
});

it('keeps the draft and creates no card when original photo selection is cancelled', async () => {
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  const onApply = jest.fn(async () => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer photoOnly initialMode="original" sceneId="05-work" memo="작성 중" ink="#222" onApply={onApply} onClose={jest.fn()} />); });
  try {
    await act(async () => { tree.root.findAllByProps({ testID: 'hero-original-photo-picker' })[0].props.onPress(); });
    expect(saveHeroOriginalPhoto).not.toHaveBeenCalled();
    expect(onApply).not.toHaveBeenCalled();
    expect(generateHeroImages).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('작성 중');
  } finally { act(() => tree.unmount()); }
});

it('preserves the photo diary title and story while flipping the photo', async () => {
  const animation = jest.spyOn(require('react-native').Animated, 'timing').mockImplementation(() => ({ start: (done: any) => done?.({ finished: true }), stop: jest.fn(), reset: jest.fn() }));
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer photoOnly initialMode="original" sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  const field = (testID: string) => tree.root.findAllByProps({ testID })[0];
  try {
    act(() => field('hero-inline-title').props.onChangeText('한 장의 기억'));
    act(() => field('hero-photo-flip').props.onPress());
    expect(field('hero-photo-back').props.accessibilityElementsHidden).toBe(false);
    act(() => field('hero-inline-story').props.onChangeText('오래 기억할 하루'));
    act(() => field('hero-photo-flip').props.onPress());
    expect(field('hero-photo-back').props.accessibilityElementsHidden).toBe(true);
    expect(field('hero-inline-title').props.value).toBe('한 장의 기억');
    expect(field('hero-inline-story').props.value).toBe('오래 기억할 하루');
    expect(field('hero-original-photo-save').props.disabled).toBe(true);
  } finally { act(() => tree.unmount()); animation.mockRestore(); }
});

it('renders the camera workspace on the main background regardless of card paper, without the main close button', async () => {
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer fullScreen sceneId="05-work" paper="#B0E8D7" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  try {
    expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-paper' })[0].props.style).borderRadius).toBe(0);
    expect(StyleSheet.flatten(tree.root.findAllByProps({ testID: 'hero-inline-paper' })[0].props.style).backgroundColor).toBe('#F7F6F4');
    expect(tree.root.findAllByProps({ testID: 'hero-inline-close' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-bottom-toolbar' }).length).toBeGreaterThan(0);
    act(() => tree.root.findAllByProps({ testID: 'hero-inline-add-face' })[0].props.onPress());
    expect(tree.root.findAllByProps({ testID: 'hero-face-registration-close' }).length).toBeGreaterThan(0);
  } finally { act(() => tree.unmount()); }
});

it('opens the app paywall at zero quota and preserves the draft when dismissed', async () => {
  const previous = FEATURE_FLAGS.proAiUpgrade;
  FEATURE_FLAGS.proAiUpgrade = true;
  jest.mocked(getHeroAiRemaining).mockResolvedValue(0);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" title="작성 중인 제목" memo="작성 중인 내용" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  try {
    expect(tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.disabled).toBe(true);
    act(() => tree.root.findAllByProps({ testID: 'hero-inline-upgrade' })[0].props.onPress());
    expect(tree.root.findAllByProps({ testID: 'mock-pro-page' }).length).toBeGreaterThan(0);
    await act(async () => tree.root.findAllByProps({ testID: 'mock-pro-page' })[0].props.onClose());
    expect(tree.root.findAllByProps({ testID: 'mock-pro-page' })).toHaveLength(0);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.value).toBe('작성 중인 제목');
    expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('작성 중인 내용');
    expect(generateHeroImages).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); FEATURE_FLAGS.proAiUpgrade = previous; }
});

it('does not upsell an active Pro subscriber at zero quota', async () => {
  mockIsPro = true;
  jest.mocked(getHeroAiRemaining).mockResolvedValue(0);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" ink="#222" onApply={jest.fn()} onClose={jest.fn()} />); });
  try { expect(tree.root.findAllByProps({ testID: 'hero-inline-upgrade' })).toHaveLength(0); }
  finally { act(() => tree.unmount()); }
});


it('edits the imported photo front and back in the preview and saves both together', async () => {
  jest.mocked(saveHeroOriginalPhoto).mockResolvedValue('file:///Documents/hero-photos/selected.jpg');
  const onApply = jest.fn(async () => undefined);
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer photoOnly initialMode="original" initialOriginalPhoto={{ uri: 'file:///album/selected.jpg', fileName: 'selected.jpg', width: 1200, height: 1800 }} sceneId="05-work" ink="#222" onApply={onApply} onClose={onClose} />); });
  try {
    expect(launchImageLibraryAsync).not.toHaveBeenCalled();
    expect(tree.root.findAllByProps({ testID: 'hero-original-photo-save' })).toHaveLength(0);
    const editor = () => tree.root.findByType(HeroImageActions);
    expect(editor().props.uri).toBe('file:///album/selected.jpg');
    expect(editor().props.imageSize).toEqual({ width: 1200, height: 1800 });
    expect(editor().props.editorOnly).toBe(true);
    act(() => editor().props.onSaveText({ title: '한 장의 기억', memo: '오래 기억할 하루' }));
    expect(editor().props.title).toBe('한 장의 기억');
    expect(editor().props.memo).toBe('오래 기억할 하루');
    expect(onApply).not.toHaveBeenCalled();
    await act(async () => { await editor().props.onSaveDraft({ title: '한 장의 기억', memo: '오래 기억할 하루', pen: '#222' }); });
    expect(saveHeroOriginalPhoto).toHaveBeenCalledWith('file:///album/selected.jpg', 'selected.jpg');
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ title: '한 장의 기억', memo: '오래 기억할 하루' }), 'file:///Documents/hero-photos/selected.jpg', '');
    expect(generateHeroImages).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); }
});

it.each([0.4, 2 / 3, 1, 16 / 9, 4])('fits the whole imported print without cropping or scrolling at ratio %s', ratio => {
  const { fitImportedPhoto } = require('./HeroPhotoImportPreview');
  for (const [width, height] of [[320, 360], [375, 600], [844, 250]]) {
    const frame = fitImportedPhoto(width, height, ratio);
    expect(frame.width).toBeGreaterThan(0);
    expect(frame.width).toBeLessThanOrEqual(width - 48 + 1e-6);
    expect(frame.height).toBeLessThanOrEqual(height - 48 + 1e-6);
    expect(frame.photoWidth / frame.photoHeight).toBeCloseTo(ratio);
  }
});


it.each(['contain', 'cover'] as const)('preserves the selected upload layout %s in the saved diary card', async photoFit => {
  jest.mocked(saveHeroOriginalPhoto).mockResolvedValue('file:///Documents/hero-photos/upload.jpg');
  const onApply = jest.fn(async () => undefined);
  const { HeroPhotoImportPreview } = require('./HeroPhotoImportPreview');
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer photoOnly initialMode="original" initialOriginalPhoto={{ uri: 'file:///album/upload.jpg' }} sceneId="05-work" ink="#222" onApply={onApply} onClose={jest.fn()} />); });
  try {
    const draft = { title: 'Upload', memo: 'Story', date: '2026.11.13', photoFit, showDate: false, film: 'original' as const };
    await act(async () => { await tree.root.findByType(HeroPhotoImportPreview).props.onSave(draft); });
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({
      originalArtworkUri: 'file:///Documents/hero-photos/upload.jpg',
      polaroidSettings: draft,
    }), 'file:///Documents/hero-photos/upload.jpg', '');
    expect(generateHeroImages).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); }
});

it('preserves the title and story when generation fails offline without saving or closing', async () => {
  jest.mocked(generateHeroImages).mockRejectedValueOnce(new Error('Network request failed'));
  const apply = jest.fn(), close = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer sceneId="05-work" title="네트워크 오류 제목" memo="보존할 내용" ink="#222" onApply={apply} onClose={close} />); });
  try {
    await act(async () => { tree.root.findAllByProps({ testID: 'hero-inline-generate' })[0].props.onPress(); });
    expect(generateHeroImages).toHaveBeenCalledTimes(1);
    expect(tree.root.findAllByProps({ testID: 'hero-inline-title' })[0].props.value).toBe('네트워크 오류 제목');
    expect(tree.root.findAllByProps({ testID: 'hero-inline-story' })[0].props.value).toBe('보존할 내용');
    expect(apply).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
  } finally { act(() => tree.unmount()); }
});

it('rejects failed photo saves to keep the editor open and permits retry with the same draft', async () => {
  jest.mocked(saveHeroOriginalPhoto).mockRejectedValueOnce(new Error('Network request failed')).mockResolvedValueOnce('file:///saved.jpg');
  const apply = jest.fn(), close = jest.fn();
  const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer photoOnly initialMode="original" initialOriginalPhoto={{uri:'file:///selected.jpg'}} title="사진 제목" memo="사진 기록" sceneId="05-work" ink="#222" onApply={apply} onClose={close} />); });
  const draft = {title:'사진 제목',memo:'사진 기록',pen:'#222'};
  try {
    await act(async () => { await expect(tree.root.findByType(HeroImageActions).props.onSaveDraft(draft)).rejects.toThrow('Network request failed'); });
    expect(apply).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(tree.root.findByType(HeroImageActions).props.title).toBe('사진 제목');
    expect(tree.root.findByType(HeroImageActions).props.memo).toBe('사진 기록');
    await act(async () => { await tree.root.findByType(HeroImageActions).props.onSaveDraft(draft); });
    expect(apply).toHaveBeenCalledWith(expect.objectContaining(draft), 'file:///saved.jpg', '');
  } finally { act(() => tree.unmount()); alert.mockRestore(); }
});
