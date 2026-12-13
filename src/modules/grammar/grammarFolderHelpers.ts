import type { GrammarFolder, GrammarTopicPack } from './grammarTypes';

/**
 * Thu thập tập ID thư mục bị xóa (bao gồm thư mục được chọn và
 * toàn bộ thư mục con trực thuộc nếu đó là thư mục gốc).
 */
export function collectDeletedGrammarFolderIds(
  folders: readonly GrammarFolder[],
  targetFolderId: string,
): Set<string> {
  const cleanedId = targetFolderId.trim();
  const deletedIds = new Set<string>();
  if (!cleanedId) {
    return deletedIds;
  }

  deletedIds.add(cleanedId);
  for (const folder of folders) {
    if (folder.parentId === cleanedId) {
      deletedIds.add(folder.id);
    }
  }
  return deletedIds;
}

/**
 * Gỡ `folderId` khỏi các chuyên đề thuộc tập thư mục vừa xóa để bài tập
 * tự động quay về mục Chưa phân loại mà tuyệt đối không xóa bài tập.
 * Giữ tính bất biến (immutability) cho danh sách chuyên đề đầu vào.
 */
export function detachDeletedFoldersFromTopicPacks(
  packs: readonly GrammarTopicPack[],
  deletedFolderIds: ReadonlySet<string>,
  now: number = Date.now(),
): {
  nextPacks: GrammarTopicPack[];
  detachedPacks: GrammarTopicPack[];
} {
  if (deletedFolderIds.size === 0) {
    return { nextPacks: [...packs], detachedPacks: [] };
  }

  const detachedPacks: GrammarTopicPack[] = [];
  const nextPacks = packs.map((pack) => {
    if (!pack.folderId || !deletedFolderIds.has(pack.folderId)) {
      return pack;
    }
    const { folderId: _removed, ...rest } = pack;
    const updated: GrammarTopicPack = {
      ...rest,
      updatedAt: now,
    };
    detachedPacks.push(updated);
    return updated;
  });

  return { nextPacks, detachedPacks };
}
