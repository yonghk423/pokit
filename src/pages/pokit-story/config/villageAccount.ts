import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { getSupabaseUrl } from '@shared/config/supabase';
import { getHeroAiAuthClient } from '@shared/lib/supabase/heroAiAuth';
import { clearReaderDrafts } from './villageDrafts';
import { VILLAGE_PROJECT_URL, VILLAGE_ENABLED } from './pokitStoryUrl';
import { villageTransfer } from './village';

export const useVillageAccount = create<{
  status: 'active' | 'deleting' | 'deleted' | 'cleanup';
}>(() => ({ status: 'active' }));
export const localReaderKey = 'daylight.village.local-reader';
const cleanupKey = 'daylight.village.pending-cleanup';
const options = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};
export const deviceDrafts = {
  read: (key: string) => SecureStore.getItemAsync(key, options),
  write: (key: string, value: string) =>
    SecureStore.setItemAsync(key, value, options),
  remove: (key: string) => SecureStore.deleteItemAsync(key, options),
};

// Keep cleanup retryable without touching another reader's private library or creating a new account.
async function finishCleanup(owner: string, live: boolean, fixture: boolean) {
  await clearReaderDrafts(deviceDrafts, owner);
  if (fixture) {
    if ((await SecureStore.getItemAsync(localReaderKey)) === owner)
      await SecureStore.deleteItemAsync(localReaderKey);
  } else if (live) {
    const client = getHeroAiAuthClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (data.session?.user.id === owner) {
      const signedOut = await client.auth.signOut({ scope: 'local' });
      if (signedOut.error) throw signedOut.error;
    }
  }
  await deviceDrafts.remove(cleanupKey);
}
export async function hasPendingCleanup() {
  return !!(await deviceDrafts.read(cleanupKey));
}
export async function deleteMyDaylightAccount() {
  if (!VILLAGE_ENABLED || useVillageAccount.getState().status === 'deleting')
    throw Error('unavailable');
  if (getSupabaseUrl() !== VILLAGE_PROJECT_URL)
    throw Error('different_environment');
  const previous = useVillageAccount.getState().status;
  useVillageAccount.setState({ status: 'deleting' });
  let deleted = false;
  let cleanupFailed = false;
  try {
    const pending = await deviceDrafts.read(cleanupKey);
    if (pending) {
      const record = JSON.parse(pending);
      // Legacy development cleanup records represent already-deleted accounts.
      // Finish device cleanup without contacting a local server or signing out a live account.
      deleted = true;
      await finishCleanup(record.owner, record.live === true, record.fixture === true);
      return 'deleted';
    }
    const client = getHeroAiAuthClient();
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    if (!data.session) return 'empty';
    if (!data.session.user.is_anonymous) throw Error('not_anonymous');
    const owner = data.session.user.id;
    const result = await client.rpc('delete_my_daylight_account', {
      confirm_deletion: true,
    });
    if (result.error || result.data !== true) throw Error('delete_failed');
    deleted = true;
    await deviceDrafts.write(cleanupKey, JSON.stringify({ owner, fixture: false, live: true }));
    await finishCleanup(owner, true, false);
    return 'deleted';
  } catch {
    cleanupFailed = deleted;
    return deleted ? 'cleanup' : 'failed';
  } finally {
    if (deleted) {
      villageTransfer.compose = undefined;
      villageTransfer.returnToBook = undefined;
      villageTransfer.reveal = undefined;
    }
    useVillageAccount.setState({
      status: cleanupFailed ? 'cleanup' : deleted ? 'deleted' : previous,
    });
  }
}

export const accountCopy = {
  ko: {
    label: '익명 계정 삭제',
    desc: '마을과 연결된 계정과 서버 기록을 삭제합니다.',
    confirm: '익명 계정을 영구 삭제할까요?',
    body: '추천, 공감, 닉네임, 차단 내역과 초안이 지워져요. 이 계정에 연결된 AI 생성·추천 기록도 삭제돼요. 서재, 일기와 구독은 유지돼요. 신고 내용은 30일, 운영 이력은 90일 동안 별도 보관한 뒤 정리해요. 삭제는 되돌릴 수 없어요.',
    deleted: '익명 계정을 삭제했어요.',
    empty: '연결된 익명 계정이 없어요.',
    failed: '삭제를 확인하지 못했어요. 다시 시도해 주세요.',
    cleanup: '계정은 삭제됐어요. 기기 정리를 위해 설정에서 다시 시도해 주세요.',
    start: '새 익명 계정으로 시작',
    deleting: '삭제 중…',
  },
  en: {
    label: 'Delete anonymous account',
    desc: 'Remove your account and linked server records.',
    confirm: 'Permanently delete this anonymous account?',
    body: 'This removes picks, likes, nickname, blocks, drafts and AI generation and recommendation records linked to this account. Your library, diary and subscriptions remain. Report evidence is kept for 30 days and moderation logs for 90 days before cleanup. This cannot be undone.',
    deleted: 'Anonymous account deleted.',
    empty: 'No anonymous account is connected.',
    failed: 'Deletion could not be confirmed. Try again.',
    cleanup: 'Account deleted. Retry in Settings to finish device cleanup.',
    start: 'Start with a new anonymous account',
    deleting: 'Deleting…',
  },
  ja: {
    label: '匿名アカウントを削除',
    desc: 'アカウントと関連するサーバー記録を削除します。',
    confirm: '匿名アカウントを完全に削除しますか？',
    body: '投稿、共感、名前、ブロック、下書き、同じアカウントのAI生成とおすすめの履歴を削除します。本棚、日記、契約は残ります。通報内容は30日、対応履歴は90日の保存後に削除します。元に戻せません。',
    deleted: '匿名アカウントを削除しました。',
    empty: '匿名アカウントはありません。',
    failed: '削除を確認できません。再試行してください。',
    cleanup: 'アカウントを削除しました。端末の整理は設定で再試行してください。',
    start: '新しい匿名アカウントで開始',
    deleting: '削除中…',
  },
  'zh-TW': {
    label: '刪除匿名帳號',
    desc: '刪除帳號及相關伺服器紀錄。',
    confirm: '永久刪除此匿名帳號？',
    body: '將刪除推薦、愛心、暱稱、封鎖、草稿及同一帳號的 AI 生成與推薦紀錄。書櫃、日記和訂閱會保留。檢舉內容保留 30 天，處理紀錄保留 90 天後清除。此操作無法復原。',
    deleted: '已刪除匿名帳號。',
    empty: '沒有連結的匿名帳號。',
    failed: '無法確認刪除，請重試。',
    cleanup: '帳號已刪除。請在設定中重試以清理裝置。',
    start: '使用新的匿名帳號開始',
    deleting: '刪除中…',
  },
};
