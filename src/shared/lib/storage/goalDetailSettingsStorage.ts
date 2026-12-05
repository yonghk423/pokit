import { localStorageClient } from './localStorageClient';
import { StorageKeys } from './storageKeys';

type GoalDetailSettingsStorageShape = {
  byCategory?: Record<string, unknown>;
  byBlockId?: Record<string, unknown>;
  /** 「설정 완료」로 확정된 카테고리 — 담기 탭·목록 부제 표시 */
  committedCategoryKeys?: string[];
  /** 구 저장분을 committed로 한 번 옮김 */
  committedCategoryKeysMigrated?: boolean;
};

type GoalDetailCategoryConfigListener = (categoryKey: string) => void;
const categoryConfigListeners = new Set<GoalDetailCategoryConfigListener>();

function notifyGoalDetailCategoryConfigChanged(categoryKey: string): void {
  for (const listener of categoryConfigListeners) {
    listener(categoryKey);
  }
}

/** 카테고리 설정(이름·아이콘·색상 등) 변경 구독 — 화면 간 즉시 동기화용 */
export function subscribeGoalDetailCategoryConfig(
  listener: GoalDetailCategoryConfigListener,
): () => void {
  categoryConfigListeners.add(listener);
  return () => {
    categoryConfigListeners.delete(listener);
  };
}

function readRoot(): GoalDetailSettingsStorageShape {
  const raw =
    localStorageClient.getJson<GoalDetailSettingsStorageShape>(
      StorageKeys.goalDetailSettings,
    ) ?? {};
  return raw && typeof raw === 'object' ? raw : {};
}

/**
 * 최초 1회 마이그레이션: 예전 저장(JSON에 committed 필드 없음)만 byCategory 키를 committed로 옮김.
 * 이후에는 「설정 완료」로만 committed에 추가(자동 저장만으로는 부제 표시 안 함).
 */
function ensureCommittedCategoryMigration(): void {
  const root = readRoot();
  if (root.committedCategoryKeysMigrated === true) return;

  const hadCommittedField = 'committedCategoryKeys' in root;
  const fromSaved = Object.keys(root.byCategory ?? {});
  const nextCommitted =
    !hadCommittedField && fromSaved.length > 0
      ? [...new Set(fromSaved)]
      : [...(root.committedCategoryKeys ?? [])];

  localStorageClient.setJson(StorageKeys.goalDetailSettings, {
    ...root,
    committedCategoryKeys: nextCommitted,
    committedCategoryKeysMigrated: true,
  });
}

export function loadGoalDetailCategoryConfig(categoryKey: string): unknown | null {
  if (!categoryKey) return null;
  const root = readRoot();
  const byCategory = root.byCategory ?? {};
  return Object.prototype.hasOwnProperty.call(byCategory, categoryKey)
    ? byCategory[categoryKey]
    : null;
}

/** 저장된 카테고리 설정 키 목록(사용자 정의 `customFlow:` 복구에 사용) */
export function listGoalDetailCategoryConfigKeys(): string[] {
  const root = readRoot();
  return Object.keys(root.byCategory ?? {});
}

/** 담기 탭·우선순위 목록 부제: 목표 상세에서 「설정 완료」를 누른 카테고리만 */
export function hasGoalDetailCommittedCategory(categoryKey: string): boolean {
  ensureCommittedCategoryMigration();
  const root = readRoot();
  return (root.committedCategoryKeys ?? []).includes(categoryKey);
}

export function appendGoalDetailCommittedCategoryKeys(keys: string[]): void {
  const trimmed = keys.map((k) => k.trim()).filter(Boolean);
  if (trimmed.length === 0) return;
  ensureCommittedCategoryMigration();
  const root = readRoot();
  const set = new Set(root.committedCategoryKeys ?? []);
  trimmed.forEach((k) => set.add(k));
  localStorageClient.setJson(StorageKeys.goalDetailSettings, {
    ...root,
    committedCategoryKeys: [...set],
  });
}

export function saveGoalDetailCategoryConfig(
  categoryKey: string,
  config: unknown,
): void {
  if (!categoryKey) return;
  const root = readRoot();
  const byCategory = { ...(root.byCategory ?? {}) };
  byCategory[categoryKey] = config;
  localStorageClient.setJson(StorageKeys.goalDetailSettings, {
    ...root,
    byCategory,
    byBlockId: root.byBlockId ?? {},
  });
  notifyGoalDetailCategoryConfigChanged(categoryKey);
}

/** 카테고리 설정/확정 표시를 제거한다. (`byBlockId`는 블록 단위라 유지) */
export function removeGoalDetailCategoryConfig(categoryKey: string): void {
  const key = categoryKey.trim();
  if (!key) return;
  const root = readRoot();
  const byCategory = { ...(root.byCategory ?? {}) };
  if (Object.prototype.hasOwnProperty.call(byCategory, key)) {
    delete byCategory[key];
  }
  const committedCategoryKeys = (root.committedCategoryKeys ?? []).filter((k) => k !== key);
  localStorageClient.setJson(StorageKeys.goalDetailSettings, {
    ...root,
    byCategory,
    byBlockId: root.byBlockId ?? {},
    committedCategoryKeys,
  });
  notifyGoalDetailCategoryConfigChanged(key);
}

export function loadGoalDetailBlockConfig(blockId: string): unknown | null {
  if (!blockId) return null;
  const root = readRoot();
  const byBlockId = root.byBlockId ?? {};
  return Object.prototype.hasOwnProperty.call(byBlockId, blockId)
    ? byBlockId[blockId]
    : null;
}

export function saveGoalDetailBlockConfig(blockId: string, config: unknown): void {
  if (!blockId) return;
  const root = readRoot();
  const byBlockId = { ...(root.byBlockId ?? {}) };
  byBlockId[blockId] = config;
  localStorageClient.setJson(StorageKeys.goalDetailSettings, {
    ...root,
    byCategory: root.byCategory ?? {},
    byBlockId,
  });
}

/** A photo can be shared by the category template and an individual session note. */
export function removeGoalDetailImageReferences(matches: (uri: string) => boolean) {
  const root = readRoot();
  let changed = false;
  const changedCategories: string[] = [];
  function clean(entries: Record<string, unknown> | undefined, categoryKeys?: string[]) {
    if (!entries) return entries;
    const next = { ...entries };
    for (const [key, entry] of Object.entries(entries)) {
      let containsDeletedImage = false;
      const json = JSON.stringify(entry, (field, value) => {
        if (field === 'imageUri' && typeof value === 'string' && matches(value)) {
          containsDeletedImage = true;
          return undefined;
        }
        return value;
      });
      if (containsDeletedImage) {
        changed = true;
        next[key] = JSON.parse(json);
        categoryKeys?.push(key);
      }
    }
    return next;
  }
  const byCategory = clean(root.byCategory, changedCategories);
  const byBlockId = clean(root.byBlockId);
  if (changed) {
    localStorageClient.setJson(StorageKeys.goalDetailSettings, { ...root, byCategory, byBlockId });
    changedCategories.forEach(notifyGoalDetailCategoryConfigChanged);
  }
}
