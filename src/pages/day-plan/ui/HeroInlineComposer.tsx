import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Keyboard, Platform } from 'react-native';
import { removeSavedPickerFile } from '@shared/lib/media/removeSavedPickerFile';
import type { PolaroidDraft } from './HeroPolaroidEditor';
import { HeroPhotoImportPreview, type ImportedHeroPhoto } from './HeroPhotoImportPreview';
import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { DayPlanShellBackgroundContext, DayPlanComposerKeyboardContext } from '../model/dayPlanHeaderActions';
import { useTranslation } from '@shared/lib/i18n';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';
import type { HeroCardText } from './HeroCardCaption';
import { saveHeroOriginalPhoto, saveHeroOriginalPhotoMetadata } from '../lib/heroOriginalPhoto';

export const HERO_SELECTED_PAPER_KEY = 'pokit:hero-selected-generation-paper-v1';

export type HeroImportedCardText = HeroCardText & { originalArtworkUri?: string; polaroidSettings?: PolaroidDraft };

export function HeroInlineComposer({
  visible = true, title = '', memo = '', ink, initialOriginalPhoto,
  importedPhotoEmbedded = false, onApply, onClose,
}: {
  importedPhotoEmbedded?: boolean;
  initialOriginalPhoto: ImportedHeroPhoto;
  visible?: boolean;
  title?: string;
  memo?: string;
  ink: string;
  onApply: (text: HeroImportedCardText, uri: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const isDark = useColorScheme() === 'dark';
  const mainBackground = isDark ? '#262B28' : '#F7F6F4';
  const setComposerKeyboardOpen = useContext(DayPlanComposerKeyboardContext);
  const setShellBackground = useContext(DayPlanShellBackgroundContext);
  const [keyboardTop, setKeyboardTop] = useState<number | null>(() => Keyboard.metrics?.()?.screenY ?? null);
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', event => {
      if (visible && Platform.OS === 'ios' && event) Keyboard.scheduleLayoutAnimation?.(event);
      setKeyboardTop(event?.endCoordinates.screenY ?? null);
    });
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', event => {
      if (visible && Platform.OS === 'ios' && event) Keyboard.scheduleLayoutAnimation?.(event);
      setKeyboardTop(null);
    });
    return () => { show.remove(); hide.remove(); };
  }, [visible]);
  useLayoutEffect(() => {
    setComposerKeyboardOpen?.(visible && keyboardTop !== null);
    return () => setComposerKeyboardOpen?.(false);
  }, [visible, keyboardTop, setComposerKeyboardOpen]);
  const [paper] = useState(() => {
    const saved = localStorageClient.getItemRaw(HERO_SELECTED_PAPER_KEY);
    const savedPaper = saved && /^#[0-9a-f]{6}$/i.test(saved) ? saved : undefined;
    return savedPaper ?? '#FFFFFF';
  });
  const uiInk = isDark ? '#EEECE6' : '#202020';
  useEffect(() => {
    if (!visible) return;
    setShellBackground?.(mainBackground);
    return () => setShellBackground?.(null);
  }, [visible, mainBackground, setShellBackground]);
  const [draftTitle, setDraftTitle] = useState(title);
  const [text, setText] = useState(memo);
  const [originalPhoto, setOriginalPhoto] = useState(initialOriginalPhoto);
  const [importingPhoto, setImportingPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const chooseOriginalPhoto = async () => {
    if (locked.current) return;
    locked.current = true; setImportingPhoto(true); setError(null);
    Keyboard.dismiss();
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const picker = require('expo-image-picker') as typeof import('expo-image-picker');
      const result = await picker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsEditing: false, allowsMultipleSelection: false, presentationStyle: picker.UIImagePickerPresentationStyle.FULL_SCREEN });
      if (alive.current && !result.canceled && result.assets[0]?.uri) {
        const asset = result.assets[0];
        setOriginalPhoto({ uri: asset.uri, fileName: asset.fileName, width: asset.width, height: asset.height });
      }
    } catch {
      if (alive.current) setError(t('comicDay.photo.pickError'));
    } finally {
      locked.current = false;
      if (alive.current) setImportingPhoto(false);
    }
  };
  const saveOriginalPhoto = async (draft?: PolaroidDraft) => {
    if (locked.current) return;
    locked.current = true; setImportingPhoto(true); setError(null); Keyboard.dismiss();
    try {
      const originalUri = await saveHeroOriginalPhoto(originalPhoto.uri, originalPhoto.fileName);
      let photoUri = originalUri;
      if (draft?.processedUri) {
        const { manipulateAsync, SaveFormat } = await import('expo-image-manipulator');
        const processed = await manipulateAsync(draft.processedUri, [], { format: SaveFormat.JPEG, compress: 0.9 });
        photoUri = processed.uri;
      }
      let uri: string;
      try { uri = photoUri === originalUri ? originalUri : await saveHeroOriginalPhoto(photoUri, originalPhoto.fileName); }
      finally {
        if (photoUri !== originalUri) {
          const fs = await import('expo-file-system/legacy');
          await fs.deleteAsync(photoUri, { idempotent: true }).catch(() => undefined);
        }
      }
      if (!alive.current) return;
      const { processedUri: _processedUri, ...settings } = draft ?? {} as PolaroidDraft;
      await onApply({ originalArtworkUri: originalUri, ...(draft ? { polaroidSettings: { ...settings, photoFit: settings.photoFit ?? 'cover' } } : {}), title: (draft?.title ?? draftTitle).trim(), memo: (draft?.memo ?? text).trim(), paper, pen: draft?.pen ?? ink, ...(draft?.fontId ? { fontId: draft.fontId } : {}) }, uri);
      saveHeroOriginalPhotoMetadata({ uri, title: (draft?.title ?? draftTitle).trim(), memo: (draft?.memo ?? text).trim(), createdAt: Date.now() });
      await removeSavedPickerFile(originalPhoto.uri);
    } catch (failure) {
      if (alive.current) setError(t('comicDay.photo.saveError'));
      if (draft) throw failure;
    } finally {
      locked.current = false;
      if (alive.current) setImportingPhoto(false);
    }
  };

  return (
    <HeroPhotoImportPreview embedded={importedPhotoEmbedded} photo={originalPhoto}
      title={draftTitle} memo={text} ink={uiInk} onTitleChange={setDraftTitle}
      onMemoChange={setText} onPick={() => { void chooseOriginalPhoto(); }}
      visible={visible} busy={importingPhoto} error={error} onSave={saveOriginalPhoto}
      onClose={onClose} />
  );
}
