import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

type CharacterSpeaker = 'Aizah' | 'Ibu' | 'Ayah';

const VOICE_PROFILES: Record<
  CharacterSpeaker,
  { voiceName: string; style: string }
> = {
  Aizah: {
    voiceName: 'Zephyr',
    style:
      'Cheerful, adorable, innocent 4-year-old Indonesian little girl speaking warm natural everyday Bahasa Indonesia with expressive playful childlike intonation and gentle smile.',
  },
  Ibu: {
    voiceName: 'Kore',
    style:
      'Warm, gentle, loving 28-year-old Indonesian mother speaking soft natural everyday Bahasa Indonesia with affectionate caring maternal warmth.',
  },
  Ayah: {
    voiceName: 'Charon',
    style:
      'Warm, friendly, calm 30-year-old Indonesian father speaking natural relaxed everyday Bahasa Indonesia with cheerful loving fatherly warmth.',
  },
};

// In-memory LRU cache for generated WAV clips so repeated lines play instantly
const ttsCache = new Map<string, Buffer>();
const MAX_TTS_CACHE = 96;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function ensureWavBuffer(rawBuffer: Buffer, mimeType?: string): Buffer {
  // Gemini 3.8 unary TTS already returns a complete RIFF WAV file
  if (
    rawBuffer.length >= 12 &&
    rawBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    rawBuffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return rawBuffer;
  }
  // Gemini 2.5 TTS returns raw 16-bit LE mono PCM (default 24kHz) — wrap RIFF WAV header
  const rateMatch = mimeType?.match(/rate=(\d+)/i);
  const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const header = Buffer.alloc(44);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + rawBuffer.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(rawBuffer.length, 40);
  return Buffer.concat([header, rawBuffer]);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, ttsReady: Boolean(getAiClient()) });
  });

  app.post('/api/tts', async (req, res) => {
    const rawSpeaker = typeof req.body?.speaker === 'string' ? req.body.speaker.trim() : '';
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!rawText || rawText.length > 260) {
      res.status(400).json({ error: 'Teks dialog tidak valid atau terlalu panjang.' });
      return;
    }

    const speaker: CharacterSpeaker =
      rawSpeaker === 'Aizah' || rawSpeaker === 'Ibu' || rawSpeaker === 'Ayah'
        ? rawSpeaker
        : 'Ibu';

    const cacheKey = `${speaker}::${rawText}`;
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached);
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(200).json({ fallback: true });
      return;
    }

    const profile = VOICE_PROFILES[speaker];

    const callTtsModel = async (model: string, mode: 'metadata' | 'prompt' | 'plain') =>
      ai.models.generateContent({
        model,
        contents: [
          {
            role: 'user',
            parts: [
              mode === 'metadata'
                ? {
                    text: rawText,
                    speechMetadata: { style: profile.style },
                  }
                : {
                    text:
                      mode === 'prompt'
                        ? `Say warmly in Indonesian (${profile.style}): ${rawText}`
                        : rawText,
                  },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: profile.voiceName },
            },
          },
        },
      });

    try {
      let response;
      const errors: string[] = [];
      const attempts: Array<[string, 'metadata' | 'prompt' | 'plain']> = [
        ['gemini-3.8-flash-tts', 'metadata'],
        ['gemini-3.8-flash-lite-tts', 'metadata'],
        ['gemini-2.5-flash-preview-tts', 'prompt'],
        ['gemini-2.5-flash-preview-tts', 'plain'],
      ];
      for (const [model, mode] of attempts) {
        try {
          response = await callTtsModel(model, mode);
          break;
        } catch (err) {
          errors.push(`${model}(${mode}): ${(err as Error)?.message?.slice(0, 120) ?? String(err)}`);
        }
      }
      if (!response) {
        throw Object.assign(new Error(errors.join(' | ')), { status: 502 });
      }

      const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      const base64Audio = inlineData?.data;

      if (!base64Audio) {
        res.status(200).json({ fallback: true });
        return;
      }

      const wavBuffer = ensureWavBuffer(Buffer.from(base64Audio, 'base64'), inlineData?.mimeType);

      // Maintain bounded LRU cache
      if (ttsCache.size >= MAX_TTS_CACHE) {
        const oldestKey = ttsCache.keys().next().value;
        if (oldestKey) ttsCache.delete(oldestKey);
      }
      ttsCache.set(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(wavBuffer);
    } catch {
      res.status(200).json({ fallback: true });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Rumah Aizah server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
