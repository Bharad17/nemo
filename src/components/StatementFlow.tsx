import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import { Nemo } from './Nemo';
import { NemoBubble } from './NemoBubble';
import { BottomSheet } from './BottomSheet';
import { Card, Chip, PrimaryButton, SecondaryButton } from './UI';
import { CATEGORIES, c, formatMoney, r, s, t } from '../theme';
import { extractStatement } from '../lib/api';
import { supabase } from '../lib/supabase';
import { hapticError, hapticSuccess, tapLight } from '../lib/haptics';
import { useAppStore } from '../store/useAppStore';
import type { ExtractedTransaction } from '../lib/types';

type Stage = 'pick' | 'preview' | 'processing' | 'review' | 'error';

const STEPS = ['Uploading statement', 'Reading pages', 'Categorising transactions'];

function base64ToUint8Array(base64: string): Uint8Array {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  const pad = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((len * 3) / 4 - pad);
  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const a = chars.indexOf(clean[i]);
    const b = chars.indexOf(clean[i + 1]);
    const c1 = chars.indexOf(clean[i + 2]);
    const d = chars.indexOf(clean[i + 3]);
    out[p++] = (a << 2) | (b >> 4);
    if (clean[i + 2] !== '=') out[p++] = ((b & 15) << 4) | (c1 >> 2);
    if (clean[i + 3] !== '=') out[p++] = ((c1 & 3) << 6) | d;
  }
  return out;
}

export function StatementFlow({
  onDone,
  onManualFallback,
  onSkip,
  skipLabel = 'Skip for now',
}: {
  onDone: (count: number) => void;
  onManualFallback: () => void;
  onSkip?: () => void;
  skipLabel?: string;
}) {
  const user = useAppStore((st) => st.user);
  const bulkInsert = useAppStore((st) => st.bulkInsertStatementTransactions);
  const reducedMotion = useAppStore((st) => st.reducedMotion);

  const [stage, setStage] = useState<Stage>('pick');
  const [file, setFile] = useState<{ uri: string; name: string; size: number } | null>(null);
  const [processStep, setProcessStep] = useState(0);
  const [rows, setRows] = useState<ExtractedTransaction[]>([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [editingRow, setEditingRow] = useState<ExtractedTransaction | null>(null);
  const [saving, setSaving] = useState(false);

  const pickPdf = async () => {
    tapLight();
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const name = asset.name || 'statement.pdf';
      if (!name.toLowerCase().endsWith('.pdf') && asset.mimeType !== 'application/pdf') {
        setErrorMsg('That file does not look like a PDF. Please pick a .pdf bank statement.');
        setStage('error');
        hapticError();
        return;
      }
      if ((asset.size ?? 0) > 18 * 1024 * 1024) {
        setErrorMsg('This PDF is larger than 18 MB. Try a single-month statement or enter details manually.');
        setStage('error');
        hapticError();
        return;
      }
      setFile({ uri: asset.uri, name, size: asset.size ?? 0 });
      setStage('preview');
    } catch {
      setErrorMsg('Could not open the file picker. Try again or enter details manually.');
      setStage('error');
      hapticError();
    }
  };

  const startExtraction = async () => {
    if (!file) return;
    setStage('processing');
    setProcessStep(0);
    try {
      const pdfBase64 = await FileSystem.readAsStringAsync(file.uri, {
        encoding: 'base64',
      });

      if (user?.id) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const path = `${user.id}/${Date.now()}_${safeName}`;
        const bytes = base64ToUint8Array(pdfBase64);
        await supabase.storage
          .from('statements')
          .upload(path, bytes, { contentType: 'application/pdf', upsert: false })
          .catch(() => {});
      }

      setProcessStep(1);
      const timer = setTimeout(() => setProcessStep(2), 1800);
      const result = await extractStatement(pdfBase64);
      clearTimeout(timer);

      const list = (result.transactions ?? []).map((tx, idx) => ({
        id: `ext-${idx}-${Date.now()}`,
        date: tx.date || new Date().toISOString().slice(0, 10),
        description: tx.description || tx.category || 'Transaction',
        amount: Math.abs(Number(tx.amount) || 0),
        type: tx.type === 'income' ? ('income' as const) : ('expense' as const),
        category: CATEGORIES.includes(tx.category as any) ? tx.category : 'Other',
        confidence: typeof tx.confidence === 'number' ? tx.confidence : 0.85,
      }));

      if (list.length === 0) {
        setErrorMsg(
          result.error ||
            'No transactions were found in this PDF. Try a text-based statement or enter details manually.'
        );
        setStage('error');
        hapticError();
        return;
      }

      hapticSuccess();
      setRows(list);
      setStage('review');
    } catch (e: any) {
      setErrorMsg(
        e?.message ||
          'Could not read this statement. Try a text-based PDF or enter details manually.'
      );
      setStage('error');
      hapticError();
    }
  };

  const reviewSummary = useMemo(() => {
    const income = rows.filter((r) => r.type === 'income').reduce((a, r) => a + r.amount, 0);
    const expenses = rows.filter((r) => r.type === 'expense').reduce((a, r) => a + r.amount, 0);
    const catMap: Record<string, number> = {};
    rows
      .filter((r) => r.type === 'expense')
      .forEach((r) => {
        catMap[r.category] = (catMap[r.category] ?? 0) + r.amount;
      });
    const topCats = Object.entries(catMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    const flagged = rows.filter((r) => r.confidence < 0.7).length;
    return { income, expenses, topCats, flagged };
  }, [rows]);

  const confirmRows = async () => {
    if (rows.length === 0) return;
    setSaving(true);
    try {
      await bulkInsert(
        rows.map((r) => ({
          date: r.date,
          description: r.description,
          amount: r.amount,
          type: r.type,
          category: r.category,
          confidence: r.confidence,
        }))
      );
      hapticSuccess();
      onDone(rows.length);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Could not save transactions.');
      setStage('error');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  if (stage === 'pick') {
    return (
      <View style={st.container}>
        <NemoBubble
          mood="curious"
          message="Got a bank statement PDF? I can read the lines and sort them into categories for you to review."
          size={86}
        />
        <Card style={st.dropCard}>
          <View style={st.pdfBadge}>
            <Ionicons name="document-text-outline" size={32} color={c.tealDeep} />
          </View>
          <Text style={[t.heading, { textAlign: 'center', marginTop: s(3) }]}>
            Upload a bank statement
          </Text>
          <Text style={[t.body, { textAlign: 'center', fontSize: 14, marginTop: s(1) }]}>
            Text-based PDFs work best. You will review and edit every transaction before saving.
          </Text>
          <PrimaryButton
            title="Choose PDF statement"
            onPress={pickPdf}
            style={{ width: '100%', marginTop: s(5) }}
          />
          {onSkip ? (
            <SecondaryButton
              title={skipLabel}
              onPress={onSkip}
              style={{ width: '100%', marginTop: s(2.5) }}
            />
          ) : null}
        </Card>
      </View>
    );
  }

  if (stage === 'preview' && file) {
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    return (
      <View style={st.container}>
        <NemoBubble
          mood="happy"
          message="Ready when you are! I’ll pull out the dates, amounts, and categories for you to double-check."
          size={82}
        />
        <Card style={{ marginTop: s(4) }}>
          <View style={st.previewMock}>
            <Ionicons name="document-text" size={40} color={c.tealDeep} />
            <Text style={st.previewLabel}>PDF Ready (Page 1+)</Text>
          </View>
          <Text style={[t.heading, { marginTop: s(3) }]} numberOfLines={2}>
            {file.name}
          </Text>
          <Text style={[t.caption, { marginTop: s(1) }]}>
            {sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`} • PDF document
          </Text>
          <PrimaryButton
            title="Read statement with Nemo"
            onPress={startExtraction}
            style={{ marginTop: s(4) }}
          />
          <SecondaryButton
            title="Pick a different file"
            onPress={pickPdf}
            style={{ marginTop: s(2.5) }}
          />
        </Card>
      </View>
    );
  }

  if (stage === 'processing') {
    return (
      <View style={st.centerStage}>
        <Nemo mood="thinking" prop="magnifier" size={160} reducedMotion={reducedMotion} />
        <Text style={[t.title, { textAlign: 'center', marginTop: s(3) }]}>
          Reading your statement
        </Text>
        <Card style={{ width: '100%', marginTop: s(4), gap: s(3) }}>
          {STEPS.map((label, idx) => {
            const done = idx < processStep;
            const active = idx === processStep;
            return (
              <View key={label} style={st.stepRow}>
                <View
                  style={[
                    st.stepDot,
                    done && { backgroundColor: c.green, borderColor: c.green },
                    active && { backgroundColor: c.mint, borderColor: c.tealDeep },
                  ]}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', color: done ? '#fff' : c.ink }}>
                    {done ? '✓' : idx + 1}
                  </Text>
                </View>
                <Text style={[t.body, { color: active || done ? c.ink : c.muted, fontWeight: active ? '700' : '500' }]}>
                  {label}
                </Text>
              </View>
            );
          })}
        </Card>
      </View>
    );
  }

  if (stage === 'error') {
    return (
      <View style={st.container}>
        <Card style={{ alignItems: 'center', paddingVertical: s(6) }}>
          <Nemo mood="confused" size={126} reducedMotion={reducedMotion} />
          <Text style={[t.heading, { textAlign: 'center', marginTop: s(2) }]}>
            Couldn’t read that statement
          </Text>
          <Text style={[t.body, { textAlign: 'center', fontSize: 14, marginTop: s(1.5) }]}>
            {errorMsg}
          </Text>
          <PrimaryButton
            title="Enter details manually instead"
            onPress={onManualFallback}
            style={{ width: '100%', marginTop: s(5) }}
          />
          <SecondaryButton
            title="Try another PDF"
            onPress={() => setStage('pick')}
            style={{ width: '100%', marginTop: s(2.5) }}
          />
        </Card>
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <NemoBubble
        mood="happy"
        message={`Found ${rows.length} transactions!${
          reviewSummary.flagged > 0
            ? ` ${reviewSummary.flagged} row${reviewSummary.flagged === 1 ? '' : 's'} need a quick look.`
            : ' Tap any row to tweak or remove it.'
        }`}
        size={72}
      />

      <Card style={{ marginTop: s(3), marginBottom: s(3) }}>
        <View style={st.summaryRow}>
          <View>
            <Text style={t.caption}>Income found</Text>
            <Text style={[t.num, { fontSize: 20, color: c.green }]}>
              {formatMoney(reviewSummary.income)}
            </Text>
          </View>
          <View>
            <Text style={t.caption}>Expenses found</Text>
            <Text style={[t.num, { fontSize: 20, color: c.ink }]}>
              {formatMoney(reviewSummary.expenses)}
            </Text>
          </View>
        </View>
        {reviewSummary.topCats.length > 0 && (
          <View style={st.topCatWrap}>
            {reviewSummary.topCats.map(([cat, amt]) => (
              <View key={cat} style={st.topCatChip}>
                <Text style={st.topCatTxt}>
                  {cat}: {formatMoney(amt)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: s(2), paddingBottom: s(4) }}>
        {rows.map((item) => {
          const lowConf = item.confidence < 0.7;
          return (
            <Pressable
              key={item.id}
              onPress={() => {
                tapLight();
                setEditingRow(item);
              }}
              style={[st.txRow, lowConf && st.txRowWarn]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(1.5) }}>
                  <Text style={st.txDesc} numberOfLines={1}>
                    {item.description}
                  </Text>
                  {lowConf && (
                    <View style={st.flagBadge}>
                      <Text style={st.flagTxt}>Check</Text>
                    </View>
                  )}
                </View>
                <Text style={t.caption}>
                  {item.date} • {item.category}
                </Text>
              </View>
              <Text
                style={[
                  t.num,
                  { fontSize: 16, color: item.type === 'income' ? c.green : c.ink },
                ]}
              >
                {item.type === 'income' ? '+' : '-'}
                {formatMoney(item.amount)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={{ paddingTop: s(2), gap: s(2) }}>
        <PrimaryButton
          title={`Confirm & save ${rows.length} transactions`}
          onPress={confirmRows}
          loading={saving}
        />
      </View>

      <EditExtractedModal
        row={editingRow}
        onClose={() => setEditingRow(null)}
        onSave={(updated) => {
          setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
          setEditingRow(null);
        }}
        onDelete={(id) => {
          setRows((prev) => prev.filter((r) => r.id !== id));
          setEditingRow(null);
        }}
      />
    </View>
  );
}

function EditExtractedModal({
  row,
  onClose,
  onSave,
  onDelete,
}: {
  row: ExtractedTransaction | null;
  onClose: () => void;
  onSave: (r: ExtractedTransaction) => void;
  onDelete: (id: string) => void;
}) {
  const [desc, setDesc] = useState('');
  const [amt, setAmt] = useState('');
  const [cat, setCat] = useState('Other');
  const [type, setType] = useState<'income' | 'expense'>('expense');

  React.useEffect(() => {
    if (!row) return;
    setDesc(row.description);
    setAmt(String(row.amount));
    setCat(row.category);
    setType(row.type);
  }, [row]);

  if (!row) return null;

  return (
    <BottomSheet visible={Boolean(row)} title="Edit extracted row" onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: s(2), marginBottom: s(3) }}>
        <Chip label="Expense" selected={type === 'expense'} onPress={() => setType('expense')} />
        <Chip
          label="Income"
          selected={type === 'income'}
          onPress={() => {
            setType('income');
            setCat('Income');
          }}
        />
      </View>
      <Text style={st.lbl}>Description</Text>
      <TextInput value={desc} onChangeText={setDesc} style={st.input} />
      <Text style={st.lbl}>Amount (₹)</Text>
      <TextInput
        value={amt}
        onChangeText={setAmt}
        keyboardType="decimal-pad"
        style={st.input}
      />
      <Text style={st.lbl}>Category</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: s(1.5), marginBottom: s(4) }}>
        {CATEGORIES.map((category) => (
          <Chip
            key={category}
            label={category}
            selected={cat === category}
            onPress={() => setCat(category)}
          />
        ))}
      </View>
      <PrimaryButton
        title="Save row"
        onPress={() =>
          onSave({
            ...row,
            description: desc.trim() || cat,
            amount: Math.abs(parseFloat(amt) || row.amount),
            category: cat,
            type,
            confidence: 1,
          })
        }
      />
      <SecondaryButton
        title="Remove row"
        danger
        onPress={() => onDelete(row.id)}
        style={{ marginTop: s(2.5) }}
      />
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  container: { gap: s(4) },
  dropCard: { alignItems: 'center', paddingVertical: s(6) },
  pdfBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: c.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewMock: {
    height: 110,
    backgroundColor: c.mint,
    borderRadius: r.sm,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: c.tealDeep,
    alignItems: 'center',
    justifyContent: 'center',
    gap: s(1.5),
  },
  previewLabel: { fontSize: 13, fontWeight: '700', color: c.tealDeep },
  centerStage: { alignItems: 'center', paddingVertical: s(6) },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: s(3) },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  topCatWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: s(1.5), marginTop: s(3) },
  topCatChip: {
    backgroundColor: c.mint,
    paddingHorizontal: s(2.5),
    paddingVertical: s(1),
    borderRadius: r.pill,
  },
  topCatTxt: { fontSize: 12, fontWeight: '700', color: c.tealDeep },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: c.card,
    borderRadius: r.sm,
    borderWidth: 1,
    borderColor: c.line,
    padding: s(3.5),
    gap: s(3),
  },
  txRowWarn: {
    borderColor: c.amber,
    backgroundColor: c.amberSoft,
  },
  txDesc: { fontSize: 15, fontWeight: '700', color: c.ink, flexShrink: 1 },
  flagBadge: {
    backgroundColor: c.amber,
    paddingHorizontal: s(1.5),
    paddingVertical: 1,
    borderRadius: r.pill,
  },
  flagTxt: { color: '#fff', fontSize: 10, fontWeight: '800' },
  lbl: { fontSize: 13, fontWeight: '700', color: c.ink, marginBottom: s(1.5) },
  input: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.sm,
    paddingHorizontal: s(3.5),
    paddingVertical: s(2.5),
    fontSize: 16,
    color: c.ink,
    marginBottom: s(3),
  },
});
