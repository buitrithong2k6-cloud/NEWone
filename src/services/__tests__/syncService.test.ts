import { describe, expect, it } from 'vitest';
import { SyncServiceError, validateBackupPayload } from '../syncService';

describe('syncService — validateBackupPayload', () => {
  it('bảo toàn parentId hợp lệ (null hoặc chuỗi non-empty) trong grammarCustomFolders', () => {
    const payload = {
      version: 1,
      exportedAt: 1_700_000_000_000,
      vocabCards: [],
      practiceRecords: [],
      grammarCustomFolders: [
        {
          id: '  folder-root  ',
          name: '  1. Tenses  ',
          parentId: null,
          createdAt: 1_700_000_000_000,
          updatedAt: 1_700_000_005_000,
        },
        {
          id: '  folder-child  ',
          name: '  Present Perfect  ',
          parentId: '  folder-root  ',
          createdAt: 1_700_000_001_000,
        },
        {
          // Tự tham chiếu chính mình -> loại bỏ parentId không hợp lệ nhưng giữ thư mục
          id: 'folder-self',
          name: 'Self Parent Guard',
          parentId: 'folder-self',
          createdAt: 1_700_000_002_000,
        },
      ],
    };

    const validated = validateBackupPayload(payload);
    expect(validated.grammarCustomFolders).toHaveLength(3);

    expect(validated.grammarCustomFolders[0]).toEqual({
      id: 'folder-root',
      name: '1. Tenses',
      parentId: null,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_005_000,
    });

    expect(validated.grammarCustomFolders[1]).toEqual({
      id: 'folder-child',
      name: 'Present Perfect',
      parentId: 'folder-root',
      createdAt: 1_700_000_001_000,
    });

    expect(validated.grammarCustomFolders[2].parentId).toBeUndefined();
  });

  it('tương thích ngược 100% với bản sao lưu cũ không có trường parentId hoặc thiếu mảng mở rộng', () => {
    const legacyBackup = {
      version: 1,
      exportedAt: 1_690_000_000_000,
      vocabCards: [
        {
          id: 'vc-1',
          term: 'nephrology',
          meaning: 'thận học',
        },
      ],
      practiceRecords: [],
      grammarCustomFolders: [
        {
          id: 'legacy-folder-1',
          name: 'Modal Verbs',
          createdAt: 1_690_000_000_000,
        },
      ],
    };

    const validated = validateBackupPayload(legacyBackup);
    expect(validated.vocabCards).toHaveLength(1);
    expect(validated.grammarCustomFolders).toHaveLength(1);
    expect(validated.grammarCustomFolders[0]).toEqual({
      id: 'legacy-folder-1',
      name: 'Modal Verbs',
      createdAt: 1_690_000_000_000,
    });
    expect('parentId' in validated.grammarCustomFolders[0]).toBe(false);
    expect(validated.grammarTopicPacks).toEqual([]);
    expect(validated.grammarAttempts).toEqual([]);
  });

  it('lọc bỏ an toàn các phần tử sai kiểu dữ liệu và từ chối payload gốc bị hỏng', () => {
    const noisyPayload = {
      version: 1,
      exportedAt: 1_700_000_000_000,
      vocabCards: [{ term: 'valid-term' }, null, { term: '   ' }, 42],
      practiceRecords: [{ invalid: true }, 'bad-record'],
      grammarCustomFolders: [
        null,
        'not-an-object',
        { id: '', name: 'Empty ID' },
        { id: 'missing-name', name: '   ' },
        { id: 'valid-folder', name: 'Conditionals', parentId: '   ', createdAt: -10 },
      ],
      grammarTopicPacks: [
        { id: 'bad-pack-no-questions', title: 'Broken' },
        { id: 'good-pack', title: 'Passive Voice', questions: [] },
      ],
    };

    const validated = validateBackupPayload(noisyPayload);
    expect(validated.vocabCards).toHaveLength(1);
    expect(validated.practiceRecords).toHaveLength(0);
    expect(validated.grammarCustomFolders).toHaveLength(1);
    expect(validated.grammarCustomFolders[0].id).toBe('valid-folder');
    expect(validated.grammarCustomFolders[0].parentId).toBeUndefined();
    expect(validated.grammarCustomFolders[0].createdAt).toBeGreaterThan(0);
    expect(validated.grammarTopicPacks).toHaveLength(1);
    expect(validated.grammarTopicPacks[0].id).toBe('good-pack');

    expect(() => validateBackupPayload(null)).toThrowError(SyncServiceError);
    expect(() => validateBackupPayload('corrupted')).toThrowError(SyncServiceError);
    expect(() => validateBackupPayload({ version: 99, vocabCards: [], practiceRecords: [] })).toThrowError(
      SyncServiceError,
    );
    expect(() => validateBackupPayload({ version: 1, vocabCards: 'invalid' })).toThrowError(
      SyncServiceError,
    );
  });
});
