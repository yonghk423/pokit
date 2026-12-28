import * as SecureStore from 'expo-secure-store';
import { create } from 'zustand';
import { getSupabaseUrl } from '@shared/config/supabase';
import { readAppleGrant, forgetAppleGrant } from '@shared/lib/supabase/villageApple';
import { socialReader } from '@shared/lib/supabase/villageSocial';
import { currentVillageUser, getVillageAuthClient } from '@shared/lib/supabase/villageAuth';
import { clearReaderDrafts } from './villageDrafts';
import { VILLAGE_PROJECT_URL, VILLAGE_ENABLED } from './pokitStoryUrl';
import { villageTransfer } from './village';
import { forgetVillageVisits } from './villageUsage';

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
    await forgetAppleGrant(owner);
    const user = await currentVillageUser();
    if (user?.id === owner) {
      const signedOut = await getVillageAuthClient().auth.signOut({ scope: 'local' });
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
      return record.manualApple === true ? 'appleManual' : 'deleted';
    }
    const user = await currentVillageUser();
    if (!user || user.is_anonymous) return 'empty';
    if (!socialReader(user)) throw Error('unsupported_account');
    const owner = user.id;
    const client = getVillageAuthClient();
    let manualApple = false;
    if (user.identities?.some(i => i.provider === 'apple')) {
      const appleRefresh = await readAppleGrant(owner).catch(() => null);
      const result = await client.functions.invoke('village-apple-delete', {
        body: { owner, confirmDeletion: true, appleRefresh },
        timeout: 40000,
      });
      if (result.error || result.data?.deleted !== true) throw Error('delete_failed');
      manualApple = result.data.revoked !== true;
    } else {
      const result = await client.rpc('delete_my_daylight_account', { confirm_deletion: true });
      if (result.error || result.data !== true) throw Error('delete_failed');
    }
    deleted = true;
    await deviceDrafts.write(cleanupKey, JSON.stringify({ owner, fixture: false, live: true, manualApple }));
    await finishCleanup(owner, true, false);
    return manualApple ? 'appleManual' : 'deleted';
  } catch {
    cleanupFailed = deleted;
    return deleted ? 'cleanup' : 'failed';
  } finally {
    if (deleted) {
      forgetVillageVisits();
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
    label: '빌리지 계정 삭제',
    appleManual: '빌리지 계정은 삭제됐어요. Apple 연결은 설정 → 내 이름 → Apple로 로그인 → Daylight → 삭제에서 해제해 주세요.',
    appleManage: 'Apple 계정 열기',
    desc: '마을과 연결된 계정과 서버 기록을 삭제합니다.',
    confirm: '빌리지 계정을 영구 삭제할까요?',
    body: '마을에 올린 글, 공감, 북마크, 닉네임, 차단 내역과 초안이 지워져요. 이 계정에 남아 있는 과거 AI 생성 및 추천 기록도 함께 삭제돼요. 서재, 일기와 구독은 유지돼요. 신고 내용은 30일, 운영 이력은 90일 동안 별도 보관한 뒤 정리해요. 삭제는 되돌릴 수 없어요.',
    deleted: '빌리지 계정을 삭제했어요.',
    empty: '연결된 빌리지 계정이 없어요.',
    failed: '삭제를 확인하지 못했어요. 다시 시도해 주세요.',
    cleanup: '계정은 삭제됐어요. 기기 정리를 위해 설정에서 다시 시도해 주세요.',
    start: '로그인 없이 둘러보기',
    deleting: '삭제 중…',
  },
  en: {
    label: 'Delete Village account',
    appleManual: 'Your Village account was deleted. To disconnect Apple, open Settings → your name → Sign in with Apple → Daylight → Delete.',
    appleManage: 'Open Apple Account',
    desc: 'Remove your account and linked server records.',
    confirm: 'Permanently delete this Village account?',
    body: 'This deletes your Village posts, likes, bookmarks, nickname, blocks and drafts, along with any past AI generation and recommendation records linked to this account. Your library, diary and subscriptions remain. Report evidence is kept for 30 days and moderation logs for 90 days before cleanup. This cannot be undone.',
    deleted: 'Village account deleted.',
    empty: 'No Village account is connected.',
    failed: 'Deletion could not be confirmed. Try again.',
    cleanup: 'Account deleted. Retry in Settings to finish device cleanup.',
    start: 'Browse as a guest',
    deleting: 'Deleting…',
  },
  ja: {
    label: 'Villageアカウントを削除',
    appleManual: 'Villageアカウントを削除しました。「設定」→ 自分の名前 →「Appleでサインイン」→ Daylight →「削除」で連携を解除してください。',
    appleManage: 'Apple Accountを開く',
    desc: 'アカウントと関連するサーバー記録を削除します。',
    confirm: 'Villageアカウントを完全に削除しますか？',
    body: 'Villageの投稿、共感、ブックマーク、ニックネーム、ブロック、下書きと、このアカウントに残っている過去のAI生成やおすすめの履歴を削除します。本棚、日記、契約は残ります。通報内容は30日、対応履歴は90日の保存後に削除します。元に戻せません。',
    deleted: 'Villageアカウントを削除しました。',
    empty: 'Villageアカウントはありません。',
    failed: '削除を確認できません。再試行してください。',
    cleanup: 'アカウントを削除しました。端末の整理は設定で再試行してください。',
    start: 'ログインせずに閲覧',
    deleting: '削除中…',
  },
  'zh-TW': {
    label: '刪除 Village 帳號',
    appleManual: '已刪除 Village 帳號。請前往「設定」→ 您的姓名 →「使用 Apple 登入」→ Daylight →「刪除」，解除 Apple 連結。',
    appleManage: '開啟 Apple 帳號',
    desc: '刪除帳號及相關伺服器紀錄。',
    confirm: '永久刪除此 Village 帳號？',
    body: '將刪除 Village 的貼文、愛心、書籤、暱稱、封鎖紀錄和草稿，以及此帳號保留的過往 AI 生成與推薦紀錄。書櫃、日記和訂閱會保留。檢舉內容保留 30 天，處理紀錄保留 90 天後清除。此操作無法復原。',
    deleted: '已刪除 Village 帳號。',
    empty: '沒有連結的 Village 帳號。',
    failed: '無法確認刪除，請重試。',
    cleanup: '帳號已刪除。請在設定中重試以清理裝置。',
    start: '以訪客身分瀏覽',
    deleting: '刪除中…',
  },
};
