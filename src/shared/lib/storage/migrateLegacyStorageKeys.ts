import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import {
  LegacyStorageKeys,
  STORAGE_MIGRATION_FLAG_KEY,
  StorageKeys,
} from './storageKeys';

/**
 * `lockflow:*` 키를 `pokit:*`로 1회 복사한다.
 * 신규 키에 값이 없고 레거시 키에만 있을 때만 이전한다.
 * 이번 실행에서 마이그레이션 플래그를 처음 저장한 경우에만 true를 반환한다.
 */
export async function migrateLegacyStorageKeys(): Promise<boolean> {
  if (Platform.OS === 'web') return false;

  try {
    const alreadyMigrated = await AsyncStorage.getItem(STORAGE_MIGRATION_FLAG_KEY);
    if (alreadyMigrated === '1') return false;

    const pairs = Object.keys(StorageKeys) as (keyof typeof StorageKeys)[];
    for (const name of pairs) {
      const nextKey = StorageKeys[name];
      const legacyKey = LegacyStorageKeys[name];
      const [nextValue, legacyValue] = await AsyncStorage.multiGet([nextKey, legacyKey]).then(
        (rows) => rows.map(([, value]) => value),
      );

      if ((nextValue == null || nextValue === '') && legacyValue != null && legacyValue !== '') {
        await AsyncStorage.setItem(nextKey, legacyValue);
      }
    }

    await AsyncStorage.setItem(STORAGE_MIGRATION_FLAG_KEY, '1');
    return true;
  } catch {
    // 마이그레이션 실패는 앱 기동을 막지 않음
    return false;
  }
}
