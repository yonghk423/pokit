import { localStorageClient } from './localStorageClient';
import { HERO_CARD_EDIT_HINT_KEY } from './heroCardEditHintStorage';
import { finishAgendaGuide, finishDiaryWritingGuideStep, initializeDiaryWritingGuide, readDiaryWritingGuide } from './diaryWritingGuideStorage';

const key = 'pokit:diary-writing-guide:v1';

afterEach(() => {
  localStorageClient.removeItem(key);
  localStorageClient.removeItem('pokit:agenda-guide:v1');
  localStorageClient.removeItem(HERO_CARD_EDIT_HINT_KEY);
});

it('resumes the next step and stops showing the guide once both actions are complete', () => {
  initializeDiaryWritingGuide();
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

it('does not introduce the guide to a returning user', () => {
  localStorageClient.setItemRaw(HERO_CARD_EDIT_HINT_KEY, 'pending');
  initializeDiaryWritingGuide();
  expect(readDiaryWritingGuide()).toBe('done');
});

it('offers the calendar hint once independently of writing steps', () => {
  initializeDiaryWritingGuide();
  initializeDiaryWritingGuide();
  expect(finishAgendaGuide()).toBe(true);
  expect(readDiaryWritingGuide()).toBe('clip');
  initializeDiaryWritingGuide();
  expect(finishAgendaGuide()).toBe(false);
});

it('skips existing installations including unfinished writing guides', () => {
  localStorageClient.setItemRaw(key, 'dice');
  initializeDiaryWritingGuide();
  expect(finishAgendaGuide()).toBe(false);
});
