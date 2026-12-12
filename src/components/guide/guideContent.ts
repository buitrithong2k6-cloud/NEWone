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
  | 'theme-toggle'
  | 'cloud-sync'
  | 'settings'
  | 'help-guide'
  | 'shadowing-picker'
  | 'shadowing-playback'
  | 'shadowing-settings'
  | 'shadowing-record'
  | 'shadowing-coach'
  | 'reading-add'
  | 'reading-filter'
  | 'reading-timed-mode'
  | 'reading-passage'
  | 'reading-coach'
  | 'grammar-import'
  | 'grammar-filter'
  | 'grammar-jump'
  | 'grammar-tts'
  | 'grammar-translate'
  | 'grammar-bookmark'
  | 'grammar-action-bar'
  | 'writing-new'
  | 'writing-hints'
  | 'writing-tts'
  | 'writing-submit'
  | 'vocab-tabs'
  | 'vocab-domain-filter'
  | 'vocab-folder'
  | 'vocab-add'
  | 'vocab-tts'
  | 'vocab-srs-actions';

export interface SpotlightStep {
  id: string;
  target: TourTargetId;
  title: string;
  description: string;
}

export type GuideSectionId = 'general' | AppMode;

export const GUIDE_SECTION_ORDER: readonly GuideSectionId[] = [
  'general',
  'shadowing',
  'reading',
  'grammar',
  'writing',
  'vocab',
];

export const GUIDE_SECTION_LABELS: Record<GuideSectionId, string> = {
  general: 'Chung',
  shadowing: 'Shadowing',
  reading: 'Reading',
  grammar: 'Ngữ pháp',
  writing: 'Writing',
  vocab: 'Từ vựng',
};

export interface GuideActionItem {
  label: string;
  where: string;
  action: string;
  afterSubmit?: boolean;
}

export interface GuideWorkedExample {
  title: string;
  preset: string;
  steps: string[];
  outcome: string;
}

export interface DetailedGuideSection {
  summary: string;
  actions: GuideActionItem[];
  example: GuideWorkedExample;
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
      id: 'header-theme-toggle',
      target: 'theme-toggle',
      title: 'Đổi giao diện Sáng / Tối',
      description:
        'Chuyển nhanh giữa nền giấy ấm ban ngày (Light) và nền tối dịu mắt ban đêm (Dark), tự đồng bộ theo tài khoản.',
    },
    {
      id: 'header-cloud-sync',
      target: 'cloud-sync',
      title: 'Đồng bộ Cloud & JSON',
      description:
        'Đăng nhập Google để tự động đồng bộ tiến độ giữa các thiết bị. Bạn cũng có thể xuất/nhập tệp JSON hoặc cài ứng dụng PWA.',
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
      title: 'Nút Trợ giúp & Cẩm nang (?)',
      description:
        'Bấm bất cứ lúc nào để chạy lại Spotlight, xem hướng dẫn từng nút chi tiết kèm ví dụ mẫu, hoặc tắt hướng dẫn tự động.',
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
      title: 'Phát & chuyển câu',
      description:
        'Phát, tua và nhảy qua lại giữa từng câu hội thoại với hiệu ứng karaoke chạy chữ đồng bộ từng từ.',
    },
    {
      id: 'shadowing-settings',
      target: 'shadowing-settings',
      title: 'Tùy chọn IPA, Dịch & Tốc độ',
      description:
        'Mở menu tùy chọn để bật/tắt phiên âm IPA, bản dịch tiếng Việt, chế độ lặp câu (nghỉ 500ms) và tốc độ phát 0.5x–1.5x.',
    },
    {
      id: 'shadowing-record',
      target: 'shadowing-record',
      title: 'Thu giọng chấm phát âm AI',
      description:
        'Bấm Micro để đọc lại câu hiện tại, nghe đối chiếu giọng mình trước rồi gửi AI chấm điểm chi tiết từng từ.',
    },
    {
      id: 'shadowing-coach',
      target: 'shadowing-coach',
      title: 'Mở AI Speaking Coach',
      description:
        'Xem hướng dẫn đặt lưỡi, sửa các bẫy phát âm người Việt hay mắc và hỏi đáp riêng cho câu đang luyện.',
    },
  ],
  'reading-library': [
    {
      id: 'reading-add',
      target: 'reading-add',
      title: 'Thêm hoặc số hóa đề đọc',
      description:
        'Chọn 1 trong 3 chế độ: Số hóa đề có sẵn, dán Văn bản thô (đọc tự do hoặc sinh 5 câu hỏi AI), hoặc Tạo đề theo chủ đề & CEFR.',
    },
    {
      id: 'reading-filter',
      target: 'reading-filter',
      title: 'Lọc thư mục Y khoa & CEFR',
      description:
        'Lọc nhanh danh sách bài đọc theo từng chương giáo trình Y khoa, trình độ CEFR A2–C1 hoặc tạo thư mục riêng.',
    },
  ],
  'reading-practice': [
    {
      id: 'reading-timed-mode',
      target: 'reading-timed-mode',
      title: 'Thi thử bấm giờ vs Đọc tự do',
      description:
        'Thi thử bấm giờ sẽ đếm thời gian và tạm khóa tra từ + AI Coach như phòng thi thật; Đọc tự do cho phép tra từ thoải mái.',
    },
    {
      id: 'reading-passage',
      target: 'reading-passage',
      title: 'Bôi đen tra từ 0ms',
      description:
        'Chọn bất kỳ từ hay cụm từ tiếng Anh nào ngay trên đoạn văn để tra nghĩa theo ngữ cảnh và lưu thẳng vào Kho SRS.',
    },
    {
      id: 'reading-coach',
      target: 'reading-coach',
      title: 'Hỏi AI Reading Coach',
      description:
        'Sau khi nộp bài (hoặc ở Đọc tự do), đối chiếu câu dẫn chứng được tô sáng và nhờ AI phân tích bẫy đáp án.',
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
      id: 'grammar-jump',
      target: 'grammar-jump',
      title: 'Bảng nhảy nhanh số câu',
      description:
        'Chạm để mở lưới toàn bộ câu hỏi kèm chấm màu Đúng / Sai / Đã lưu và nhảy ngay đến bất kỳ câu nào.',
    },
    {
      id: 'grammar-tts',
      target: 'grammar-tts',
      title: 'Nghe giọng US & đổi tốc độ',
      description:
        'Nghe câu hỏi bằng giọng Mỹ chuẩn (tự đọc "blank" trước khi nộp) và chạm nửa phải để xoay tốc độ 1.0x / 0.75x / 0.6x.',
    },
    {
      id: 'grammar-translate',
      target: 'grammar-translate',
      title: 'Dịch nghĩa tức thì',
      description:
        'Bấm để xem bản dịch tiếng Việt tự nhiên của câu hiện tại, giúp bạn hiểu rõ ngữ cảnh trước khi chọn đáp án.',
    },
    {
      id: 'grammar-bookmark',
      target: 'grammar-bookmark',
      title: 'Đánh dấu sao câu cần ôn',
      description:
        'Gắn sao những câu hay hoặc dễ nhầm để gom riêng vào bộ lọc Đã lưu và ôn lại nhanh trước kỳ thi.',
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
        'Nhập chủ đề (hoặc chọn chip gợi ý) và mức CEFR A2–C1 để AI sinh bài dịch 3 đoạn kèm 15 cụm từ gợi ý ẩn.',
    },
  ],
  'writing-practice': [
    {
      id: 'writing-hints',
      target: 'writing-hints',
      title: 'Mở 15 cụm từ gợi ý ẩn',
      description:
        'Mở danh sách cụm từ gợi ý theo từng đoạn hoặc cả 15 từ, nghe phát âm giọng US và bấm + để lưu thẳng vào Kho SRS.',
    },
    {
      id: 'writing-submit',
      target: 'writing-submit',
      title: 'Nộp bài AI chấm sửa chi tiết',
      description:
        'Gửi đoạn bạn vừa dịch để AI chấm điểm, phân tích thì ngữ pháp, gợi ý bản tự nhiên hơn và mở AI Tutor hỏi đáp.',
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
      id: 'vocab-domain-filter',
      target: 'vocab-domain-filter',
      title: 'Lọc nhanh chuyên ngành',
      description:
        'Thu hẹp nhanh hàng đợi ôn hoặc kho từ theo Y khoa, Cụm từ & Giới từ, Cần ôn hoặc Chuyên ngành khác.',
    },
    {
      id: 'vocab-folder',
      target: 'vocab-folder',
      title: 'Lọc theo chương & thư mục',
      description:
        'Chọn riêng một chương giáo trình Y khoa (Ch.01–Ch.22) hoặc thư mục chủ đề để tập trung ôn đúng nhóm từ.',
    },
    {
      id: 'vocab-add',
      target: 'vocab-add',
      title: 'Thêm từ AI & Nạp gói sách',
      description:
        'Tạo thẻ từ vựng hàng loạt từ văn bản bằng AI hoặc nạp trọn bộ thuật ngữ theo chương sách Y khoa chỉ với 1 chạm.',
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

export const DETAILED_GUIDE_BY_SECTION: Record<GuideSectionId, DetailedGuideSection> = {
  general: {
    summary:
      'Các nút trên thanh công cụ chính và cổng tra từ bôi đen hoạt động xuyên suốt cả 5 không gian học tập.',
    actions: [
      {
        label: 'Menu 5 kỹ năng',
        where: 'Góc trên bên trái thanh điều hướng',
        action:
          'Chuyển nhanh giữa Shadowing, Reading, Ngữ pháp, Writing và Từ vựng SRS (chấm nhỏ báo số thẻ đến hạn ôn).',
      },
      {
        label: 'Tra từ & cụm từ bôi đen',
        where: 'Bất kỳ câu tiếng Anh nào trên toàn ứng dụng',
        action:
          'Bôi đen 1 từ hoặc cụm từ → chạm nút nổi "Tra ..." để xem nghĩa theo ngữ cảnh, bóc tách Y khoa (Prefix–Root–Suffix), link Cambridge và chọn thư mục lưu SRS.',
      },
      {
        label: 'Đồng bộ Cloud, JSON & PWA',
        where: 'Biểu tượng Đám mây / Avatar góc trên bên phải',
        action:
          'Đăng nhập Google tự đồng bộ tiến độ giữa máy tính và iPad, bật đồng bộ kèm API Key, xuất/nhập tệp JSON ngoại tuyến hoặc cài ứng dụng PWA.',
      },
      {
        label: 'Sáng / Tối & Cài đặt API Key',
        where: 'Nút Mặt trời/Mặt trăng & Bánh răng góc phải',
        action:
          'Đổi giao diện Sáng/Tối tức thì và nhập Gemini API Key cá nhân khi muốn dùng hạn mức AI riêng.',
      },
    ],
    example: {
      title: 'Tra cụm từ Y khoa & lưu thẳng vào Kho SRS',
      preset:
        'Bạn đang mở bất kỳ bài học nào có câu tiếng Anh (ví dụ: bài đọc hoặc câu Ngữ pháp có từ "nephritis" hay cụm "carry out").',
      steps: [
        'Bôi đen từ hoặc cụm từ tiếng Anh cần tra (trên iPad: nhấn giữ và kéo nhẹ).',
        'Chạm nút nổi Tra "..." hiện sát mép dưới vùng vừa chọn.',
        'Nghe nút loa US, xem nghĩa ngữ cảnh & khung chiết tự Y khoa (nếu có), chọn thư mục đích rồi bấm Lưu từ.',
      ],
      outcome:
        'Từ được lưu ngay vào Kho SRS kèm câu ngữ cảnh gốc; lần tra lại sau mở tức thì 0ms từ bộ nhớ đệm và tự đồng bộ lên Cloud.',
    },
  },
  shadowing: {
    summary:
      'Luyện nghe – nhại giọng theo từng câu với hiệu ứng karaoke, thu âm chấm phát âm AI và sửa khẩu hình.',
    actions: [
      {
        label: 'Chọn bài & Mở từ máy',
        where: 'Thanh bài học phía trên',
        action:
          'Đổi nhanh bài nghe có sẵn hoặc bấm "Mở từ máy" để nạp cặp file .mp3/.mp4 + .json lưu bền vững trên máy (có nút Xóa cho bài tự nạp).',
      },
      {
        label: 'Menu Tùy chọn luyện đọc (☰)',
        where: 'Thanh điều khiển phát câu',
        action:
          'Bật/tắt phiên âm IPA, bản dịch tiếng Việt, chế độ Repeat lặp câu (có nhịp nghỉ 500ms), Dừng cuối câu / Chạy liên tục và tốc độ phát 0.5x–1.5x.',
      },
      {
        label: 'Chạm từng từ & Ẩn/Hiện Video',
        where: 'Khung câu trọng tâm / Khung Video',
        action:
          'Chạm trực tiếp một từ trong câu để tạm dừng media và tra nghĩa tức thì; bấm Ẩn/Hiện Video để thu gọn khung hình trên màn hình nhỏ.',
      },
      {
        label: 'Thu giọng & Nghe lại đối chiếu',
        where: 'Khung Speaking Studio phía dưới',
        action:
          'Bấm Micro để đọc câu hiện tại (tối đa 30s), bấm Nghe thử để tự nghe lại giọng mình trước khi gửi AI chấm điểm chống tốn lượt.',
      },
      {
        label: 'Word Score Chips & AI Speaking Coach',
        where: 'Khung kết quả chấm phát âm',
        action:
          'Chạm vào từng chip từ màu vàng/đỏ để nghe phát âm mẫu US, xem bẫy người Việt hay mắc và mở AI Speaking Coach hỏi cách đặt lưỡi.',
        afterSubmit: true,
      },
    ],
    example: {
      title: 'Luyện nhại 1 câu & sửa lỗi phát âm bằng AI',
      preset: 'Bài học Shadowing mặc định đã nạp sẵn audio/video kèm danh sách câu có phiên âm IPA.',
      steps: [
        'Bấm nút Menu (☰) → bật IPA và bật Lặp câu (Repeat), chỉnh tốc độ 0.75x nếu câu nói nhanh.',
        'Bấm Phát để nghe mẫu 2–3 lượt rồi chạm Micro trong Speaking Studio để đọc lại.',
        'Dừng ghi âm, bấm Nghe thử giọng mình, sau đó bấm Chấm điểm AI.',
        'Chạm vào chip từ bị tô đỏ để nghe lại giọng US và bấm AI Coach nếu muốn xem cách đặt khẩu hình.',
      ],
      outcome:
        'Hệ thống chấm điểm từng từ (Đúng / Gần đúng / Sai / Bỏ sót), lưu Best Score khi đạt ≥ 75% và hiển thị gợi ý khẩu hình cụ thể cho từng từ yếu.',
    },
  },
  reading: {
    summary:
      'Đọc hiểu Y khoa & luyện đề chứng chỉ với 3 chế độ nạp bài, chế độ Thi thử bấm giờ và AI Reading Coach.',
    actions: [
      {
        label: 'Bộ nạp bài 3 chế độ',
        where: 'Thư viện Reading (đầu trang)',
        action:
          'Chọn: Số hóa đề có sẵn, dán Văn bản thô (bấm "Đọc tự do" không cần AI hoặc "Sinh 5 câu hỏi AI"), hoặc Tạo đề chứng chỉ theo chủ đề & CEFR.',
      },
      {
        label: 'Lọc Thư mục & Dạng văn bản',
        where: 'Thanh bộ lọc Thư viện Reading',
        action:
          'Lọc theo chương Y khoa (Ch.01–Ch.22), trình độ CEFR, dạng văn bản (Bệnh án, Giáo trình, Đề thi, Báo chí), tạo thư mục mới hoặc chuyển thư mục ngay trên từng thẻ.',
      },
      {
        label: 'Thi thử bấm giờ vs Đọc tự do',
        where: 'Thanh trên cùng màn hình Làm bài',
        action:
          'Chế độ Thi thử bấm giờ chạy đồng hồ và tạm khóa tra từ + AI Coach như thi thật; Đọc tự do mở khóa bôi đen tra từ 0ms.',
      },
      {
        label: 'Nút nổi Xem đoạn văn (Quick-Peek)',
        where: 'Góc dưới màn hình trên Mobile',
        action:
          'Khi đang cuộn xuống vùng câu hỏi trên điện thoại, chạm nút nổi để kéo nhanh đoạn văn lên đối chiếu mà không mất vị trí làm bài.',
      },
      {
        label: 'Xem dẫn chứng & AI Reading Coach',
        where: 'Trên từng câu hỏi sau khi Nộp bài',
        action:
          'Bấm "Xem dẫn chứng trong bài" để tự cuộn và tô sáng câu chứa đáp án; bấm "Hỏi AI phân tích lỗi sai" hoặc mở Reading Coach hỏi tiếp.',
        afterSubmit: true,
      },
    ],
    example: {
      title: 'Dán đoạn văn Y khoa & luyện đọc hiểu bấm giờ',
      preset:
        'Màn hình Thư viện Reading có sẵn bộ nạp 3 chế độ và danh sách thư mục chương Y khoa Ch.01–Ch.22.',
      steps: [
        'Chọn tab Văn bản thô, dán 1 đoạn tiếng Anh và chọn thư mục lưu (ví dụ: Ch.07 · Urinary System).',
        'Bấm Sinh 5 câu hỏi bằng AI (hoặc Đọc tự do nếu chỉ muốn đọc và tra từ).',
        'Vào bài, giữ chế độ Thi thử bấm giờ để tự làm hết câu hỏi rồi bấm Nộp bài & Chấm điểm.',
        'Với câu làm sai, bấm Xem dẫn chứng trong bài và mở AI Reading Coach để xem phân tích bẫy đáp án.',
      ],
      outcome:
        'Bài đọc được lưu bền vững vào đúng thư mục; câu dẫn chứng tô sáng trực tiếp trên đoạn văn và mọi từ bạn tra/lưu từ bài này tự xếp sẵn vào đúng chương.',
    },
  },
  grammar: {
    summary:
      'Luyện chuyên đề ngữ pháp 3 dạng (Trắc nghiệm, Điền khuyết, Viết lại câu), nghe giọng US và gia sư AI.',
    actions: [
      {
        label: '+ Thư mục & + Nạp chuyên đề JSON',
        where: 'Thư viện Ngữ pháp',
        action:
          'Tạo thư mục phân loại chuyên đề hoặc nạp tệp .json mới; lọc nhanh theo chip thư mục và chuyển thư mục trực tiếp trên mỗi thẻ chuyên đề.',
      },
      {
        label: 'Bộ lọc & Bảng nhảy nhanh Câu X/Y',
        where: 'Phía trên thẻ câu hỏi',
        action:
          'Lọc Tất cả / Câu sai / Đã lưu; chạm nút Câu X/Y ở giữa để mở lưới toàn bộ câu hỏi kèm màu Đúng/Sai/Đã lưu và nhảy ngay tới bất kỳ câu nào.',
      },
      {
        label: 'Cụm nghe [🔊 Nghe | 1.0x], Dịch & Sao (★)',
        where: 'Góc trên bên phải thẻ câu hỏi',
        action:
          'Nghe câu hỏi giọng Mỹ (nửa phải xoay tốc độ 1.0x / 0.75x / 0.6x dùng chung toàn app), bấm Dịch xem nghĩa tiếng Việt tức thì, bấm ★ lưu câu hay/khó.',
      },
      {
        label: 'Kiểm tra, Làm lại sai & Tổng kết AI',
        where: 'Thanh hành động dưới thẻ & thanh tiến độ',
        action:
          'Chấm điểm cục bộ thông minh (chấp nhận cả dạng viết tắt/đầy đủ), lọc làm lại riêng các câu sai hoặc bấm Tổng kết AI để rút ra 3 quy tắc cốt lõi.',
      },
      {
        label: 'Phân tích lỗi AI & Hỏi tiếp nối',
        where: 'Ngay dưới khung đáp án sau khi Kiểm tra',
        action:
          'Bấm Phân tích lỗi bằng AI để xem công thức sửa lỗi và gõ câu hỏi tiếp nối cho Gia sư AI ngay dưới từng câu.',
        afterSubmit: true,
      },
    ],
    example: {
      title: 'Làm trọn bộ chuyên đề mẫu Các thì cơ bản',
      preset:
        'Ứng dụng đã nạp sẵn chuyên đề mẫu "Các thì cơ bản (Basic Tenses)" gồm 6 câu chia đều 3 dạng: Trắc nghiệm, Điền từ và Viết lại câu.',
      steps: [
        'Chạm vào thẻ chuyên đề Các thì cơ bản để vào màn hình làm bài.',
        'Bấm nút Nghe (🔊) hoặc chạm tốc độ 1.0x để đổi sang 0.75x nghe câu hỏi (ô trống tự đọc "blank").',
        'Bấm Dịch nếu cần hiểu rõ ngữ cảnh; chọn/gõ đáp án rồi bấm Kiểm tra (bấm ★ nếu muốn lưu câu này).',
        'Ở câu làm sai, bấm Phân tích lỗi bằng AI; làm xong bấm Tổng kết AI trên thanh tiến độ.',
      ],
      outcome:
        'Sau khi nộp, loa tự ghép đáp án đúng để đọc trọn câu giọng US, câu gắn sao hiện trong bộ lọc Đã lưu và bảng Tổng kết AI gom gọn lỗi sai cần nhớ.',
    },
  },
  writing: {
    summary:
      'Luyện dịch ngược Việt – Anh 3 đoạn theo trình độ CEFR, có 15 gợi ý ẩn, chấm sửa 3 tầng và AI Tutor.',
    actions: [
      {
        label: 'Tạo bài dịch 3 đoạn & Kho bài',
        where: 'Tab Tạo & Kho bài',
        action:
          'Nhập chủ đề hoặc chọn chip gợi ý nhanh, chọn mức CEFR A2–C1 để AI sinh bài 3 đoạn; dùng 3 chip Tất cả / Đang làm / Hoàn thành để lọc kho bài cũ.',
      },
      {
        label: 'Khối 15 gợi ý từ vựng ẩn',
        where: 'Trong màn hình Luyện viết từng đoạn',
        action:
          'Mở/đóng danh sách gợi ý, chuyển chế độ "Chỉ đoạn này" / "Cả 15 từ", chạm loa US nghe phát âm từng cụm từ và bấm + lưu thẳng vào Kho SRS.',
      },
      {
        label: 'Soạn bản dịch, Xóa nháp & Nộp chấm AI',
        where: 'Khung nhập bài viết & Stepper 3 đoạn',
        action:
          'Nháp được tự động lưu khi gõ; bấm Nộp chấm AI để nhận điểm, giải thích lỗi 3 tầng, phân tích thì và chuyển tiếp qua từng đoạn 1 → 2 → 3.',
      },
      {
        label: 'Nghe bản mẫu US & AI Tutor Drawer',
        where: 'Khung kết quả sau khi chấm đoạn',
        action:
          'Nghe bản diễn đạt tự nhiên giọng Mỹ (đổi tốc độ 1.0x / 0.75x / 0.6x) và bấm nút AI Tutor để hỏi sâu cách viết lại hay hơn (có 4 chip hỏi nhanh).',
        afterSubmit: true,
      },
      {
        label: 'Tổng kết 3/3 & Đọc to (+1)',
        where: 'Màn hình Hoàn thành 3/3 đoạn',
        action:
          'Nghe liền mạch cả 3 đoạn giọng US, bấm "Đọc to (+1)" để ghi nhận số lượt luyện nói và lọc danh sách Lỗi cần nhớ (Ngữ pháp / Dùng từ / Tự nhiên).',
        afterSubmit: true,
      },
    ],
    example: {
      title: 'Hoàn thành bài dịch Việt – Anh 3 đoạn có gợi ý',
      preset:
        'Tab Tạo & Kho bài có sẵn các chip chủ đề gợi ý nhanh và 4 mức trình độ CEFR A2, B1, B2, C1.',
      steps: [
        'Chọn 1 chip chủ đề (hoặc gõ chủ đề bạn muốn), chọn mức B1/B2 rồi bấm Tạo bài dịch (3 đoạn).',
        'Ở Đoạn 1, mở khối Gợi ý từ vựng để xem cụm từ gợi ý, bấm loa nghe US và lưu (+) cụm hay vào SRS.',
        'Viết bản dịch tiếng Anh rồi bấm Nộp chấm AI → đọc bản sửa tự nhiên, nghe mẫu US hoặc mở AI Tutor nếu còn thắc mắc.',
        'Hoàn tất tiếp Đoạn 2 và Đoạn 3 để mở trang Tổng kết, nghe toàn bài và đánh dấu lượt Đọc to.',
      ],
      outcome:
        'Bạn có trọn bộ bài dịch chuẩn hóa 3 đoạn, bảng phân tích thì & lỗi sai đã phân loại và các cụm từ đắt giá đã nằm sẵn trong Kho SRS.',
    },
  },
  vocab: {
    summary:
      'Ôn thẻ Flashcard giãn cách 3 mức (SRS), chiết tự Y khoa Chabner, tạo thẻ bằng AI và nạp trọn gói sách.',
    actions: [
      {
        label: '2 Tab Ôn tập (SRS) & Kho từ vựng',
        where: 'Thanh phụ phía trên',
        action:
          'Chuyển giữa hàng đợi thẻ Flashcard đến hạn ôn và danh sách toàn bộ từ vựng (có ô tìm kiếm, 5 chip lọc và chuyển thư mục trên từng thẻ).',
      },
      {
        label: 'Lọc Thư mục & Lọc Chuyên ngành',
        where: 'Thanh chọn chương bên trái & Dropdown góc phải',
        action:
          'Khoanh vùng ôn theo từng chương giáo trình Y khoa (Ch.01–Ch.22) hoặc lọc nhanh theo Cần ôn / Y khoa / Cụm từ & Giới từ.',
      },
      {
        label: '+ Thêm từ AI & Nạp gói sách Y khoa',
        where: 'Nút + Thêm từ / cụm từ (trong Kho từ hoặc khi hết thẻ ôn)',
        action:
          'Tab 1 dán từ/đoạn văn để AI sinh hàng loạt thẻ có chỉnh sửa nhanh; Tab 2 chọn chương sách Y khoa (Ch.01, Ch.07...) để nạp trọn bộ chỉ với 1 chạm.',
      },
      {
        label: 'Lật thẻ, Ngữ cảnh gốc, Loa US & Phím tắt',
        where: 'Sân khấu Flashcard trung tâm',
        action:
          'Chạm thẻ (Space) để lật xem Chiết tự Y khoa, định nghĩa, sắc thái và câu ví dụ có loa US + tốc độ 1.0x/0.75x/0.6x; bấm ←/→ để lướt thẻ không đổi SRS.',
      },
      {
        label: 'Chấm 3 mức Quên / Khó / Thuộc',
        where: 'Thanh đáy màn hình sau khi lật thẻ',
        action:
          'Chọn Quên [1] (hỏi lại ngay trong phiên), Khó [2] (1 ngày) hoặc Thuộc [3] (giãn 3 → 7 → 14 → 30 ngày). Khi hết thẻ đến hạn, có thể bấm Ôn tự do tất cả.',
        afterSubmit: true,
      },
    ],
    example: {
      title: 'Nạp gói giáo trình Y khoa & ôn 1 phiên Flashcard SRS',
      preset:
        'Kho gói sách đã tích hợp sẵn bộ thuật ngữ Y khoa theo giáo trình The Language of Medicine (Ch.01, Ch.07...).',
      steps: [
        'Mở tab Kho từ vựng → bấm + Thêm từ / cụm từ → chuyển sang tab Giáo trình Y khoa.',
        'Chọn gói chương muốn học (ví dụ: Ch.01 hoặc Ch.07) rồi bấm Nạp vào kho → bấm Ôn ngay chương này.',
        'Ở mặt trước, bấm loa US nghe phát âm (hoặc bật Hiện câu ngữ cảnh gốc) rồi chạm thẻ để lật.',
        'Xem bảng Thành tố (Tiền tố – Gốc từ – Hậu tố), nghe câu ví dụ ở tốc độ 0.75x/1.0x rồi chấm Quên / Khó / Thuộc.',
      ],
      outcome:
        'Thẻ được lên lịch nhắc ôn tự động đúng thời điểm sắp quên; số thẻ đến hạn tự hiển thị trên chấm báo ở thanh điều hướng trên cùng.',
    },
  },
};

