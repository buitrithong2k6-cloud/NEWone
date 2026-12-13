import { describe, expect, it, vi } from 'vitest';
import {
  collectDeletedGrammarFolderIds,
  detachDeletedFoldersFromTopicPacks,
} from '../grammarFolderHelpers';
import {
  createCustomGrammarFolder,
  deleteCustomGrammarFolder,
  getCachedGrammarAiResponse,
  getCachedGrammarTranslation,
  getCustomGrammarFolders,
  GRAMMAR_AI_CACHE_KEY,
  GRAMMAR_CUSTOM_FOLDERS_KEY,
  GRAMMAR_TRANSLATIONS_CACHE_KEY,
  renameCustomGrammarFolder,
  saveGrammarTopicPack,
} from '../grammarStorage';
import type { GrammarTopicPack } from '../grammarTypes';

function buildSampleTopicPack(id: string, title: string, folderId?: string): GrammarTopicPack {
  return {
    id,
    title,
    ...(folderId ? { folderId } : {}),
    questions: [
      {
        id: 'q1',
        type: 'mcq',
        prompt: 'She ___ to work every morning.',
        options: ['go', 'goes', 'going', 'went'],
        correctOptionIndex: 1,
      },
    ],
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_000_000,
  };
}

describe('grammarStorage & grammarFolderHelpers', () => {
  it('tạo thư mục gốc (parentId null/undefined), thư mục con cấp 2 và tự chặn cấp 3 gắn về thư mục gốc', () => {
    const rootFolder = createCustomGrammarFolder('1. Tenses', null);
    expect(rootFolder.name).toBe('1. Tenses');
    expect(rootFolder.parentId ?? null).toBeNull();

    const childFolder = createCustomGrammarFolder('Present Perfect', rootFolder.id);
    expect(childFolder.name).toBe('Present Perfect');
    expect(childFolder.parentId).toBe(rootFolder.id);

    // Cố tình truyền childFolder.id làm parentId (cấp 3) -> tự quy về rootFolder.id (tối đa 2 cấp)
    const clampedLevel2Folder = createCustomGrammarFolder('Since vs For', childFolder.id);
    expect(clampedLevel2Folder.parentId).toBe(rootFolder.id);

    const allFolders = getCustomGrammarFolders();
    expect(allFolders).toHaveLength(3);
  });

  it('renameCustomGrammarFolder cập nhật đúng name và nâng mốc updatedAt', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date('2026-12-12T08:00:00Z'));
      const created = createCustomGrammarFolder('Clauses');
      const initialUpdatedAt = created.updatedAt ?? created.createdAt;

      vi.setSystemTime(new Date('2026-12-12T08:05:00Z'));
      const renamed = renameCustomGrammarFolder(created.id, '  Clauses & Phrases  ');

      expect(renamed.id).toBe(created.id);
      expect(renamed.name).toBe('Clauses & Phrases');
      expect(renamed.updatedAt).toBeGreaterThan(initialUpdatedAt);

      const persisted = getCustomGrammarFolders();
      expect(persisted).toHaveLength(1);
      expect(persisted[0].name).toBe('Clauses & Phrases');
      expect(persisted[0].updatedAt).toBe(renamed.updatedAt);
    } finally {
      vi.useRealTimers();
    }
  });

  it('xóa an toàn thư mục gốc: xóa cả gốc + thư mục con trực thuộc và gỡ folderId khỏi các GrammarTopicPack mà không xóa bài tập', async () => {
    const rootA = createCustomGrammarFolder('Root A', null);
    const childA1 = createCustomGrammarFolder('Child A1', rootA.id);
    const rootB = createCustomGrammarFolder('Root B', null);

    const packInRootA = await saveGrammarTopicPack(
      buildSampleTopicPack('pack-root-a', 'Bài tập Root A', rootA.id),
    );
    const packInChildA1 = await saveGrammarTopicPack(
      buildSampleTopicPack('pack-child-a1', 'Bài tập Child A1', childA1.id),
    );
    const packInRootB = await saveGrammarTopicPack(
      buildSampleTopicPack('pack-root-b', 'Bài tập Root B', rootB.id),
    );
    const uncategorizedPack = await saveGrammarTopicPack(
      buildSampleTopicPack('pack-none', 'Bài tập tự do'),
    );

    const existingFolders = getCustomGrammarFolders();
    const deletedIds = collectDeletedGrammarFolderIds(existingFolders, rootA.id);
    const remainingFolders = deleteCustomGrammarFolder(rootA.id);

    // Chỉ còn lại Root B; cả Root A và Child A1 đều đã bị xóa khỏi danh sách thư mục
    expect(remainingFolders.map((f) => f.id)).toEqual([rootB.id]);

    const initialPacks = [packInRootA, packInChildA1, packInRootB, uncategorizedPack];
    const { nextPacks, detachedPacks } = detachDeletedFoldersFromTopicPacks(
      initialPacks,
      deletedIds,
      1_700_000_999_000,
    );

    // Tuyệt đối không xóa bất kỳ chuyên đề nào (vẫn đủ 4 bài)
    expect(nextPacks).toHaveLength(4);
    expect(detachedPacks.map((p) => p.id)).toEqual(['pack-root-a', 'pack-child-a1']);

    // Các bài thuộc Root A và Child A1 được gỡ sạch folderId để về mục Chưa phân loại
    expect(nextPacks[0].folderId).toBeUndefined();
    expect(nextPacks[1].folderId).toBeUndefined();
    // Bài thuộc Root B và bài chưa phân loại giữ nguyên
    expect(nextPacks[2].folderId).toBe(rootB.id);
    expect(nextPacks[3].folderId).toBeUndefined();
    // Giữ bất biến mảng gốc
    expect(packInRootA.folderId).toBe(rootA.id);
    expect(packInChildA1.folderId).toBe(childA1.id);
  });

  it('chịu lỗi localStorage bị hỏng JSON (corrupted JSON): trả về giá trị dự phòng an toàn và không ném exception', () => {
    window.localStorage.setItem(GRAMMAR_CUSTOM_FOLDERS_KEY, '{corrupted-json:[');
    window.localStorage.setItem(GRAMMAR_TRANSLATIONS_CACHE_KEY, 'not-valid-json');
    window.localStorage.setItem(GRAMMAR_AI_CACHE_KEY, '{"broken":');

    expect(() => getCustomGrammarFolders()).not.toThrow();
    expect(getCustomGrammarFolders()).toEqual([]);

    expect(() => getCachedGrammarTranslation('sample-key')).not.toThrow();
    expect(getCachedGrammarTranslation('sample-key')).toBeNull();

    expect(() => getCachedGrammarAiResponse('diagnose-key')).not.toThrow();
    expect(getCachedGrammarAiResponse('diagnose-key')).toBeNull();
  });
});
