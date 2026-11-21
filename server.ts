import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const YOUTUBE_ID_REGEX = /^[a-zA-Z0-9_-]{11}$/;
const VALID_CEFR_LEVELS = new Set(['A2', 'B1', 'B2', 'C1']);

interface RawWordItem {
  text?: string;
  cleanWord?: string;
  ipa?: string;
}

interface RawSentenceItem {
  id?: string;
  label?: string;
  startTime?: number;
  endTime?: number;
  text?: string;
  translation?: string;
  words?: RawWordItem[];
}

interface RawLessonPayload {
  title?: string;
  topic?: string;
  cefrLevel?: string;
  sentences?: RawSentenceItem[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('MISSING_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function cleanWordToken(raw: string): string {
  return raw.toLowerCase().replace(/^[^a-z0-9']+|[^a-z0-9']+$/gi, '') || raw.toLowerCase();
}

function formatMMSS(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      // Do not retry auth, validation, or quota errors
      if (
        msg.includes('MISSING_API_KEY') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('400') ||
        msg.includes('403') ||
        msg.includes('429')
      ) {
        throw err;
      }
      if (attempt < maxRetries) {
        await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

const app = express();
app.use(express.json({ limit: '1mb' }));

app.post('/api/lessons/process', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      videoId?: unknown;
      transcript?: unknown;
      title?: unknown;
      cefrLevel?: unknown;
    };

    const videoId = typeof body.videoId === 'string' ? body.videoId.trim() : '';
    const transcript = typeof body.transcript === 'string' ? body.transcript.trim() : '';
    const requestedTitle = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
    const requestedCefr =
      typeof body.cefrLevel === 'string' && VALID_CEFR_LEVELS.has(body.cefrLevel)
        ? body.cefrLevel
        : 'B1';

    if (!YOUTUBE_ID_REGEX.test(videoId)) {
      res.status(400).json({
        error: 'YouTube Video ID không hợp lệ. Vui lòng dán đúng link video YouTube.',
      });
      return;
    }

    if (transcript.length < 10) {
      res.status(400).json({
        error: 'Transcript quá ngắn. Vui lòng dán transcript có mốc thời gian hoặc nội dung SRT.',
      });
      return;
    }

    if (transcript.length > 40000) {
      res.status(400).json({
        error: 'Transcript vượt quá giới hạn 40.000 ký tự. Vui lòng rút ngắn đoạn cần luyện tập.',
      });
      return;
    }

    const ai = getGeminiClient();

    const systemInstruction = [
      'You are an expert English linguistics and shadowing curriculum processor.',
      'Your task is to parse a YouTube timestamped transcript (e.g. "0:12 text..." or "00:12\\ntext...") OR an SRT subtitle file ("00:00:12,000 --> 00:00:18,500") into clean, natural shadowing sentences.',
      'Rules:',
      '1. Merge broken subtitle lines into complete, natural spoken English sentences (ideal length: 5 to 25 words per sentence). Keep up to 35 sentences maximum.',
      '2. Compute accurate numeric startTime and endTime in seconds (float, e.g. 12.0, 24.5) from the provided timestamps. If only start timestamps exist, set each sentence endTime equal to the next sentence startTime, and estimate a realistic duration (+4 to +7 seconds) for the final sentence. Guarantee endTime > startTime (at least 1.0s apart) and non-decreasing order.',
      '3. For EVERY sentence, generate a "words" array with EVERY single word in exact order from "text". Each word item must include: "text" (with punctuation as written in sentence), "cleanWord" (lowercase word without surrounding punctuation), and accurate standard IPA pronunciation enclosed in slashes like "/ˈrʊtiːn/".',
      '4. Provide a natural, context-accurate Vietnamese translation in "translation".',
      '5. Provide a concise 2-3 word English section label in "label" (e.g. "Opening Hook", "Core Idea").',
      '6. Infer a short, clean lesson "title" and "topic" in English if not given.',
    ].join('\n');

    const prompt = [
      requestedTitle ? `Preferred Lesson Title: ${requestedTitle}` : 'Infer a concise English lesson title.',
      `Target CEFR Level: ${requestedCefr}`,
      '',
      'Raw Transcript / SRT:',
      transcript,
    ].join('\n');

    const response = await generateWithRetry(() =>
      ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING, description: 'Short English lesson title' },
              topic: { type: Type.STRING, description: 'Short topic summary' },
              cefrLevel: { type: Type.STRING, description: 'One of A2, B1, B2, C1' },
              sentences: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    id: { type: Type.STRING },
                    label: { type: Type.STRING },
                    startTime: { type: Type.NUMBER },
                    endTime: { type: Type.NUMBER },
                    text: { type: Type.STRING },
                    translation: { type: Type.STRING },
                    words: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          text: { type: Type.STRING },
                          cleanWord: { type: Type.STRING },
                          ipa: { type: Type.STRING },
                        },
                        required: ['text', 'cleanWord', 'ipa'],
                      },
                    },
                  },
                  required: ['startTime', 'endTime', 'text', 'translation', 'words'],
                },
              },
            },
            required: ['title', 'sentences'],
          },
        },
      }),
    );

    const rawText = (response.text ?? '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'AI không trả về dữ liệu. Vui lòng thử lại.' });
      return;
    }

    let parsed: RawLessonPayload;
    try {
      parsed = JSON.parse(rawText) as RawLessonPayload;
    } catch {
      res.status(502).json({ error: 'Dữ liệu JSON từ AI không hợp lệ. Vui lòng thử lại.' });
      return;
    }

    const rawSentences = Array.isArray(parsed.sentences) ? parsed.sentences : [];
    if (rawSentences.length === 0) {
      res.status(422).json({
        error: 'Không tách được câu nào từ transcript. Hãy kiểm tra lại định dạng mốc thời gian hoặc SRT.',
      });
      return;
    }

    const sanitizedSentences = rawSentences
      .filter((s) => typeof s.text === 'string' && s.text.trim().length > 0)
      .slice(0, 40)
      .map((s, idx) => {
        const sentenceText = (s.text ?? '').trim();
        const startNum =
          typeof s.startTime === 'number' && Number.isFinite(s.startTime) && s.startTime >= 0
            ? Number(s.startTime.toFixed(2))
            : idx * 6;
        const rawEnd =
          typeof s.endTime === 'number' && Number.isFinite(s.endTime)
            ? Number(s.endTime.toFixed(2))
            : startNum + 5;
        const endNum = rawEnd > startNum + 0.4 ? rawEnd : Number((startNum + 4).toFixed(2));

        const rawWords = Array.isArray(s.words) && s.words.length > 0 ? s.words : [];
        const words =
          rawWords.length > 0
            ? rawWords
                .filter((w) => typeof w.text === 'string' && w.text.trim().length > 0)
                .map((w, wIdx) => {
                  const text = (w.text ?? '').trim();
                  const clean =
                    typeof w.cleanWord === 'string' && w.cleanWord.trim()
                      ? w.cleanWord.trim().toLowerCase()
                      : cleanWordToken(text);
                  const ipa =
                    typeof w.ipa === 'string' && w.ipa.trim() ? w.ipa.trim() : `/${clean}/`;
                  return {
                    id: `s${idx + 1}-w${wIdx + 1}`,
                    text,
                    cleanWord: clean,
                    ipa,
                  };
                })
            : sentenceText.split(/\s+/).map((token, wIdx) => ({
                id: `s${idx + 1}-w${wIdx + 1}`,
                text: token,
                cleanWord: cleanWordToken(token),
                ipa: `/${cleanWordToken(token)}/`,
              }));

        return {
          id: `s-${idx + 1}`,
          index: idx + 1,
          label:
            typeof s.label === 'string' && s.label.trim()
              ? s.label.trim().slice(0, 40)
              : `Segment ${idx + 1}`,
          startTime: startNum,
          endTime: endNum,
          timestampLabel: formatMMSS(startNum),
          durationSeconds: Math.max(1, Math.round(endNum - startNum)),
          text: sentenceText,
          translationVi:
            typeof s.translation === 'string' && s.translation.trim()
              ? s.translation.trim()
              : 'Đang cập nhật bản dịch tiếng Việt.',
          words,
          status: 'upcoming' as const,
        };
      });

    if (sanitizedSentences.length === 0) {
      res.status(422).json({
        error: 'Không có câu tiếng Anh hợp lệ trong transcript đã dán.',
      });
      return;
    }

    const resolvedCefr =
      typeof parsed.cefrLevel === 'string' && VALID_CEFR_LEVELS.has(parsed.cefrLevel)
        ? parsed.cefrLevel
        : requestedCefr;

    const lesson = {
      id: `yt-${videoId}-${Date.now()}`,
      youtubeVideoId: videoId,
      title:
        requestedTitle ||
        (typeof parsed.title === 'string' && parsed.title.trim()
          ? parsed.title.trim().slice(0, 120)
          : `YouTube Shadowing · ${videoId}`),
      topic:
        typeof parsed.topic === 'string' && parsed.topic.trim()
          ? parsed.topic.trim().slice(0, 100)
          : 'YouTube Shadowing Practice',
      cefrLevel: resolvedCefr,
      accentLabel: 'YouTube Native Audio',
      createdAt: new Date().toISOString(),
      sentences: sanitizedSentences,
    };

    res.json({ lesson });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (message === 'MISSING_API_KEY' || message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      res.status(500).json({
        error: 'Chưa cấu hình hoặc API key Gemini không hợp lệ. Vui lòng kiểm tra trong Settings > Secrets.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'Gemini API đang vượt quá giới hạn lượt gọi. Vui lòng thử lại sau ít phút.',
      });
      return;
    }
    console.error('[POST /api/lessons/process] Error:', message);
    res.status(500).json({
      error: 'Không thể xử lý bài học bằng AI lúc này. Vui lòng thử lại.',
    });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`English Studio server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
