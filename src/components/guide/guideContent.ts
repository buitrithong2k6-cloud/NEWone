import type { AppMode } from '../../types/vocab';

export type TourScope =
  | 'header'
  | 'shadowing'
  | 'reading-library'
  | 'reading-practice'
  | 'grammar-library'
  | 'grammar-practice'
  | 'writing-library'
  | 'writing-practice'
  | 'vocab';

export const ALL_TOUR_SCOPES: readonly TourScope[] = [
  'header',
  'shadowing',
  'reading-library',
  'reading-practice',
  'grammar-library',
  'grammar-practice',
  'writing-library',
  'writing-practice',
  'vocab',
];

export type TourTargetId =
  | 'mode-nav'
  | 'cloud-sync'
  | 'settings'
  | 'help-guide'
  | 'shadowing-picker'
  | 'shadowing-playback'
  | 'shadowing-record'
  | 'shadowing-coach'
  | 'reading-add'
  | 'reading-filter'
  | 'reading-passage'
  | 'reading-coach'
  | 'grammar-import'
  | 'grammar-filter'
  | 'grammar-tts'
  | 'grammar-translate'
  | 'grammar-action-bar'
  | 'writing-new'
  | 'writing-tts'
  | 'writing-submit'
  | 'vocab-tabs'
  | 'vocab-folder'
  | 'vocab-tts'
  | 'vocab-srs-actions';

export interface SpotlightStep {
  id: string;
  target: TourTargetId;
  title: string;
  description: string;
}

export const MODE_DISPLAY_LABELS: Record<AppMode, string> = {
  shadowing: 'Shadowing',
  reading: 'Reading',
  grammar: 'Ngữ pháp',
  writing: 'Writing',
  vocab: 'Từ vựng SRS',
};

export const TOUR_SCOPE_LABELS: Record<TourScope, string> = {
  header: 'Tổng quan',
  shadowing: 'Shadowing',
  'reading-library': 'Reading',
  'reading-practice': 'Đọc hiểu',
  'grammar-library': 'Ngữ pháp',
  'grammar-practice': 'Làm đề Ngữ pháp',
  'writing-library': 'Writing',
  'writing-practice': 'Luyện viết',
  vocab: 'Từ vựng SRS',
};

export function getDefaultScopeForMode(mode: AppMode): TourScope {
  switch (mode) {
    case 'reading':
      return 'reading-library';
    case 'grammar':
      return 'grammar-library';
    case 'writing':
      return 'writing-library';
    case 'vocab':
      return 'vocab';
    case 'shadowing':
    default:
      return 'shadowing';
  }
}

export function getPracticeScopeForMode(mode: AppMode): TourScope | null {
  switch (mode) {
    case 'reading':
      return 'reading-practice';
    case 'grammar':
      return 'grammar-practice';
    case 'writing':
      return 'writing-practice';
    default:
      return null;
  }
}

export const TOUR_STEPS_BY_SCOPE: Record<TourScope, SpotlightStep[]> = {
  header: [
    {
      id: 'header-mode-nav',
      target: 'mode-nav',
      title: 'Chuyển 5 kỹ năng học',
      description:
        'Chạm để chuyển nhanh giữa Shadowing, Reading, Ngữ pháp, Writing và Từ vựng SRS. Chấm nhỏ báo số thẻ từ đang đến hạn ôn.',
    },
    {
      id: 'header-cloud-sync',
      target: 'cloud-sync',
      title: 'Đồng bộ Cloud & JSON',
      description:
        'Đăng nhập Google để tự động đồng bộ tiến độ giữa các thiết bị. Bạn cũng có thể xuất hoặc nhập tệp JSON sao lưu ngoại tuyến.',
    },
    {
      id: 'header-settings',
      target: 'settings',
      title: 'Cài đặt & API Key',
      description:
        'Nhập Gemini API Key cá nhân khi bạn muốn dùng hạn mức AI riêng cho tra từ, chấm phát âm và các trợ lý AI.',
    },
    {
      id: 'header-help-guide',
      target: 'help-guide',
      title: 'Nút Trợ giúp nhanh (?)',
      description:
        'Đây là nút Trợ giúp ? — bấm bất cứ lúc nào để chạy lại chỉ dẫn từng nút hoặc bật/tắt hướng dẫn tự động.',
    },
  ],
  shadowing: [
    {
      id: 'shadowing-picker',
      target: 'shadowing-picker',
      title: 'Chọn hoặc nạp bài học',
      description:
        'Đổi nhanh bài luyện nghe có sẵn hoặc bấm Mở từ máy để nạp cặp file audio/video và phụ đề của riêng bạn.',
    },
    {
      id: 'shadowing-playback',
      target: 'shadowing-playback',
      title: 'Nghe từng câu & lặp câu',
      description:
        'Phát, tua và bật chế độ lặp từng câu có khoảng nghỉ để nhại lại đúng nhịp điệu giọng Mỹ.',
    },
    {
      id: 'shadowing-record',
      target: 'shadowing-record',
      title: 'Thu giọng chấm phát âm AI',
      description:
        'Bấm Micro để đọc lại câu hiện tại, nghe đối chiếu giọng mình và nhận điểm từng từ bằng AI.',
    },
    {
      id: 'shadowing-coach',
      target: 'shadowing-coach',
      title: 'Mở AI Speaking Coach',
      description:
        'Xem hướng dẫn đặt lưỡi, sửa các bẫy phát âm người Việt hay mắc và hỏi đáp riêng cho câu này.',
    },
  ],
  'reading-library': [
    {
      id: 'reading-add',
      target: 'reading-add',
      title: 'Thêm hoặc số hóa đề đọc',
      description:
        'Số hóa đề đọc hiểu có sẵn, dán đoạn văn tiếng Anh thô hoặc tạo bài luyện đọc mới theo trình độ bằng AI.',
    },
    {
      id: 'reading-filter',
      target: 'reading-filter',
      title: 'Lọc thư mục Y khoa & CEFR',
      description:
        'Lọc nhanh danh sách bài đọc theo từng chương giáo trình Y khoa hoặc trình độ CEFR A2–C1.',
    },
  ],
  'reading-practice': [
    {
      id: 'reading-passage',
      target: 'reading-passage',
      title: 'Bôi đen tra từ 0ms',
      description:
        'Chọn bất kỳ từ hay cụm từ tiếng Anh nào ngay trên đoạn văn để tra nghĩa theo ngữ cảnh và lưu vào Kho SRS.',
    },
    {
      id: 'reading-coach',
      target: 'reading-coach',
      title: 'Hỏi AI Reading Coach',
      description:
        'Đối chiếu câu dẫn chứng được tô sáng trong bài và nhờ AI phân tích bẫy đáp án sau khi nộp bài.',
    },
  ],
  'grammar-library': [
    {
      id: 'grammar-import',
      target: 'grammar-import',
      title: 'Tạo thư mục & nạp đề JSON',
      description:
        'Tạo thư mục phân loại mới hoặc nhập tệp chuyên đề bài tập JSON để luyện trắc nghiệm, điền từ và viết lại câu.',
    },
  ],
  'grammar-practice': [
    {
      id: 'grammar-filter',
      target: 'grammar-filter',
      title: 'Lọc Tất cả / Câu sai / Đã lưu',
      description:
        'Chuyển nhanh giữa toàn bộ đề, riêng những câu bạn từng làm sai hoặc các câu đã gắn sao để ôn tập lại.',
    },
    {
      id: 'grammar-tts',
      target: 'grammar-tts',
      title: 'Nghe giọng US & đổi tốc độ',
      description:
        'Nghe câu hỏi bằng giọng Mỹ chuẩn và bấm nút bên phải để xoay tốc độ 1.0x, 0.75x hoặc 0.6x.',
    },
    {
      id: 'grammar-translate',
      target: 'grammar-translate',
      title: 'Dịch nghĩa tức thì',
      description:
        'Bấm để xem bản dịch tiếng Việt tự nhiên của câu hiện tại, giúp bạn hiểu rõ ngữ cảnh trước khi chọn đáp án.',
    },
    {
      id: 'grammar-action-bar',
      target: 'grammar-action-bar',
      title: 'Kiểm tra đáp án & qua câu',
      description:
        'Chấm điểm ngay câu hiện tại, làm lại các câu sai hoặc chuyển tiếp đến câu hỏi tiếp theo.',
    },
  ],
  'writing-library': [
    {
      id: 'writing-new',
      target: 'writing-new',
      title: 'Tạo đề dịch Việt – Anh',
      description:
        'Nhập chủ đề bạn muốn luyện và chọn mức CEFR để AI sinh bài dịch 3 đoạn kèm 15 cụm từ gợi ý ẩn.',
    },
  ],
  'writing-practice': [
    {
      id: 'writing-submit',
      target: 'writing-submit',
      title: 'Nộp bài AI chấm sửa chi tiết',
      description:
        'Gửi đoạn bạn vừa dịch để AI chấm điểm, phân tích thì ngữ pháp và gợi ý bản diễn đạt tự nhiên hơn.',
    },
    {
      id: 'writing-tts',
      target: 'writing-tts',
      title: 'Nghe bản mẫu giọng US',
      description:
        'Nghe bản dịch tự nhiên chuẩn Mỹ và đổi nhanh tốc độ 1.0x, 0.75x hoặc 0.6x để luyện phản xạ câu.',
    },
  ],
  vocab: [
    {
      id: 'vocab-tabs',
      target: 'vocab-tabs',
      title: 'Ôn tập SRS & Kho từ vựng',
      description:
        'Chuyển nhanh giữa hàng đợi thẻ Flashcard đến hạn ôn và danh sách toàn bộ từ vựng đã lưu.',
    },
    {
      id: 'vocab-folder',
      target: 'vocab-folder',
      title: 'Lọc theo chương & thư mục',
      description:
        'Chọn riêng một chương Y khoa hoặc thư mục chủ đề để tập trung ôn đúng nhóm từ bạn cần.',
    },
    {
      id: 'vocab-tts',
      target: 'vocab-tts',
      title: 'Nghe phát âm chuẩn Mỹ',
      description:
        'Chạm loa để nghe từ gốc chuẩn giọng Mỹ; khi lật thẻ bạn còn nghe được câu ví dụ với 3 mức tốc độ.',
    },
    {
      id: 'vocab-srs-actions',
      target: 'vocab-srs-actions',
      title: 'Chấm mức nhớ SRS',
      description:
        'Chọn Quên, Khó hoặc Thuộc sau khi lật thẻ để hệ thống tự tính ngày nhắc ôn tối ưu cho trí nhớ.',
    },
  ],
};

export const QUICK_TIPS_BY_MODE: Record<AppMode, string[]> = {
  shadowing: [
    'Bôi đen bất kỳ từ tiếng Anh nào để tra nghĩa tức thì (0ms) và lưu vào SRS.',
    'Bật lặp câu có nhịp nghỉ 500ms rồi thu âm đối chiếu từng từ trước khi chấm AI.',
    'Chạm vào từ chấm đỏ để nghe lại giọng US hoặc mở AI Coach sửa khẩu hình.',
  ],
  reading: [
    'Bôi đen bất kỳ từ tiếng Anh nào trên bài đọc để tra nghĩa (0ms) và lưu vào SRS.',
    'Từ lưu từ bài đọc Y khoa sẽ tự xếp sẵn vào đúng thư mục chương tương ứng.',
    'Nộp bài xong, chạm từng câu để tô sáng dẫn chứng và hỏi sâu Reading Coach.',
  ],
  grammar: [
    'Bôi đen từ mới ngay trên đề bài hoặc khung giải thích AI để tra và lưu vào SRS.',
    'Trước khi nộp, loa đọc "blank"; nộp xong sẽ ghép đáp án đúng đọc trọn câu US.',
    'Chạm nút tốc độ cạnh loa để xoay 1.0x / 0.75x / 0.6x đồng bộ toàn ứng dụng.',
  ],
  writing: [
    'Mở thẻ gợi ý ẩn và chạm loa US để nghe chuẩn cụm từ trước khi viết bản dịch.',
    'Bôi đen cụm từ hay trong bản sửa mẫu của AI để tra nghĩa và lưu vào SRS.',
    'Hoàn tất 3 đoạn sẽ mở bảng tổng kết lỗi sai và nghe liền mạch cả bài giọng US.',
  ],
  vocab: [
    'Dùng phím Space để lật thẻ, phím 1/2/3 chấm Quên/Khó/Thuộc và ←/→ lướt thẻ.',
    'Mặt sau tự bóc tách Prefix–Root–Suffix song ngữ cho các thuật ngữ Y khoa.',
    'Đổi tốc độ 1.0x / 0.75x / 0.6x trên thẻ sẽ tự đồng bộ cho mọi phân hệ khác.',
  ],
};
