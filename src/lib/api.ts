import { API_URL } from '../theme';
import { supabase } from './supabase';
import type { ExtractedTransaction, Insight, OnboardingStepId } from './types';

async function getAuthHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function postJson<T>(path: string, body: unknown, timeoutMs = 45000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const headers = await getAuthHeaders();
    const res = await fetch(`${API_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Request failed (${res.status}). Check your connection and try again.`);
    }
    return data as T;
  } catch (err: any) {
    if (err?.name === 'AbortError') {
      throw new Error('Request timed out. The server may be waking up — try again in a moment.');
    }
    if (err?.message?.includes('Network request failed')) {
      throw new Error('Cannot reach the Nemo server. Make sure the backend is running or deployed.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export async function chatWithNemo(
  messages: { role: 'user' | 'assistant'; content: string }[],
  finance: Record<string, unknown>
): Promise<{ reply: string; suggestions: string[] }> {
  return postJson('/chat', { messages: messages.slice(-20), finance }, 45000);
}

export async function extractStatement(
  pdfBase64: string
): Promise<{ transactions: Omit<ExtractedTransaction, 'id'>[]; error?: string }> {
  return postJson('/extract', { pdfBase64 }, 65000);
}

export async function fetchPolishedInsights(
  finance: Record<string, unknown>,
  polish = false
): Promise<{ insights: Insight[]; topMood: string; topInsight: Insight | null }> {
  return postJson('/insights', { finance, polish }, 25000);
}

export async function generateChatTitle(message: string): Promise<string> {
  const res = await postJson<{ title: string }>('/title', { message }, 12000);
  return res.title || 'New chat';
}

export async function transcribeAudio(audioBase64: string, mimeType = 'audio/m4a'): Promise<string> {
  const res = await postJson<{ transcript: string }>('/transcribe', { audioBase64, mimeType }, 30000);
  return res.transcript;
}

export async function parseVoiceAnswer(
  step: OnboardingStepId,
  transcript: string
): Promise<Record<string, any>> {
  const res = await postJson<{ parsed: Record<string, any> }>('/parse-answer', { step, transcript }, 25000);
  return res.parsed || {};
}
