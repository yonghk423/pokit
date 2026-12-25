import {
  createCustomFlowCategoryId,
  CUSTOM_FLOW_CATEGORY_PREFIX,
  defaultCustomFlowPickerLabel,
  isCustomFlowCategoryKey,
} from './customFlowCategoryKey';

describe('customFlowCategoryKey', () => {
  it('validates custom flow keys', () => {
    expect(isCustomFlowCategoryKey('reading')).toBe(false);
    expect(isCustomFlowCategoryKey(`${CUSTOM_FLOW_CATEGORY_PREFIX}abc`)).toBe(false);
    expect(isCustomFlowCategoryKey(`${CUSTOM_FLOW_CATEGORY_PREFIX}abcdefgh`)).toBe(true);
  });

  it('creates prefixed ids', () => {
    const id = createCustomFlowCategoryId();
    expect(id.startsWith(CUSTOM_FLOW_CATEGORY_PREFIX)).toBe(true);
    expect(isCustomFlowCategoryKey(id)).toBe(true);
  });

  it('builds generic picker label without internal id', () => {
    expect(defaultCustomFlowPickerLabel('reading')).toBe('오늘의 주인공');
    expect(defaultCustomFlowPickerLabel(`${CUSTOM_FLOW_CATEGORY_PREFIX}abcd1234`)).toBe('오늘의 주인공');
    expect(defaultCustomFlowPickerLabel(`${CUSTOM_FLOW_CATEGORY_PREFIX}preset_abstain`)).toBe(
      '오늘의 주인공',
    );
  });
});
