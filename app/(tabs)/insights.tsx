import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { NemoBubble } from '../../src/components/NemoBubble';
import {
  Card,
  EmptyState,
  EstimateChip,
  Screen,
  SecondaryButton,
} from '../../src/components/UI';
import { c, formatMoney, r, s, t } from '../../src/theme';
import { buildFinancePayload } from '../../src/lib/finance';
import { fetchPolishedInsights } from '../../src/lib/api';
import { tapLight } from '../../src/lib/haptics';
import { useAppStore } from '../../src/store/useAppStore';
import type { Insight } from '../../src/lib/types';

const SEV_COLORS: Record<Insight['severity'], { bg: string; text: string; label: string }> = {
  alert: { bg: c.coralSoft, text: c.coral, label: 'Attention' },
  warn: { bg: c.amberSoft, text: c.amber, label: 'Heads up' },
  good: { bg: c.greenSoft, text: c.green, label: 'Healthy' },
  tip: { bg: c.mint, text: c.tealDeep, label: 'Idea' },
  info: { bg: '#F3EFE8', text: c.ink, label: 'Summary' },
};

export default function InsightsScreen() {
  const router = useRouter();
  const profile = useAppStore((st) => st.profile);
  const incomeSources = useAppStore((st) => st.incomeSources);
  const transactions = useAppStore((st) => st.transactions);
  const budgets = useAppStore((st) => st.budgets);
  const goals = useAppStore((st) => st.goals);
  const debts = useAppStore((st) => st.debts);
  const getSummary = useAppStore((st) => st.getSummary);
  const setPendingNemoPrompt = useAppStore((st) => st.setPendingNemoPrompt);

  const summary = useMemo(
    () => getSummary(),
    [profile, incomeSources, transactions, budgets, goals, debts]
  );

  const [polishedList, setPolishedList] = useState<Insight[] | null>(null);
  const [polishing, setPolishing] = useState(false);

  const displayInsights = polishedList ?? summary.insights;

  const polishWithNemo = async () => {
    setPolishing(true);
    try {
      const payload = buildFinancePayload({
        profile,
        incomeSources,
        transactions,
        budgets,
        goals,
        debts,
      });
      const res = await fetchPolishedInsights(payload, true);
      if (Array.isArray(res.insights) && res.insights.length > 0) {
        setPolishedList(res.insights);
      }
    } catch {
      // Keep deterministic insights
    } finally {
      setPolishing(false);
    }
  };

  const askAbout = (prompt: string) => {
    tapLight();
    setPendingNemoPrompt(prompt);
    router.push('/(tabs)/nemo');
  };

  const monthDiff = summary.totalExpenses - summary.prevExpenses;

  return (
    <Screen>
      <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>
        <View style={st.header}>
          <Text style={t.title}>Insights</Text>
          {summary.insights.length > 0 && (
            <Pressable onPress={polishWithNemo} style={st.polishBtn}>
              <Text style={st.polishTxt}>
                {polishing ? 'Polishing…' : 'Polish wording'}
              </Text>
            </Pressable>
          )}
        </View>

        <NemoBubble
          mood={summary.nemoMood}
          size={82}
          message={
            summary.topInsight
              ? summary.topInsight.body
              : 'Add income or expenses and I will spot your biggest patterns automatically.'
          }
        />

        {/* Safe to spend & month comparison */}
        <View style={st.gridRow}>
          <Card dashed={summary.leftIsEstimate} style={{ flex: 1 }}>
            <View style={st.rowBetween}>
              <Text style={t.caption}>Safe to spend</Text>
              {summary.leftIsEstimate && <EstimateChip label="Est." />}
            </View>
            <Text
              style={[
                t.num,
                { fontSize: 22, marginTop: 4, color: summary.safeToSpendTotal < 0 ? c.coral : c.ink },
              ]}
            >
              {formatMoney(summary.safeToSpendTotal)}
            </Text>
            <Text style={t.caption}>
              {formatMoney(summary.safeToSpendDaily)}/day • {summary.daysLeftInMonth}d left
            </Text>
          </Card>

          <Card style={{ flex: 1 }}>
            <Text style={t.caption}>vs. {summary.prevMonth}</Text>
            <Text style={[t.num, { fontSize: 22, marginTop: 4 }]}>
              {summary.prevExpenses > 0 ? formatMoney(monthDiff, { signed: true }) : '—'}
            </Text>
            <Text style={t.caption}>
              {summary.prevExpenses > 0
                ? monthDiff > 0
                  ? 'More than last month'
                  : 'Less than last month'
                : 'No last-month data'}
            </Text>
          </Card>
        </View>

        {displayInsights.length === 0 ? (
          <EmptyState
            title="No insights yet"
            subtitle="Once you log expenses, set budgets, or import a statement, Nemo highlights key patterns here."
            actionLabel="Go to Money"
            onAction={() => router.push('/(tabs)/money')}
          />
        ) : (
          <View style={{ gap: s(3) }}>
            {displayInsights.map((ins) => {
              const badge = SEV_COLORS[ins.severity];
              return (
                <Card key={ins.id} dashed={ins.isEstimate}>
                  <View style={st.rowBetween}>
                    <View style={[st.sevBadge, { backgroundColor: badge.bg }]}>
                      <Text style={[st.sevTxt, { color: badge.text }]}>{badge.label}</Text>
                    </View>
                    {ins.isEstimate && <EstimateChip />}
                  </View>
                  <Text style={[t.heading, { marginTop: s(2) }]}>{ins.title}</Text>
                  <Text style={[t.body, { fontSize: 14, marginTop: s(1) }]}>{ins.body}</Text>
                  <SecondaryButton
                    title="Ask Nemo about this"
                    onPress={() => askAbout(ins.askPrompt)}
                    style={{ marginTop: s(3) }}
                  />
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const st = StyleSheet.create({
  scroll: { padding: s(5), paddingBottom: s(10), gap: s(4) },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  polishBtn: {
    backgroundColor: c.mint,
    paddingHorizontal: s(3),
    paddingVertical: s(1.5),
    borderRadius: r.pill,
  },
  polishTxt: { color: c.tealDeep, fontSize: 13, fontWeight: '700' },
  gridRow: { flexDirection: 'row', gap: s(2.5) },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sevBadge: { paddingHorizontal: s(2.5), paddingVertical: 3, borderRadius: r.pill },
  sevTxt: { fontSize: 11, fontWeight: '800' },
});
