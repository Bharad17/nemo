import React, { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import * as FileSystem from 'expo-file-system';
import { RecordingPresets, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder } from 'expo-audio';
import { Ionicons } from '@expo/vector-icons';
import { NemoBubble } from '../src/components/NemoBubble';
import { StatementFlow } from '../src/components/StatementFlow';
import { DebtSheet } from '../src/components/MoneySheets';
import { Card, Chip, EstimateChip, PrimaryButton, Screen, SecondaryButton } from '../src/components/UI';
import {
  EXPENSE_CATEGORIES,
  FREQUENCIES,
  c,
  formatMoney,
  r,
  s,
  t,
} from '../src/theme';
import { parseVoiceAnswer, transcribeAudio } from '../src/lib/api';
import { hapticError, hapticSuccess, tapLight, tapMedium } from '../src/lib/haptics';
import { useAppStore } from '../src/store/useAppStore';
import type { Debt, OnboardingStepId } from '../src/lib/types';

const STEP_ORDER: OnboardingStepId[] = [
  'you',
  'income',
  'expenses',
  'savings_debt',
  'goals',
  'challenges',
  'statement',
  'checklist',
];

const AGE_RANGES = ['18-24', '25-34', '35-44', '45-54', '55+'];
const EMPLOYMENTS = ['Full-time', 'Part-time', 'Self-employed', 'Student', 'Other'];
const GOAL_OPTIONS = [
  'Build savings',
  'Reduce spending',
  'Manage expenses',
  'Reduce debt',
  'Big purchase',
  'Overall wellness',
];
const CHALLENGE_OPTIONS = [
  "Can't save consistently",
  'Overspend',
  "Don't know how to split paycheck",
  'Hard to manage expenses',
  'No plan',
];

const STEP_QUESTIONS: Record<OnboardingStepId, string> = {
  you: 'First, tell me a bit about you! What is your name, age range, and what do you do?',
  income: 'How much do you usually take home, and how often are you paid?',
  expenses: 'Give rough monthly estimates for your regular categories. Anything you type is marked as an estimate.',
  savings_debt: 'How much do you have in savings right now, and do you have any monthly debt payments?',
  goals: 'What are your top financial goals right now? Pick as many as fit.',
  challenges: 'What gets in the way most often? No judgment here.',
  statement: 'Want to upload a bank statement PDF so I can read real transactions?',
  checklist: 'Here is your setup checklist. Tap any section to edit, or finish to see your dashboard!',
};

export default function Onboarding() {
  const router = useRouter();
  const profile = useAppStore((st) => st.profile);
  const incomeSources = useAppStore((st) => st.incomeSources);
  const transactions = useAppStore((st) => st.transactions);
  const debts = useAppStore((st) => st.debts);

  const saveProfile = useAppStore((st) => st.saveProfile);
  const upsertIncome = useAppStore((st) => st.upsertIncome);
  const deleteIncome = useAppStore((st) => st.deleteIncome);
  const saveOnboardingEstimates = useAppStore((st) => st.saveOnboardingEstimates);
  const deleteDebt = useAppStore((st) => st.deleteDebt);

  const initialStep = (profile?.onboarding_step as OnboardingStepId) || 'you';
  const [step, setStep] = useState<OnboardingStepId>(
    STEP_ORDER.includes(initialStep) ? initialStep : 'you'
  );
  const [voiceMode, setVoiceMode] = useState(false);
  const [nemoReact, setNemoReact] = useState<'idle' | 'speaking' | 'listening' | 'thinking'>('idle');
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const [recording, setRecording] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState<string | null>(null);
  const [voiceErr, setVoiceErr] = useState<string | null>(null);

  // Step 1: You
  const [name, setName] = useState(profile?.name || '');
  const [ageRange, setAgeRange] = useState(profile?.age_range || '');
  const [employment, setEmployment] = useState(profile?.employment || '');
  const [occupation, setOccupation] = useState(profile?.occupation || '');

  // Step 2: Income
  const primaryInc = incomeSources.find((i) => i.is_primary) || incomeSources[0];
  const [incSource, setIncSource] = useState(primaryInc?.source || 'Paycheck');
  const [incAmount, setIncAmount] = useState(primaryInc ? String(primaryInc.amount) : '');
  const [payFreq, setPayFreq] = useState(primaryInc?.frequency || profile?.pay_frequency || 'biweekly');
  const [extraSource, setExtraSource] = useState('');
  const [extraAmount, setExtraAmount] = useState('');

  // Step 3: Monthly expense estimates
  const [estimates, setEstimates] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    transactions
      .filter((tx) => tx.source === 'estimate' && tx.type === 'expense')
      .forEach((tx) => {
        map[tx.category] = String(tx.amount);
      });
    return map;
  });

  // Step 4: Savings & Debts
  const [savings, setSavings] = useState(profile?.savings ? String(profile.savings) : '');
  const [otherCommitments, setOtherCommitments] = useState(
    profile?.other_commitments ? String(profile.other_commitments) : ''
  );
  const [debtSheetOpen, setDebtSheetOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);

  // Step 5 & 6: Goals & Challenges
  const [goals, setGoals] = useState<string[]>(profile?.goals || []);
  const [challenges, setChallenges] = useState<string[]>(profile?.challenges || []);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const stepIdx = STEP_ORDER.indexOf(step);
  const progress = (stepIdx + 1) / STEP_ORDER.length;

  useEffect(() => {
    setVoiceTranscript(null);
    setVoiceErr(null);
    if (!voiceMode) {
      Speech.stop();
      setNemoReact('idle');
      return;
    }
    setNemoReact('speaking');
    Speech.speak(STEP_QUESTIONS[step], {
      rate: 0.98,
      onDone: () => setNemoReact('idle'),
      onStopped: () => setNemoReact('idle'),
      onError: () => setNemoReact('idle'),
    });
    return () => {
      Speech.stop();
    };
  }, [step, voiceMode]);

  const toggleRecording = async () => {
    setVoiceErr(null);
    if (recording) {
      try {
        tapMedium();
        setNemoReact('thinking');
        await recorder.stop();
        const uri = recorder.uri;
        setRecording(false);
        if (!uri) {
          setNemoReact('idle');
          return;
        }
        const b64 = await FileSystem.readAsStringAsync(uri, {
          encoding: 'base64',
        });
        const transcript = await transcribeAudio(b64, 'audio/m4a');
        setVoiceTranscript(transcript);
        const parsed = await parseVoiceAnswer(step, transcript);
        applyParsedVoiceAnswer(step, parsed);
        hapticSuccess();
      } catch (e: any) {
        setVoiceErr(e?.message || 'Could not process voice answer. You can type below.');
        hapticError();
      } finally {
        setNemoReact('idle');
      }
      return;
    }

    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setVoiceErr('Microphone permission was denied. Enable it in Settings or switch to Manual.');
        return;
      }
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      setNemoReact('listening');
      tapMedium();
    } catch {
      setVoiceErr('Could not start recording. Switch to Manual mode to continue.');
      setNemoReact('idle');
    }
  };

  const applyParsedVoiceAnswer = (sId: OnboardingStepId, p: Record<string, any>) => {
    if (sId === 'you') {
      if (p.name) setName(String(p.name));
      if (p.age_range && AGE_RANGES.includes(p.age_range)) setAgeRange(p.age_range);
      if (p.employment && EMPLOYMENTS.includes(p.employment)) setEmployment(p.employment);
      if (p.occupation) setOccupation(String(p.occupation));
    } else if (sId === 'income') {
      if (p.source) setIncSource(String(p.source));
      if (p.amount) setIncAmount(String(p.amount));
      if (p.frequency) setPayFreq(String(p.frequency));
    } else if (sId === 'expenses') {
      const next = { ...estimates };
      EXPENSE_CATEGORIES.forEach((cat) => {
        if (typeof p[cat] === 'number' && p[cat] > 0) next[cat] = String(p[cat]);
      });
      setEstimates(next);
    } else if (sId === 'savings_debt') {
      if (typeof p.savings === 'number') setSavings(String(p.savings));
      if (typeof p.other_commitments === 'number') setOtherCommitments(String(p.other_commitments));
    } else if (sId === 'goals' && Array.isArray(p.goals)) {
      setGoals(p.goals.filter((g: string) => GOAL_OPTIONS.includes(g)));
    } else if (sId === 'challenges' && Array.isArray(p.challenges)) {
      setChallenges(p.challenges.filter((c1: string) => CHALLENGE_OPTIONS.includes(c1)));
    }
  };

  const saveCurrentAndGo = async (nextStep: OnboardingStepId) => {
    setErr(null);
    setSaving(true);
    try {
      if (step === 'you') {
        if (!name.trim()) {
          setErr('Tell Nemo your name before continuing.');
          hapticError();
          setSaving(false);
          return;
        }
        await saveProfile({
          name: name.trim(),
          age_range: ageRange || null,
          employment: employment || null,
          occupation: occupation.trim() || null,
          onboarding_step: nextStep,
        });
      } else if (step === 'income') {
        const amt = parseFloat(incAmount);
        if (amt > 0) {
          await upsertIncome({
            id: primaryInc?.id,
            source: incSource.trim() || 'Paycheck',
            amount: amt,
            frequency: payFreq,
            is_primary: true,
            is_estimate: true,
          });
        }
        await saveProfile({ pay_frequency: payFreq, onboarding_step: nextStep });
      } else if (step === 'expenses') {
        const numericMap: Record<string, number> = {};
        Object.entries(estimates).forEach(([k, v]) => {
          const val = parseFloat(v);
          if (val > 0) numericMap[k] = val;
        });
        await saveOnboardingEstimates(numericMap);
        await saveProfile({ onboarding_step: nextStep });
      } else if (step === 'savings_debt') {
        await saveProfile({
          savings: parseFloat(savings) || 0,
          other_commitments: parseFloat(otherCommitments) || 0,
          onboarding_step: nextStep,
        });
      } else if (step === 'goals') {
        await saveProfile({ goals, onboarding_step: nextStep });
      } else if (step === 'challenges') {
        await saveProfile({ challenges, onboarding_step: nextStep });
      } else {
        await saveProfile({ onboarding_step: nextStep });
      }
      hapticSuccess();
      setStep(nextStep);
    } catch (e: any) {
      setErr(e?.message || 'Could not save this step. Try again.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  const addExtraIncome = async () => {
    const amt = parseFloat(extraAmount);
    if (!extraSource.trim() || !amt || amt <= 0) {
      setErr('Enter an income source and an amount greater than ₹0.');
      hapticError();
      return;
    }
    setErr(null);
    try {
      await upsertIncome({
        source: extraSource.trim(),
        amount: amt,
        frequency: 'monthly',
        is_primary: false,
        is_estimate: true,
      });
      setExtraSource('');
      setExtraAmount('');
      hapticSuccess();
    } catch (e: any) {
      setErr(e?.message || 'Could not add this income source.');
      hapticError();
    }
  };

  const finishOnboarding = async () => {
    setSaving(true);
    try {
      await saveProfile({ onboarded: true, onboarding_step: 'checklist' });
      hapticSuccess();
      router.replace('/(tabs)');
    } catch (e: any) {
      setErr(e?.message || 'Could not finish setup.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  const checklistItems = useMemo(
    () => [
      { id: 'you' as OnboardingStepId, label: 'About you', done: Boolean(name.trim()) },
      {
        id: 'income' as OnboardingStepId,
        label: 'Income',
        done: incomeSources.length > 0 || (parseFloat(incAmount) || 0) > 0,
      },
      {
        id: 'expenses' as OnboardingStepId,
        label: 'Monthly expenses',
        done:
          Object.values(estimates).some((v) => (parseFloat(v) || 0) > 0) ||
          transactions.some((tx) => tx.type === 'expense'),
      },
      {
        id: 'savings_debt' as OnboardingStepId,
        label: 'Savings & debts',
        done: (parseFloat(savings) || 0) > 0 || debts.length > 0,
      },
      { id: 'goals' as OnboardingStepId, label: 'Goals', done: goals.length > 0 },
      { id: 'challenges' as OnboardingStepId, label: 'Challenges', done: challenges.length > 0 },
      {
        id: 'statement' as OnboardingStepId,
        label: 'Bank statement (optional)',
        done: transactions.some((tx) => tx.source === 'statement'),
      },
    ],
    [name, incomeSources.length, incAmount, estimates, transactions, savings, debts.length, goals.length, challenges.length]
  );

  const mood =
    nemoReact === 'speaking'
      ? 'speaking'
      : nemoReact === 'listening'
      ? 'listening'
      : nemoReact === 'thinking'
      ? 'thinking'
      : err
      ? 'confused'
      : 'happy';

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        {/* Top bar */}
        <View style={st.topBar}>
          <Pressable
            onPress={() => {
              tapLight();
              if (stepIdx > 0) setStep(STEP_ORDER[stepIdx - 1]);
              else router.back();
            }}
            style={st.iconBtn}
          >
            <Ionicons name="arrow-back" size={20} color={c.ink} />
          </Pressable>

          <View style={st.modeToggle}>
            <Pressable
              onPress={() => {
                tapLight();
                setVoiceMode(false);
              }}
              style={[st.modePill, !voiceMode && st.modePillActive]}
            >
              <Text style={[st.modeTxt, !voiceMode && st.modeTxtActive]}>Manual</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                tapLight();
                setVoiceMode(true);
              }}
              style={[st.modePill, voiceMode && st.modePillActive]}
            >
              <Text style={[st.modeTxt, voiceMode && st.modeTxtActive]}>Voice</Text>
            </Pressable>
          </View>

          <Pressable
            onPress={() => {
              tapLight();
              setStep('checklist');
            }}
            style={st.checkBtn}
          >
            <Text style={st.checkTxt}>Checklist</Text>
          </Pressable>
        </View>

        {/* Progress Bar */}
        <View style={st.progressTrack}>
          <View style={[st.progressFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>

        <ScrollView
          contentContainerStyle={st.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {step !== 'statement' && (
            <NemoBubble
              mood={mood}
              size={82}
              message={STEP_QUESTIONS[step]}
              badge={`Step ${stepIdx + 1} of ${STEP_ORDER.length}`}
            />
          )}

          {/* Voice recorder bar when Voice mode is active */}
          {voiceMode && step !== 'statement' && step !== 'checklist' && (
            <Card style={{ marginTop: s(3), alignItems: 'center', gap: s(2) }}>
              <Pressable
                onPress={toggleRecording}
                style={[st.micBtn, recording && st.micBtnActive]}
              >
                <Ionicons
                  name={recording ? 'stop' : 'mic'}
                  size={24}
                  color="#fff"
                />
              </Pressable>
              <Text style={t.caption}>
                {recording
                  ? 'Listening… tap to finish'
                  : nemoReact === 'thinking'
                  ? 'Understanding your answer…'
                  : 'Tap to speak your answer'}
              </Text>
              {voiceTranscript ? (
                <View style={st.transcriptBox}>
                  <Text style={t.caption}>Heard: “{voiceTranscript}”</Text>
                  <Text style={[t.caption, { color: c.tealDeep, fontWeight: '700' }]}>
                    Confirm or tap any field below to adjust.
                  </Text>
                </View>
              ) : null}
              {voiceErr ? <Text style={st.errTxt}>{voiceErr}</Text> : null}
            </Card>
          )}

          {/* STEP 1: YOU */}
          {step === 'you' && (
            <Card style={st.stepCard}>
              <Text style={st.lbl}>What should Nemo call you?</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Your first name"
                placeholderTextColor={c.muted}
                style={st.input}
              />
              <Text style={st.lbl}>Age range</Text>
              <View style={st.wrapChips}>
                {AGE_RANGES.map((a) => (
                  <Chip key={a} label={a} selected={ageRange === a} onPress={() => setAgeRange(a)} />
                ))}
              </View>
              <Text style={st.lbl}>Employment</Text>
              <View style={st.wrapChips}>
                {EMPLOYMENTS.map((e) => (
                  <Chip
                    key={e}
                    label={e}
                    selected={employment === e}
                    onPress={() => setEmployment(e)}
                  />
                ))}
              </View>
              <Text style={st.lbl}>Occupation (optional)</Text>
              <TextInput
                value={occupation}
                onChangeText={setOccupation}
                placeholder="e.g., Designer, Nurse, Engineer"
                placeholderTextColor={c.muted}
                style={st.input}
              />
            </Card>
          )}

          {/* STEP 2: INCOME */}
          {step === 'income' && (
            <Card dashed style={st.stepCard}>
              <View style={st.rowBetween}>
                <Text style={t.heading}>Take-home pay</Text>
                <EstimateChip />
              </View>
              <Text style={st.lbl}>Primary source</Text>
              <TextInput
                value={incSource}
                onChangeText={setIncSource}
                placeholder="Paycheck"
                placeholderTextColor={c.muted}
                style={st.input}
              />
              <Text style={st.lbl}>Amount per paycheck (₹)</Text>
              <TextInput
                value={incAmount}
                onChangeText={setIncAmount}
                keyboardType="decimal-pad"
                placeholder="2500"
                placeholderTextColor={c.muted}
                style={st.input}
              />
              <Text style={st.lbl}>Pay frequency</Text>
              <View style={st.wrapChips}>
                {FREQUENCIES.map((f) => (
                  <Chip
                    key={f.id}
                    label={f.label}
                    selected={payFreq === f.id}
                    onPress={() => setPayFreq(f.id)}
                  />
                ))}
              </View>

              {incomeSources.filter((i) => !i.is_primary).length > 0 && (
                <View style={{ marginTop: s(2), gap: s(1.5) }}>
                  <Text style={st.lbl}>Extra income</Text>
                  {incomeSources
                    .filter((i) => !i.is_primary)
                    .map((i) => (
                      <View key={i.id} style={st.miniRow}>
                        <Text style={{ color: c.ink, fontWeight: '600' }}>
                          {i.source}: {formatMoney(i.amount)}/{i.frequency}
                        </Text>
                        <Pressable
                          onPress={async () => {
                            try {
                              await deleteIncome(i.id);
                              hapticSuccess();
                            } catch (e: any) {
                              setErr(e?.message || 'Could not remove this income source.');
                              hapticError();
                            }
                          }}
                        >
                          <Text style={{ color: c.coral, fontWeight: '700' }}>Remove</Text>
                        </Pressable>
                      </View>
                    ))}
                </View>
              )}

              <Text style={[st.lbl, { marginTop: s(3) }]}>Add extra monthly income (optional)</Text>
              <View style={{ flexDirection: 'row', gap: s(2) }}>
                <TextInput
                  value={extraSource}
                  onChangeText={setExtraSource}
                  placeholder="Side gig"
                  placeholderTextColor={c.muted}
                  style={[st.input, { flex: 1, marginBottom: 0 }]}
                />
                <TextInput
                  value={extraAmount}
                  onChangeText={setExtraAmount}
                  placeholder="₹"
                  keyboardType="decimal-pad"
                  placeholderTextColor={c.muted}
                  style={[st.input, { width: 90, marginBottom: 0 }]}
                />
                <Pressable onPress={addExtraIncome} style={st.addSmallBtn}>
                  <Text style={{ color: '#fff', fontWeight: '700' }}>Add</Text>
                </Pressable>
              </View>
            </Card>
          )}

          {/* STEP 3: MONTHLY EXPENSE ESTIMATES */}
          {step === 'expenses' && (
            <Card dashed style={st.stepCard}>
              <View style={st.rowBetween}>
                <Text style={t.heading}>Monthly estimates</Text>
                <EstimateChip />
              </View>
              <Text style={[t.caption, { marginBottom: s(2) }]}>
                Leave any blank if it does not apply. You can refine or replace these anytime.
              </Text>
              {EXPENSE_CATEGORIES.map((cat) => (
                <View key={cat} style={st.catInputRow}>
                  <Text style={st.catLabel}>{cat}</Text>
                  <TextInput
                    value={estimates[cat] || ''}
                    onChangeText={(val) => setEstimates((prev) => ({ ...prev, [cat]: val }))}
                    keyboardType="decimal-pad"
                    placeholder="₹0"
                    placeholderTextColor={c.muted}
                    style={st.catInput}
                  />
                </View>
              ))}
            </Card>
          )}

          {/* STEP 4: SAVINGS & DEBTS */}
          {step === 'savings_debt' && (
            <Card style={st.stepCard}>
              <Text style={st.lbl}>Current savings (₹)</Text>
              <TextInput
                value={savings}
                onChangeText={setSavings}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={c.muted}
                style={st.input}
              />

              <Text style={st.lbl}>Other monthly commitments (₹)</Text>
              <TextInput
                value={otherCommitments}
                onChangeText={setOtherCommitments}
                keyboardType="decimal-pad"
                placeholder="0"
                placeholderTextColor={c.muted}
                style={st.input}
              />

              <View style={[st.rowBetween, { marginTop: s(2) }]}>
                <Text style={st.lbl}>Debts (optional)</Text>
                <Pressable
                  onPress={() => {
                    tapLight();
                    setEditingDebt(null);
                    setDebtSheetOpen(true);
                  }}
                >
                  <Text style={{ color: c.tealDeep, fontWeight: '700' }}>+ Add debt</Text>
                </Pressable>
              </View>

              {debts.length === 0 ? (
                <Text style={t.caption}>No debts added yet.</Text>
              ) : (
                debts.map((d) => (
                  <View key={d.id} style={st.miniRow}>
                    <Pressable
                      onPress={() => {
                        setEditingDebt(d);
                        setDebtSheetOpen(true);
                      }}
                      style={{ flex: 1 }}
                    >
                      <Text style={{ fontWeight: '700', color: c.ink }}>{d.name}</Text>
                      <Text style={t.caption}>
                        Balance {formatMoney(d.balance)} • {formatMoney(d.monthly_payment)}/mo
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={async () => {
                        try {
                          await deleteDebt(d.id);
                          hapticSuccess();
                        } catch (e: any) {
                          setErr(e?.message || 'Could not delete this debt.');
                          hapticError();
                        }
                      }}
                      hitSlop={8}
                    >
                      <Text style={{ color: c.coral, fontWeight: '700' }}>Remove</Text>
                    </Pressable>
                  </View>
                ))
              )}
            </Card>
          )}

          {/* STEP 5: GOALS */}
          {step === 'goals' && (
            <View style={{ marginTop: s(4), gap: s(2.5) }}>
              {GOAL_OPTIONS.map((g) => {
                const selected = goals.includes(g);
                return (
                  <Pressable
                    key={g}
                    onPress={() => {
                      tapLight();
                      setGoals((prev) =>
                        prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
                      );
                    }}
                    style={[st.selectCard, selected && st.selectCardActive]}
                  >
                    <Text style={[st.selectTxt, selected && { color: c.tealDeep }]}>{g}</Text>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? c.tealDeep : c.muted}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* STEP 6: CHALLENGES */}
          {step === 'challenges' && (
            <View style={{ marginTop: s(4), gap: s(2.5) }}>
              {CHALLENGE_OPTIONS.map((ch) => {
                const selected = challenges.includes(ch);
                return (
                  <Pressable
                    key={ch}
                    onPress={() => {
                      tapLight();
                      setChallenges((prev) =>
                        prev.includes(ch) ? prev.filter((x) => x !== ch) : [...prev, ch]
                      );
                    }}
                    style={[st.selectCard, selected && st.selectCardActive]}
                  >
                    <Text style={[st.selectTxt, selected && { color: c.tealDeep }]}>{ch}</Text>
                    <Ionicons
                      name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={selected ? c.tealDeep : c.muted}
                    />
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* STEP 7: STATEMENT UPLOAD */}
          {step === 'statement' && (
            <View style={{ marginTop: s(2), flex: 1 }}>
              <StatementFlow
                onDone={() => saveCurrentAndGo('checklist')}
                onManualFallback={() => setStep('expenses')}
                onSkip={() => saveCurrentAndGo('checklist')}
                skipLabel="Skip for now"
              />
            </View>
          )}

          {/* STEP 8: CHECKLIST */}
          {step === 'checklist' && (
            <Card style={st.stepCard}>
              {checklistItems.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => {
                    tapLight();
                    setStep(item.id);
                  }}
                  style={st.checkRow}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2.5) }}>
                    <Ionicons
                      name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                      size={22}
                      color={item.done ? c.green : c.muted}
                    />
                    <Text style={{ fontSize: 15, fontWeight: '600', color: c.ink }}>
                      {item.label}
                    </Text>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: c.tealDeep }}>
                    {item.done ? 'Edit' : 'Add'}
                  </Text>
                </Pressable>
              ))}
            </Card>
          )}

          {err ? <Text style={[st.errTxt, { marginTop: s(3) }]}>{err}</Text> : null}

          {/* Footer actions */}
          {step !== 'statement' && step !== 'checklist' && (
            <View style={{ marginTop: s(5), gap: s(2.5) }}>
              <PrimaryButton
                title="Continue"
                onPress={() => saveCurrentAndGo(STEP_ORDER[stepIdx + 1])}
                loading={saving}
              />
              {step !== 'you' && (
                <SecondaryButton
                  title="Skip for now"
                  onPress={() => saveCurrentAndGo(STEP_ORDER[stepIdx + 1])}
                />
              )}
            </View>
          )}

          {step === 'checklist' && (
            <View style={{ marginTop: s(5) }}>
              <PrimaryButton
                title="Finish & open Nemo"
                onPress={finishOnboarding}
                loading={saving}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <DebtSheet
        visible={debtSheetOpen}
        initial={editingDebt}
        onClose={() => setDebtSheetOpen(false)}
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: s(5),
    paddingVertical: s(2.5),
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeToggle: {
    flexDirection: 'row',
    backgroundColor: c.card,
    borderRadius: r.pill,
    borderWidth: 1,
    borderColor: c.line,
    padding: 3,
  },
  modePill: {
    paddingHorizontal: s(3),
    paddingVertical: s(1),
    borderRadius: r.pill,
  },
  modePillActive: {
    backgroundColor: c.mint,
  },
  modeTxt: { fontSize: 13, fontWeight: '600', color: c.muted },
  modeTxtActive: { color: c.tealDeep, fontWeight: '700' },
  checkBtn: {
    paddingHorizontal: s(3),
    paddingVertical: s(1.5),
    borderRadius: r.pill,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
  },
  checkTxt: { fontSize: 13, fontWeight: '700', color: c.ink },
  progressTrack: {
    height: 5,
    backgroundColor: c.line,
    marginHorizontal: s(5),
    borderRadius: 99,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: c.tealDeep,
    borderRadius: 99,
  },
  scroll: { padding: s(5), paddingBottom: s(12) },
  stepCard: { marginTop: s(4), gap: s(2.5) },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  lbl: { fontSize: 13, fontWeight: '700', color: c.ink },
  input: {
    backgroundColor: c.cream,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.sm,
    paddingHorizontal: s(3.5),
    paddingVertical: s(2.75),
    fontSize: 16,
    color: c.ink,
    marginBottom: s(1),
  },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: s(2), marginBottom: s(1) },
  addSmallBtn: {
    backgroundColor: c.tealDeep,
    paddingHorizontal: s(3.5),
    borderRadius: r.sm,
    justifyContent: 'center',
  },
  miniRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: s(2),
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  catInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: s(1),
  },
  catLabel: { fontSize: 15, fontWeight: '600', color: c.ink },
  catInput: {
    width: 110,
    backgroundColor: c.cream,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.sm,
    paddingHorizontal: s(3),
    paddingVertical: s(2),
    textAlign: 'right',
    fontSize: 15,
    fontVariant: ['tabular-nums'],
    color: c.ink,
  },
  selectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.md,
    paddingHorizontal: s(4),
    paddingVertical: s(4),
  },
  selectCardActive: {
    backgroundColor: c.mint,
    borderColor: c.tealDeep,
  },
  selectTxt: { fontSize: 16, fontWeight: '600', color: c.ink },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: s(2.5),
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  micBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: c.tealDeep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micBtnActive: {
    backgroundColor: c.coral,
  },
  transcriptBox: {
    width: '100%',
    backgroundColor: c.mint,
    padding: s(2.5),
    borderRadius: r.sm,
    gap: 2,
  },
  errTxt: { color: c.coral, fontSize: 13, fontWeight: '600' },
});
