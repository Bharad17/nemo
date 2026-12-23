import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Speech from 'expo-speech';
import * as FileSystem from 'expo-file-system';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { Nemo } from '../../src/components/Nemo';
import { BottomSheet } from '../../src/components/BottomSheet';
import { Card, Chip, Screen } from '../../src/components/UI';
import { c, r, s, t } from '../../src/theme';
import { transcribeAudio } from '../../src/lib/api';
import { hapticError, hapticSuccess, tapLight, tapMedium } from '../../src/lib/haptics';
import { useAppStore } from '../../src/store/useAppStore';
import type { ChatMessage, Mood } from '../../src/lib/types';

const STARTER_PROMPTS = [
  'How much is left this month?',
  'Where am I spending most?',
  'How much should I save from my paycheck?',
  'Can I afford to spend more?',
  'How much do I spend on subscriptions?',
  'What are my biggest commitments?',
  'Am I spending more than I earn?',
];

export default function NemoChatScreen() {
  const conversations = useAppStore((st) => st.conversations);
  const activeConversationId = useAppStore((st) => st.activeConversationId);
  const messagesByConv = useAppStore((st) => st.messagesByConv);
  const pendingNemoPrompt = useAppStore((st) => st.pendingNemoPrompt);
  const reducedMotion = useAppStore((st) => st.reducedMotion);

  const setPendingNemoPrompt = useAppStore((st) => st.setPendingNemoPrompt);
  const selectConversation = useAppStore((st) => st.selectConversation);
  const createConversation = useAppStore((st) => st.createConversation);
  const deleteConversation = useAppStore((st) => st.deleteConversation);
  const sendChatMessage = useAppStore((st) => st.sendChatMessage);
  const loadConversations = useAppStore((st) => st.loadConversations);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [voiceBusy, setVoiceBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [ttsEnabled, setTtsEnabled] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const sendingRef = useRef(false);
  const messages = activeConversationId ? messagesByConv[activeConversationId] ?? [] : [];

  useEffect(() => {
    loadConversations().catch(() => {});
  }, []);

  useEffect(() => {
    if (pendingNemoPrompt) {
      const prompt = pendingNemoPrompt;
      setPendingNemoPrompt(null);
      handleSend(prompt);
    }
  }, [pendingNemoPrompt]);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => listRef.current?.scrollToEnd({ animated: !reducedMotion }), 80);
    }
  }, [messages.length]);

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sendingRef.current) return;
    sendingRef.current = true;
    setErr(null);
    if (!overrideText) setInput('');
    setSending(true);
    tapMedium();
    try {
      const { reply } = await sendChatMessage(text);
      hapticSuccess();
      if (ttsEnabled && reply) {
        setSpeaking(true);
        Speech.speak(reply, {
          rate: 0.98,
          onDone: () => setSpeaking(false),
          onStopped: () => setSpeaking(false),
          onError: () => setSpeaking(false),
        });
      }
    } catch (e: any) {
      setErr(e?.message || 'Nemo could not reply right now. Try again.');
      hapticError();
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const toggleMic = async () => {
    if (voiceBusy) return;
    setErr(null);
    const wasRecording = Boolean(recording);
    setVoiceBusy(true);
    try {
      if (recording) {
        tapMedium();
        await recorder.stop();
        const uri = recorder.uri;
        setRecording(false);
        if (!uri) return;
        const b64 = await FileSystem.readAsStringAsync(uri, {
          encoding: 'base64',
        });
        const transcript = await transcribeAudio(b64, 'audio/m4a');
        if (transcript) {
          setInput(transcript);
        }
      } else {
        const perm = await requestRecordingPermissionsAsync();
        if (!perm.granted) {
          setErr('Microphone permission denied.');
          return;
        }
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        await recorder.prepareToRecordAsync();
        recorder.record();
        setRecording(true);
        tapMedium();
      }
    } catch (e: any) {
      setErr(
        wasRecording
          ? e?.message || 'Could not transcribe audio. Try typing instead.'
          : e?.message || 'Could not start voice recording.'
      );
      hapticError();
    } finally {
      setVoiceBusy(false);
    }
  };

  const startNewChat = async () => {
    tapLight();
    Speech.stop();
    setSpeaking(false);
    await selectConversation(null);
    setErr(null);
  };

  const confirmDeleteConv = (id: string, title: string) => {
    Alert.alert('Delete conversation?', `Remove "${title}" from history?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteConversation(id),
      },
    ]);
  };

  const nemoMood: Mood = err
    ? 'confused'
    : sending
    ? 'thinking'
    : speaking
    ? 'speaking'
    : recording || input.trim().length > 0
    ? 'listening'
    : 'happy';

  const latestAssistant = [...messages].reverse().find((m) => m.role === 'assistant');

  return (
    <Screen>
      {/* Header */}
      <View style={st.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2.5) }}>
          <Nemo
            mood={nemoMood}
            prop={sending ? 'magnifier' : 'none'}
            size={48}
            reducedMotion={reducedMotion}
          />
          <View>
            <Text style={t.heading}>Ask Nemo</Text>
            <Text style={t.caption}>
              {sending
                ? 'Checking your numbers…'
                : voiceBusy
                ? 'Transcribing audio…'
                : recording
                ? 'Listening…'
                : speaking
                ? 'Speaking…'
                : 'Grounded in your real data'}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: s(2) }}>
          <Pressable
            onPress={() => {
              tapLight();
              if (ttsEnabled) Speech.stop();
              setTtsEnabled((v) => !v);
            }}
            style={[st.iconBtn, ttsEnabled && { backgroundColor: c.mint, borderColor: c.tealDeep }]}
          >
            <Ionicons
              name={ttsEnabled ? 'volume-high' : 'volume-mute-outline'}
              size={18}
              color={ttsEnabled ? c.tealDeep : c.ink}
            />
          </Pressable>
          <Pressable
            onPress={() => {
              tapLight();
              setHistoryOpen(true);
            }}
            style={st.iconBtn}
          >
            <Ionicons name="time-outline" size={19} color={c.ink} />
          </Pressable>
          <Pressable onPress={startNewChat} style={st.iconBtn}>
            <Ionicons name="create-outline" size={19} color={c.ink} />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
      >
        {messages.length === 0 ? (
          <ScrollView contentContainerStyle={st.emptyWrap} showsVerticalScrollIndicator={false}>
            <Nemo mood="curious" size={132} reducedMotion={reducedMotion} />
            <Text style={[t.title, { textAlign: 'center', marginTop: s(2) }]}>
              What’s on your mind?
            </Text>
            <Text style={[t.body, { textAlign: 'center', fontSize: 14, marginTop: s(1) }]}>
              I check your real income, expenses, budgets, and goals before answering.
            </Text>
            <View style={st.starterWrap}>
              {STARTER_PROMPTS.map((q) => (
                <Chip key={q} label={q} disabled={sending} onPress={() => handleSend(q)} />
              ))}
            </View>
          </ScrollView>
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(item) => item.id}
            contentContainerStyle={st.msgList}
            renderItem={({ item }) => {
              const isUser = item.role === 'user';
              return (
                <View style={[st.msgRow, isUser ? st.msgRowUser : st.msgRowBot]}>
                  {!isUser && (
                    <View style={st.botIcon}>
                      <Nemo mood="happy" size={32} reducedMotion />
                    </View>
                  )}
                  <View style={[st.bubble, isUser ? st.userBubble : st.botBubble]}>
                    <Text style={[st.bubbleTxt, isUser && { color: '#fff' }]}>{item.content}</Text>
                  </View>
                </View>
              );
            }}
            ListFooterComponent={
              <View style={{ gap: s(2.5), marginTop: s(2) }}>
                {sending && (
                  <View style={st.msgRowBot}>
                    <View style={st.botIcon}>
                      <Nemo mood="thinking" prop="magnifier" size={32} reducedMotion={reducedMotion} />
                    </View>
                    <View style={st.botBubble}>
                      <Text style={t.caption}>Nemo is checking your numbers…</Text>
                    </View>
                  </View>
                )}
                {!sending && latestAssistant?.suggestions && latestAssistant.suggestions.length > 0 && (
                  <View style={st.sugWrap}>
                    {latestAssistant.suggestions.map((sug) => (
                      <Chip key={sug} label={sug} onPress={() => handleSend(sug)} />
                    ))}
                  </View>
                )}
              </View>
            }
          />
        )}

        {err ? <Text style={st.err}>{err}</Text> : null}

        {/* Input bar */}
        <View style={st.inputBar}>
          <Pressable
            onPress={toggleMic}
            disabled={voiceBusy}
            style={[
              st.micBtn,
              recording && { backgroundColor: c.coral },
              voiceBusy && { opacity: 0.55 },
            ]}
          >
            <Ionicons name={recording ? 'stop' : 'mic-outline'} size={20} color={recording ? '#fff' : c.ink} />
          </Pressable>
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="Ask about your money…"
            placeholderTextColor={c.muted}
            style={st.input}
            multiline
            maxLength={500}
            onSubmitEditing={() => handleSend()}
          />
          <Pressable
            onPress={() => handleSend()}
            disabled={!input.trim() || sending}
            style={[st.sendBtn, (!input.trim() || sending) && { opacity: 0.45 }]}
          >
            <Ionicons name="arrow-up" size={20} color="#fff" />
          </Pressable>
        </View>
        <Text style={st.disclaimer}>
          Nemo is educational, not a licensed financial advisor.
        </Text>
      </KeyboardAvoidingView>

      {/* Conversation History Bottom Sheet */}
      <BottomSheet
        visible={historyOpen}
        title="Chat history"
        onClose={() => setHistoryOpen(false)}
      >
        {conversations.length === 0 ? (
          <Text style={[t.body, { fontSize: 14 }]}>No saved conversations yet.</Text>
        ) : (
          <View style={{ gap: s(2) }}>
            {conversations.map((conv) => (
              <Card key={conv.id} style={st.histCard}>
                <Pressable
                  onPress={async () => {
                    tapLight();
                    await selectConversation(conv.id);
                    setHistoryOpen(false);
                  }}
                  onLongPress={() => confirmDeleteConv(conv.id, conv.title)}
                  style={{ flex: 1 }}
                >
                  <Text style={{ fontWeight: '700', color: c.ink, fontSize: 15 }} numberOfLines={1}>
                    {conv.title || 'New chat'}
                  </Text>
                  <Text style={t.caption}>
                    {new Date(conv.updated_at).toLocaleDateString()}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => confirmDeleteConv(conv.id, conv.title)}
                  hitSlop={8}
                >
                  <Ionicons name="trash-outline" size={18} color={c.coral} />
                </Pressable>
              </Card>
            ))}
          </View>
        )}
      </BottomSheet>
    </Screen>
  );
}

const st = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: s(5),
    paddingVertical: s(2.5),
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyWrap: {
    alignItems: 'center',
    padding: s(6),
  },
  starterWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: s(2),
    marginTop: s(5),
  },
  msgList: {
    padding: s(4),
    gap: s(3),
  },
  msgRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: s(2),
  },
  msgRowUser: { justifyContent: 'flex-end' },
  msgRowBot: { justifyContent: 'flex-start', flexDirection: 'row', alignItems: 'flex-end', gap: s(2) },
  botIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: c.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    maxWidth: '78%',
    borderRadius: r.md,
    paddingHorizontal: s(3.5),
    paddingVertical: s(2.75),
  },
  userBubble: {
    backgroundColor: c.tealDeep,
    borderBottomRightRadius: 4,
  },
  botBubble: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderBottomLeftRadius: 4,
  },
  bubbleTxt: {
    fontSize: 15,
    lineHeight: 21,
    color: c.ink,
  },
  sugWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: s(1.5),
    paddingLeft: s(9),
  },
  err: {
    color: c.coral,
    fontSize: 13,
    fontWeight: '600',
    paddingHorizontal: s(5),
    paddingBottom: s(1),
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: s(2),
    paddingHorizontal: s(4),
    paddingTop: s(2),
    paddingBottom: s(1),
    borderTopWidth: 1,
    borderTopColor: c.line,
    backgroundColor: c.cream,
  },
  micBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    flex: 1,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.md,
    paddingHorizontal: s(3.5),
    paddingVertical: s(2.5),
    maxHeight: 100,
    fontSize: 15,
    color: c.ink,
  },
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.tealDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disclaimer: {
    textAlign: 'center',
    fontSize: 11,
    color: c.muted,
    paddingBottom: s(2),
  },
  histCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(3),
    paddingVertical: s(3),
  },
});
