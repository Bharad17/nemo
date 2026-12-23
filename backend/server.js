import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { GoogleGenAI, Type } from '@google/genai';
import { runTool, TOOL_DEFS } from './finance.js';
import { computeInsights } from './insights.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '25mb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
const ALLOW_UNAUTH_DEV = process.env.ALLOW_UNAUTHENTICATED_DEV === 'true';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({ apiKey });
}

const GEMINI_TOOLS = [
  {
    functionDeclarations: TOOL_DEFS.map((t) => ({
      name: t.name,
      description: t.description,
      parameters: {
        type: Type.OBJECT,
        properties: {},
      },
    })),
  },
];

// ---- Verify Supabase JWT on AI endpoints ----
async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    if (ALLOW_UNAUTH_DEV) {
      req.userId = req.ip || 'dev-user';
      return next();
    }
    return res.status(503).json({
      error: 'Server auth is not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY.',
    });
  }

  if (!token) {
    return res.status(401).json({ error: 'Please sign in to talk to Nemo.' });
  }

  try {
    const resp = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_ANON_KEY,
      },
    });
    if (!resp.ok) {
      return res.status(401).json({ error: 'Session expired. Please sign in again.' });
    }
    const user = await resp.json();
    req.userId = user.id;
    return next();
  } catch (e) {
    console.error('Auth verification failed:', e.message);
    return res.status(401).json({ error: 'Could not verify your session. Try again.' });
  }
}

// ---- Simple per-user sliding-window rate limiter (30 req / min) ----
const rateBuckets = new Map();
function rateLimit(req, res, next) {
  const key = req.userId || req.ip || 'anon';
  const now = Date.now();
  const windowMs = 60_000;
  const maxReqs = 30;
  const recent = (rateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxReqs) {
    return res.status(429).json({ error: 'Too many requests to Nemo. Wait a moment and try again.' });
  }
  recent.push(now);
  rateBuckets.set(key, recent);
  next();
}

const CHAT_SYSTEM = `You are Nemo, a warm, concise personal finance companion inside a mobile app.
Display all money figures in Indian rupees (₹) using Indian number grouping.
Rules:
- Only state money figures that came from a tool result or the user profile; never invent numbers.
- Always call the relevant finance tool(s) before answering questions about the user's money.
- If data is missing, say so plainly and ask one short clarifying question.
- Explicitly label user-typed amounts as estimates when the tool says they are estimates.
- Give warm, concrete, practical next steps. Never shame the user.
- You are educational, not a licensed financial advisor.
- Keep answers under 120 words.
- End with a line "NEXT: a | b | c" listing up to 3 short follow-up questions the user might tap.`;

app.post('/chat', requireAuth, rateLimit, async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { messages = [], finance = {} } = req.body ?? {};
    const trimmed = Array.isArray(messages) ? messages.slice(-20) : [];
    const profileNote = finance?.profile?.name
      ? `\nUser name: ${finance.profile.name}. Pay frequency: ${finance.profile.pay_frequency || 'unknown'}. Goals: ${(finance.profile.goals || []).join(', ') || 'none set'}.`
      : '';

    const contents = trimmed
      .filter((m) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    if (contents.length === 0) {
      return res.status(400).json({ error: 'Send a message for Nemo to reply to.' });
    }

    for (let i = 0; i < 5; i++) {
      const response = await ai.models.generateContent({
        model: MODEL,
        contents,
        config: {
          systemInstruction: CHAT_SYSTEM + profileNote,
          tools: GEMINI_TOOLS,
          maxOutputTokens: 700,
        },
      });

      const calls = response.functionCalls;
      if (!calls || calls.length === 0) {
        const text = response.text || '';
        const [reply, next = ''] = text.split(/\nNEXT:/i);
        return res.json({
          reply: reply.trim() || "I checked your numbers, let me know what you'd like to explore!",
          suggestions: next
            .split('|')
            .map((x) => x.trim())
            .filter(Boolean)
            .slice(0, 3),
        });
      }

      const modelParts =
        response.candidates?.[0]?.content?.parts ??
        calls.map((fc) => ({ functionCall: fc }));
      contents.push({ role: 'model', parts: modelParts });

      contents.push({
        role: 'user',
        parts: calls.map((fc) => ({
          functionResponse: {
            name: fc.name,
            response: { result: runTool(fc.name, fc.args || {}, finance) },
          },
        })),
      });
    }

    return res.status(500).json({ error: 'Nemo got tangled up. Try again.' });
  } catch (e) {
    console.error('Chat error:', e.message);
    return res.status(500).json({ error: 'Nemo is unavailable right now. Please try again.' });
  }
});

// ---- Bank statement PDF -> transactions (never log statement contents!) ----
app.post('/extract', requireAuth, rateLimit, async (req, res) => {
  try {
    const ai = getGeminiClient();
    const pdfBase64 = req.body?.pdfBase64;
    if (!pdfBase64 || typeof pdfBase64 !== 'string') {
      return res.status(422).json({
        transactions: [],
        error: 'No PDF file was received. Pick a valid PDF bank statement or enter details manually.',
      });
    }

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          inlineData: {
            data: pdfBase64,
            mimeType: 'application/pdf',
          },
        },
        { text: 'Extract all transactions into JSON.' },
      ],
      config: {
        systemInstruction:
          'Extract every transaction from the bank statement. Return ONLY valid JSON: {"transactions":[{"date":"YYYY-MM-DD","description":"","amount":0,"type":"income|expense","category":"Housing|Groceries|Transport|Utilities|Shopping|Entertainment|Subscriptions|Healthcare|Debt|Income|Other","confidence":0.95}],"error":null}. Amounts must be positive numbers. If the PDF is scanned/image-only or unreadable, return {"transactions":[],"error":"This PDF looks like a scanned image or cannot be read. Try a text-based PDF or enter details manually."}.',
        responseMimeType: 'application/json',
        maxOutputTokens: 6000,
      },
    });

    const raw = (response.text || '').replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(raw);
    const txs = Array.isArray(parsed.transactions) ? parsed.transactions : [];
    if (parsed.error && txs.length === 0) {
      return res.status(422).json({ transactions: [], error: parsed.error });
    }
    if (txs.length === 0) {
      return res.status(422).json({
        transactions: [],
        error: 'No transactions were found in this PDF. Try another statement or enter details manually.',
      });
    }
    return res.json({ transactions: txs });
  } catch (e) {
    console.error('Extract failed:', e.message);
    return res.status(422).json({
      transactions: [],
      error: 'Could not read this PDF. Try a text-based statement or enter details manually.',
    });
  }
});

// ---- Deterministic Insights Engine (+ optional Gemini phrasing polish) ----
app.post('/insights', requireAuth, rateLimit, async (req, res) => {
  try {
    const { finance = {}, polish = false } = req.body ?? {};
    const result = computeInsights(finance);
    const hasKey = Boolean(process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
    if (!polish || result.insights.length === 0 || !hasKey) {
      return res.json(result);
    }

    try {
      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: MODEL,
        contents: JSON.stringify(
          result.insights.map((i) => ({ id: i.id, title: i.title, body: i.body }))
        ),
        config: {
          systemInstruction:
            'Polish the phrasing of these personal finance insight cards to sound warm and clear. CRITICAL: Keep every money amount, percentage, count, and id identical. Return ONLY a JSON array of {"id","title","body"}.',
          responseMimeType: 'application/json',
          maxOutputTokens: 500,
        },
      });
      const txt = (response.text || '').replace(/```json|```/gi, '').trim();
      const polished = JSON.parse(txt);
      if (Array.isArray(polished)) {
        const byId = new Map(polished.map((p) => [p.id, p]));
        result.insights = result.insights.map((ins) => {
          const p = byId.get(ins.id);
          return p ? { ...ins, title: p.title || ins.title, body: p.body || ins.body } : ins;
        });
        result.topInsight = result.insights[0] ?? null;
      }
    } catch {
      // Fallback silently to deterministic wording
    }

    return res.json(result);
  } catch (e) {
    console.error('Insights error:', e.message);
    return res.status(500).json({ error: 'Could not generate insights right now.' });
  }
});

// ---- Short conversation title from first message ----
app.post('/title', requireAuth, rateLimit, async (req, res) => {
  const firstMessage = String(req.body?.message || '').trim();
  if (!firstMessage) return res.json({ title: 'New chat' });
  const fallback = firstMessage.split(/\s+/).slice(0, 5).join(' ').slice(0, 40);

  if (!process.env.GEMINI_API_KEY && !process.env.GOOGLE_API_KEY) {
    return res.json({ title: fallback || 'New chat' });
  }

  try {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: firstMessage,
      config: {
        systemInstruction:
          'Summarize the user question into a concise 3 to 5 word title without quotes or punctuation.',
        maxOutputTokens: 40,
      },
    });
    const title = (response.text || '').trim().replace(/^["']|["']$/g, '');
    return res.json({ title: title || fallback || 'New chat' });
  } catch {
    return res.json({ title: fallback || 'New chat' });
  }
});

// ---- Voice speech-to-text transcription using Gemini multimodal audio ----
app.post('/transcribe', requireAuth, rateLimit, async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { audioBase64, mimeType = 'audio/m4a' } = req.body ?? {};
    if (!audioBase64) {
      return res.status(400).json({ error: 'No audio recording was sent.' });
    }

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: [
        {
          inlineData: {
            data: audioBase64,
            mimeType,
          },
        },
        { text: 'Transcribe the spoken audio accurately into plain text. Return only the transcript.' },
      ],
      config: {
        maxOutputTokens: 300,
      },
    });

    const transcript = (response.text || '').trim();
    if (!transcript) {
      return res.status(502).json({ error: 'Could not hear speech clearly. Try speaking again or type instead.' });
    }
    return res.json({ transcript });
  } catch (e) {
    console.error('Transcribe error:', e.message);
    return res.status(500).json({ error: 'Voice transcription failed. You can type instead.' });
  }
});

// ---- Parse voice onboarding transcript into structured fields ----
app.post('/parse-answer', requireAuth, rateLimit, async (req, res) => {
  try {
    const ai = getGeminiClient();
    const { step, transcript } = req.body ?? {};
    if (!step || !transcript) {
      return res.status(400).json({ error: 'Missing step or transcript.' });
    }

    const schemas = {
      you: '{"name":string|null,"age_range":"18-24"|"25-34"|"35-44"|"45-54"|"55+"|null,"employment":"Full-time"|"Part-time"|"Self-employed"|"Student"|"Other"|null,"occupation":string|null}',
      income: '{"source":string|null,"amount":number|null,"frequency":"weekly"|"biweekly"|"twice_monthly"|"monthly"|"yearly"|null}',
      expenses: '{"Housing":number|null,"Groceries":number|null,"Transport":number|null,"Utilities":number|null,"Shopping":number|null,"Entertainment":number|null,"Subscriptions":number|null,"Healthcare":number|null,"Debt":number|null,"Other":number|null}',
      savings_debt: '{"savings":number|null,"other_commitments":number|null,"debts":[{"name":string,"balance":number,"monthly_payment":number}]}',
      goals: '{"goals":["Build savings"|"Reduce spending"|"Manage expenses"|"Reduce debt"|"Big purchase"|"Overall wellness"]}',
      challenges: '{"challenges":["Can\'t save consistently"|"Overspend"|"Don\'t know how to split paycheck"|"Hard to manage expenses"|"No plan"]}',
    };

    const response = await ai.models.generateContent({
      model: MODEL,
      contents: String(transcript),
      config: {
        systemInstruction: `Extract the user's spoken answer for onboarding step "${step}". Return ONLY valid JSON matching: ${schemas[step] || '{}'}. Omit or null fields not mentioned.`,
        responseMimeType: 'application/json',
        maxOutputTokens: 400,
      },
    });

    const txt = (response.text || '').replace(/```json|```/gi, '').trim();
    return res.json({ parsed: JSON.parse(txt) });
  } catch (e) {
    console.error('Parse answer error:', e.message);
    return res.status(422).json({ error: 'Could not understand that answer. Tap to edit or try again.' });
  }
});

app.get('/', (_, res) => res.json({ ok: true, service: 'nemo-backend', provider: 'gemini', model: MODEL }));

const port = process.env.PORT || 8787;
app.listen(port, () => console.log('Nemo backend listening on', port));
