import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { NativeModules } from 'react-native';
import { readIndependentNotes, saveIndependentNotes } from '@pages/day-plan/model/calendarNotes';
import { applyShares, useSharedNoteLinks } from './useSharedNoteLinks';

it('merges multiple iOS shares into the selected note exactly once without replacing tasks or text', () => {
  const target = { id: 'travel', text: 'Travel', updatedAt: 1, todos: [{ id: '1', text: 'Book', completed: false }] };
  const other = { id: 'other', text: '', updatedAt: 1 };
  const item = { id: 'one', noteId: 'travel', url: 'https://example.com', createdAt: 2, title: '' };
  const shares = [{ ...item, id: 'two', url: 'https://example.com/news', createdAt: 3 }, item];
  const { result } = applyShares([other, target], shares);
  expect(result).toEqual([{ ...target, updatedAt: 3, links: [{ url: 'https://example.com/news' }, { url: 'https://example.com/' }] }, other]);
  expect(applyShares(result, shares).result).toBe(result);
});

it('creates a note when requested or when a destination no longer exists', () => {
  const item = { id: 'one', noteId: '', url: 'https://example.com', createdAt: 2, title: 'New note' };
  const shares = [item, { ...item, id: 'two', noteId: 'deleted' }];
  const { result } = applyShares([], shares);
  expect(result.map(n => [n.id, n.text])).toEqual([['shared-two', ''], ['shared-one', 'New note']]);
  expect(applyShares(result, shares).result).toBe(result);
});

it('publishes only note titles and acknowledges a pending share after persistence', async () => {
  const existing = { id: 'trip', text: 'Travel\nDetails', updatedAt: 1 };
  saveIndependentNotes([existing]);
  const bridge = {
    syncShareNotes: jest.fn(),
    pendingNoteLinks: jest.fn(async () => [{ id: '123', noteId: 'trip', title: '', createdAt: 4, url: 'https://site.test/trip' }]),
    ackNoteLinks: jest.fn(),
  };
  const original = NativeModules.PokitWidgetSync;
  NativeModules.PokitWidgetSync = bridge;
  function Hook() {
    useSharedNoteLinks(true, 1);
    return null;
  }
  let tree!: ReactTestRenderer;
  try {
    await act(async () => { tree = create(createElement(Hook)); });
    expect(bridge.syncShareNotes).toHaveBeenCalledWith([{ id: 'trip', title: 'Travel' }]);
    expect(readIndependentNotes()[0].links).toEqual([{ url: 'https://site.test/trip' }]);
    expect(bridge.ackNoteLinks).toHaveBeenCalledWith(['123']);
  } finally {
    act(() => tree.unmount());
    NativeModules.PokitWidgetSync = original;
  }
});

it('supports a second share to a newly created note before the app reopens', () => {
  const first = { id: 'abc', noteId: '', url: 'https://a.test/', title: 'Trip', createdAt: 1 };
  const second = { ...first, id: 'def', noteId: 'shared-abc', createdAt: 2, url: 'https://b.test/', pageTitle: 'Hotel' };
  const { result } = applyShares([], [second, first]);
  expect(result).toHaveLength(1);
  expect(result[0]).toMatchObject({ text: 'Trip', links: [{ url: second.url, sharedTitle: 'Hotel' }, { url: first.url }] });
});
