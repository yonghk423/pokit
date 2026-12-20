import { clearPokitLocalStorage, localStorageClient } from './localStorageClient';
import { firstInstallGuidesEnabled, recordGuideShown } from './firstInstallGuides';
import { HERO_CARD_EDIT_HINT_KEY, isHeroCardEditHintPending } from './heroCardEditHintStorage';
import { HERO_CHARACTER_NAME_HINT_KEY, isHeroCharacterNameHintPending } from './heroCharacterNameHintStorage';
import { isHeroInfoHintPending } from './heroInfoHintStorage';
import { STORAGE_MIGRATION_FLAG_KEY, StorageKeys } from './storageKeys';
import { finishAgendaGuide, finishDiaryWritingGuideStep, finishCalendarIntroStep, initializeDiaryWritingGuide, finishPhotoGuide, isPhotoGuidePending,
  isAgendaGuidePending, isCalendarPanelOpened, markCalendarPanelOpened, readCalendarGuide, readCalendarIntro, readDiaryWritingGuide } from './diaryWritingGuideStorage';

jest.mock('expo-application', () => ({ __esModule: true, nativeApplicationVersion: '1.0', nativeBuildVersion: '100' }));

const key = 'pokit:diary-writing-guide:v1';

afterEach(clearPokitLocalStorage);

function expectGuidesOff() {
  expect(firstInstallGuidesEnabled()).toBe(false);
  expect(readCalendarGuide()).toBeUndefined();
  expect(readDiaryWritingGuide()).toBe('done');
  expect(isPhotoGuidePending()).toBe(false);
  expect(isAgendaGuidePending()).toBe(false);
  expect(isHeroCardEditHintPending()).toBe(false);
  expect(isHeroCharacterNameHintPending()).toBe(false);
  expect(isHeroInfoHintPending('diary')).toBe(false);
  expect(isCalendarPanelOpened('notes')).toBe(false);
  expect(isCalendarPanelOpened('plans')).toBe(false);
}

it('resumes the next step and stops showing the guide once both actions are complete', () => {
  expectGuidesOff();
  initializeDiaryWritingGuide();
  localStorageClient.setJson(StorageKeys.settings, { locale: 'ko' });
  expect(readDiaryWritingGuide()).toBe('clip');
  finishDiaryWritingGuideStep('dice');
  expect(readDiaryWritingGuide()).toBe('clip');
  finishDiaryWritingGuideStep('clip');
  initializeDiaryWritingGuide();
  expect(readDiaryWritingGuide()).toBe('dice');
  finishDiaryWritingGuideStep('dice');
  initializeDiaryWritingGuide();
  expect(readDiaryWritingGuide()).toBe('done');
});

it('only unlocks the last photo hint after a dice press and keeps it until the album opens', () => {
  expect(isPhotoGuidePending()).toBe(false);
  initializeDiaryWritingGuide();
  finishDiaryWritingGuideStep('dice');
  expect(isPhotoGuidePending()).toBe(false);
  finishDiaryWritingGuideStep('clip');
  expect(isPhotoGuidePending()).toBe(false);
  finishDiaryWritingGuideStep('dice');
  initializeDiaryWritingGuide();
  expect(isPhotoGuidePending()).toBe(true);
  finishPhotoGuide();
  finishDiaryWritingGuideStep('dice');
  expect(isPhotoGuidePending()).toBe(false);
});

it('skips the photo hint if the album was already opened before the dice', () => {
  initializeDiaryWritingGuide();
  finishPhotoGuide();
  finishDiaryWritingGuideStep('clip');
  finishDiaryWritingGuideStep('dice');
  expect(readDiaryWritingGuide()).toBe('done');
  expect(isPhotoGuidePending()).toBe(false);
});

it.each([STORAGE_MIGRATION_FLAG_KEY, StorageKeys.settings, StorageKeys.dayPlan, StorageKeys.welcomeIntro, HERO_CARD_EDIT_HINT_KEY,
  'pokit:calendar-notes-tutorial:v1', 'pokit:calendar-notes-hint-seen-v1', 'pokit:independent-notes',
  'pokit:calendar-range-plans-v1', 'pokit:comic-day:2026-10-27', 'yourday:diary-clip', 'lockflow:settings',
])('does not enroll a returning user whose only saved record is %s', existingKey => {
  localStorageClient.setItemRaw(existingKey, 'pending');
  initializeDiaryWritingGuide();
  expectGuidesOff();
  localStorageClient.removeItem(existingKey);
  initializeDiaryWritingGuide();
  expectGuidesOff();
});

it('guides the period tabs, quick add and connections once without completing other guides', () => {
  initializeDiaryWritingGuide();
  expect(readCalendarGuide()).toBe('notes');
  expect(readCalendarIntro()).toBeUndefined();
  markCalendarPanelOpened('notes');
  expect(readCalendarGuide()).toBe('plans');
  finishCalendarIntroStep('period');
  expect(readCalendarIntro()).toBeUndefined();
  markCalendarPanelOpened('plans');
  expect(readCalendarIntro()).toBe('period');
  finishCalendarIntroStep('quickAdd');
  expect(readCalendarIntro()).toBe('period');
  finishCalendarIntroStep('period');
  expect(readCalendarIntro()).toBe('quickAdd');
  finishCalendarIntroStep('quickAdd');
  initializeDiaryWritingGuide();
  expect(readCalendarIntro()).toBe('connect');
  finishCalendarIntroStep('quickAdd');
  expect(readCalendarIntro()).toBe('connect');
  finishCalendarIntroStep('connect');
  initializeDiaryWritingGuide();
  expect(readCalendarIntro()).toBeUndefined();
  expect(finishAgendaGuide()).toBe(true);
  expect(readDiaryWritingGuide()).toBe('clip');
});

it('remembers visits in reverse order and resumes at the first unfinished step', () => {
  initializeDiaryWritingGuide();
  markCalendarPanelOpened('plans');
  initializeDiaryWritingGuide();
  expect(readCalendarGuide()).toBe('notes');
  markCalendarPanelOpened('notes');
  expect(readCalendarGuide()).toBe('period');
  finishCalendarIntroStep('period');
  markCalendarPanelOpened('plans');
  expect(readCalendarIntro()).toBe('quickAdd');
});

it.each([null, 'done', 'connect'])('never replays an old launch guide (%s) on update', old => {
  localStorageClient.setItemRaw(key, 'done');
  if (old) localStorageClient.setItemRaw('pokit:calendar-intro:v1', old);
  localStorageClient.setItemRaw('pokit:calendar-notes-opened-v1', 'opened');
  localStorageClient.setItemRaw('pokit:calendar-plans-opened-v1', 'opened');
  initializeDiaryWritingGuide();
  expectGuidesOff();
  finishCalendarIntroStep('period');
  finishCalendarIntroStep('quickAdd');
  finishCalendarIntroStep('connect');
  initializeDiaryWritingGuide();
  markCalendarPanelOpened('plans');
  finishDiaryWritingGuideStep('dice');
  expect(localStorageClient.getItemRaw('pokit:photo-add-guide:v1')).toBeNull();
  expectGuidesOff();
});

it('offers the calendar hint once independently of writing steps', () => {
  initializeDiaryWritingGuide();
  initializeDiaryWritingGuide();
  expect(finishAgendaGuide()).toBe(true);
  expect(readDiaryWritingGuide()).toBe('clip');
  initializeDiaryWritingGuide();
  expect(finishAgendaGuide()).toBe(false);
});

it('skips shown hints after restart but waits for both real panel visits before the calendar tour', () => {
  initializeDiaryWritingGuide();
  recordGuideShown('notes');
  initializeDiaryWritingGuide();
  expect(readCalendarGuide()).toBe('plans');
  recordGuideShown('plans');
  initializeDiaryWritingGuide();
  expect(readCalendarGuide()).toBeUndefined();
  markCalendarPanelOpened('plans');
  expect(readCalendarIntro()).toBeUndefined();
  markCalendarPanelOpened('notes');
  for (const step of ['period', 'quickAdd', 'connect'] as const) {
    expect(readCalendarIntro()).toBe(step);
    recordGuideShown(step);
    initializeDiaryWritingGuide();
  }
  expect(readCalendarGuide()).toBeUndefined();
});

it('continues from unseen diary actions without replaying a visible hint after relaunch', () => {
  initializeDiaryWritingGuide();
  recordGuideShown('clip');
  recordGuideShown('info-diary');
  initializeDiaryWritingGuide();
  expect(readDiaryWritingGuide()).toBe('done');
  expect(isHeroInfoHintPending('diary')).toBe(false);
  expect(isHeroInfoHintPending('ai')).toBe(true);
  finishDiaryWritingGuideStep('clip');
  expect(readDiaryWritingGuide()).toBe('dice');
  recordGuideShown('dice');
  initializeDiaryWritingGuide();
  expect(readDiaryWritingGuide()).toBe('done');
  finishDiaryWritingGuideStep('dice');
  expect(isPhotoGuidePending()).toBe(true);
  recordGuideShown('photo');
  initializeDiaryWritingGuide();
  expect(isPhotoGuidePending()).toBe(false);
});

it('skips existing installations including unfinished writing guides', () => {
  localStorageClient.setItemRaw(key, 'dice');
  localStorageClient.setItemRaw(HERO_CARD_EDIT_HINT_KEY, 'pending');
  localStorageClient.setItemRaw(HERO_CHARACTER_NAME_HINT_KEY, 'pending');
  localStorageClient.setItemRaw('pokit:photo-add-guide:v1', 'pending');
  localStorageClient.setItemRaw('pokit:agenda-guide:v1', 'pending');
  localStorageClient.setItemRaw('pokit:calendar-intro:v2', 'quickAdd');
  initializeDiaryWritingGuide();
  expectGuidesOff();
  markCalendarPanelOpened('plans');
  markCalendarPanelOpened('notes');
  finishDiaryWritingGuideStep('dice');
  expect(finishAgendaGuide()).toBe(false);
  expectGuidesOff();
});

it.each(['nativeApplicationVersion', 'nativeBuildVersion'])('retires unfinished steps on a later %s', field => {
  const app = jest.requireMock('expo-application');
  const original = app[field];
  initializeDiaryWritingGuide();
  markCalendarPanelOpened('notes');
  markCalendarPanelOpened('plans');
  finishCalendarIntroStep('period');
  expect(readCalendarGuide()).toBe('quickAdd');
  try {
    app[field] = '999';
    initializeDiaryWritingGuide();
    expectGuidesOff();
  } finally {
    app[field] = original;
  }
  initializeDiaryWritingGuide();
  expectGuidesOff();
});
