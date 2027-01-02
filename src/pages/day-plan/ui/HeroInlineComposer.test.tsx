import { HeroImageActions } from './HeroImageActions';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { HeroInlineComposer } from './HeroInlineComposer';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { saveHeroOriginalPhoto } from '../lib/heroOriginalPhoto';
jest.mock('./HeroPolaroidProcessor', () => ({ HeroPolaroidProcessor: () => null }));
jest.mock('../model/heroCameraStyle', () => ({ useHeroCameraStyle: () => 'mini-evo', HERO_CAMERA_IMAGES: { 'mini-evo': 1 } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@features/subscriptions', () => {
  const store = jest.requireMock('@features/subscriptions/model/subscriptionStore');
  return { ...store, selectCanTestProStoreItems: store.selectIsPro };
});
jest.mock('@features/subscriptions/model/subscriptionStore', () => ({ selectIsPro: (state: { isPro: boolean }) => state.isPro, useSubscriptionStore: (selector: (state: { isPro: boolean }) => boolean) => selector({ isPro: false }) }));
jest.mock('@shared/lib/i18n', () => ({ t: (key: string) => key, useTranslation: () => ({ t: (key: string) => key }) }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), UIImagePickerPresentationStyle: { FULL_SCREEN: 'fullScreen' } }));
jest.mock('../lib/heroOriginalPhoto', () => ({ saveHeroOriginalPhoto: jest.fn(), saveHeroOriginalPhotoMetadata: jest.fn() }));
jest.mock('@shared/lib/haptics/tapHaptic', () => ({ tapHaptic: jest.fn() }));
jest.mock('@shared/ui/paper-grain', () => ({ PaperGrain: () => null }));
jest.mock('./HeroSceneImage', () => ({ ComicSceneImage: jest.requireActual('react-native').View }));
it('edits the imported photo front and back in the preview and saves both together', async () => {
  jest.mocked(saveHeroOriginalPhoto).mockResolvedValue('file:///Documents/hero-photos/selected.jpg');
  const onApply = jest.fn(async () => undefined);
  const onClose = jest.fn();
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer initialOriginalPhoto={{ uri: 'file:///album/selected.jpg', fileName: 'selected.jpg', width: 1200, height: 1800 }} ink="#222" onApply={onApply} onClose={onClose} />); });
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
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ title: '한 장의 기억', memo: '오래 기억할 하루' }), 'file:///Documents/hero-photos/selected.jpg');
  } finally { act(() => tree.unmount()); }
});

it.each([0.4, 2 / 3, 1, 16 / 9, 4])('fits the whole imported print without cropping or scrolling at ratio %s', ratio => {
  const { fitImportedPhoto } = jest.requireActual('./HeroPhotoImportPreview');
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
  const { HeroPhotoImportPreview } = jest.requireActual('./HeroPhotoImportPreview');
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer initialOriginalPhoto={{ uri: 'file:///album/upload.jpg' }} ink="#222" onApply={onApply} onClose={jest.fn()} />); });
  try {
    const draft = { title: 'Upload', memo: 'Story', date: '2026.11.13', photoFit, showDate: false, film: 'original' as const };
    await act(async () => { await tree.root.findByType(HeroPhotoImportPreview).props.onSave(draft); });
    expect(onApply).toHaveBeenCalledWith(expect.objectContaining({
      originalArtworkUri: 'file:///Documents/hero-photos/upload.jpg',
      polaroidSettings: draft,
    }), 'file:///Documents/hero-photos/upload.jpg');
  } finally { act(() => tree.unmount()); }
});

it('rejects failed photo saves to keep the editor open and permits retry with the same draft', async () => {
  jest.mocked(saveHeroOriginalPhoto).mockRejectedValueOnce(new Error('Network request failed')).mockResolvedValueOnce('file:///saved.jpg');
  const apply = jest.fn(), close = jest.fn();
  const alert = jest.spyOn(jest.requireActual('react-native').Alert, 'alert').mockImplementation(() => undefined);
  let tree!: ReactTestRenderer;
  await act(async () => { tree = create(<HeroInlineComposer initialOriginalPhoto={{uri:'file:///selected.jpg'}} title="사진 제목" memo="사진 기록" ink="#222" onApply={apply} onClose={close} />); });
  const draft = {title:'사진 제목',memo:'사진 기록',pen:'#222'};
  try {
    await act(async () => { await expect(tree.root.findByType(HeroImageActions).props.onSaveDraft(draft)).rejects.toThrow('Network request failed'); });
    expect(apply).not.toHaveBeenCalled();
    expect(close).not.toHaveBeenCalled();
    expect(tree.root.findByType(HeroImageActions).props.title).toBe('사진 제목');
    expect(tree.root.findByType(HeroImageActions).props.memo).toBe('사진 기록');
    await act(async () => { await tree.root.findByType(HeroImageActions).props.onSaveDraft(draft); });
    expect(apply).toHaveBeenCalledWith(expect.objectContaining(draft), 'file:///saved.jpg');
  } finally { act(() => tree.unmount()); alert.mockRestore(); }
});
