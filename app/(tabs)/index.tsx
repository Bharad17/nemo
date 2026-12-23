import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Nemo } from '../../src/components/Nemo';
import { NemoBubble } from '../../src/components/NemoBubble';
import {
  AnimatedNumber,
  Card,
  EmptyState,
  ErrorState,
  EstimateChip,
  Screen,
  SkeletonCard,
} from '../../src/components/UI';
import { AddToGoalSheet, ExpenseSheet } from '../../src/components/MoneySheets';
import { CATEGORY_COLORS, c, formatMoney, r, s, t } from '../../src/theme';
import { tapLight } from '../../src/lib/haptics';
import { useAppStore } from '../../src/store/useAppStore';
import type { Goal, Transaction } from '../../src/lib/types';

export default function HomeScreen() {
  const router = useRouter();
  const loading = useAppStore((st) => st.loading);
  const error = useAppStore((st) => st.error);
  const profile = useAppStore((st) => st.profile);
  const incomeSources = useAppStore((st) => st.incomeSources);
  const transactions = useAppStore((st) => st.transactions);
  const budgets = useAppStore((st) => st.budgets);
  const goals = useAppStore((st) => st.goals);
  const debts = useAppStore((st) => st.debts);
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  const refreshAll = useAppStore((st) => st.refreshAll);
  const setPendingNemoPrompt = useAppStore((st) => st.setPendingNemoPrompt);
  const getSummary = useAppStore((st) => st.getSummary);

  const summary = useMemo(
    () => getSummary(),
    [profile, incomeSources, transactions, budgets, goals, debts]
  );

  const [refreshing, setRefreshing] = useState(false);
  const [txSheetOpen, setTxSheetOpen] = useState(false);
  const [txDefaultType, setTxDefaultType] = useState<'expense' | 'income'>('expense');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [addingGoal, setAddingGoal] = useState<Goal | null>(null);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refreshAll();
    } finally {
      setRefreshing(false);
    }
  };

  const recentTx = transactions.slice(0, 5);
  const topCats = summary.categoryBreakdown.slice(0, 5);
  const topBudgets = summary.budgetStatuses.slice(0, 4);
  const greetingName = profile?.name ? `, ${profile.name}` : '';
  const dailyMessage =
    summary.topInsight?.body ||
    'Add your income, an expense, or upload a statement so I can map out your month.';

  const askNemo = (prompt?: string) => {
    tapLight();
    if (prompt) setPendingNemoPrompt(prompt);
    router.push('/(tabs)/nemo');
  };

  return (
    <Screen>
      <ScrollView
        contentContainerStyle={st.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={c.tealDeep} />
        }
      >
        <View style={st.headerRow}>
          <View>
            <Text style={t.caption}>{summary.month}</Text>
            <Text style={t.title}>Hi{greetingName}</Text>
          </View>
          <Pressable
            onPress={() => {
              tapLight();
              router.push('/statement');
            }}
            style={st.uploadPill}
          >
            <Ionicons name="document-text-outline" size={16} color={c.tealDeep} />
            <Text style={st.uploadTxt}>Import PDF</Text>
          </Pressable>
        </View>

        {loading && transactions.length === 0 && incomeSources.length === 0 ? (
          <View style={{ gap: s(3), marginTop: s(3) }}>
            <SkeletonCard height={96} />
            <SkeletonCard height={170} />
            <SkeletonCard height={140} />
          </View>
        ) : error && transactions.length === 0 ? (
          <View style={{ marginTop: s(4) }}>
            <ErrorState message={error} onRetry={refreshAll} />
          </View>
        ) : (
          <Animated.View
            entering={reducedMotion ? undefined : FadeInDown.duration(400)}
            style={{ gap: s(4), marginTop: s(3) }}
          >
            {/* Nemo daily insight bubble */}
            <NemoBubble
              mood={summary.nemoMood}
              size={82}
              badge="Daily insight"
              message={dailyMessage}
              onPressBubble={() =>
                askNemo(summary.topInsight?.askPrompt || 'Give me a summary of my month.')
              }
            />

            {/* Balance Card */}
            <Card dashed={summary.leftIsEstimate}>
              <View style={st.rowBetween}>
                <Text style={t.caption}>Left this month</Text>
                {summary.leftIsEstimate && <EstimateChip />}
              </View>
              <AnimatedNumber
                value={summary.left}
                style={[
                  st.heroNum,
                  summary.left < 0 && { color: c.coral },
                ]}
              />
              <Text style={[t.caption, { marginTop: 2 }]}>
                Safe to spend today: {formatMoney(summary.safeToSpendDaily)}/day ({summary.daysLeftInMonth}d left)
              </Text>

              <View style={st.splitRow}>
                <View style={st.splitBox}>
                  <View style={st.rowBetween}>
                    <Text style={t.caption}>Income</Text>
                    {summary.incomeIsEstimate && <EstimateChip label="Est." />}
                  </View>
                  <AnimatedNumber value={summary.monthlyIncome} style={[st.subNum, { color: c.green }]} />
                </View>
                <View style={st.dividerV} />
                <View style={st.splitBox}>
                  <View style={st.rowBetween}>
                    <Text style={t.caption}>Expenses</Text>
                    {summary.expensesHaveEstimates && <EstimateChip label="Est." />}
                  </View>
                  <AnimatedNumber value={summary.totalExpenses} style={st.subNum} />
                </View>
              </View>
            </Card>

            {/* Quick actions */}
            <View style={st.quickRow}>
              <Pressable
                onPress={() => {
                  tapLight();
                  setEditingTx(null);
                  setTxDefaultType('expense');
                  setTxSheetOpen(true);
                }}
                style={st.quickBtn}
              >
                <View style={[st.quickIcon, { backgroundColor: c.coralSoft }]}>
                  <Ionicons name="remove-circle-outline" size={20} color={c.coral} />
                </View>
                <Text style={st.quickTxt}>Add expense</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  tapLight();
                  setEditingTx(null);
                  setTxDefaultType('income');
                  setTxSheetOpen(true);
                }}
                style={st.quickBtn}
              >
                <View style={[st.quickIcon, { backgroundColor: c.greenSoft }]}>
                  <Ionicons name="add-circle-outline" size={20} color={c.green} />
                </View>
                <Text style={st.quickTxt}>Add income</Text>
              </Pressable>

              <Pressable onPress={() => askNemo()} style={st.quickBtn}>
                <View style={[st.quickIcon, { backgroundColor: c.mint }]}>
                  <Ionicons name="chatbubble-ellipses-outline" size={20} color={c.tealDeep} />
                </View>
                <Text style={st.quickTxt}>Ask Nemo</Text>
              </Pressable>
            </View>

            {/* Spending by category */}
            <Card dashed={summary.expensesHaveEstimates}>
              <View style={st.rowBetween}>
                <Text style={t.heading}>Spending breakdown</Text>
                <Pressable onPress={() => router.push('/(tabs)/money?segment=expenses')}>
                  <Text style={st.link}>See all</Text>
                </Pressable>
              </View>
              {topCats.length === 0 ? (
                <Text style={[t.body, { fontSize: 14, marginTop: s(2) }]}>
                  No expenses logged yet this month. Tap “Add expense” above to start.
                </Text>
              ) : (
                <View style={{ gap: s(2.5), marginTop: s(3) }}>
                  {topCats.map((cat) => {
                    const color = CATEGORY_COLORS[cat.category] || c.tealDeep;
                    return (
                      <View key={cat.category} style={{ gap: 5 }}>
                        <View style={st.rowBetween}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2) }}>
                            <View style={[st.dot, { backgroundColor: color }]} />
                            <Text style={{ fontWeight: '600', color: c.ink }}>{cat.category}</Text>
                            {cat.isEstimate && <EstimateChip label="Est." />}
                          </View>
                          <Text style={[t.num, { fontSize: 14 }]}>
                            {formatMoney(cat.total)} ({cat.percentOfSpend}%)
                          </Text>
                        </View>
                        <View style={st.barTrack}>
                          <View
                            style={[
                              st.barFill,
                              {
                                width: `${Math.min(100, Math.max(4, cat.percentOfSpend))}%`,
                                backgroundColor: color,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </Card>

            {/* Budgets */}
            <Card>
              <View style={st.rowBetween}>
                <Text style={t.heading}>Budgets</Text>
                <Pressable onPress={() => router.push('/(tabs)/money?segment=budgets')}>
                  <Text style={st.link}>Manage</Text>
                </Pressable>
              </View>
              {topBudgets.length === 0 ? (
                <Text style={[t.body, { fontSize: 14, marginTop: s(2) }]}>
                  No monthly budgets set yet. Set an overall or category limit in Money.
                </Text>
              ) : (
                <View style={{ gap: s(2.5), marginTop: s(3) }}>
                  {topBudgets.map((b) => {
                    const warn = b.percentUsed >= 90;
                    return (
                      <View key={b.id} style={{ gap: 5 }}>
                        <View style={st.rowBetween}>
                          <Text style={{ fontWeight: '600', color: c.ink }}>
                            {b.category === 'overall' ? 'Overall monthly' : b.category}
                          </Text>
                          <Text style={[t.num, { fontSize: 13, color: warn ? c.coral : c.ink }]}>
                            {formatMoney(b.spent)} / {formatMoney(b.budget)}
                          </Text>
                        </View>
                        <View style={st.barTrack}>
                          <View
                            style={[
                              st.barFill,
                              {
                                width: `${Math.min(100, b.percentUsed)}%`,
                                backgroundColor: warn ? c.coral : c.tealDeep,
                              },
                            ]}
                          />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </Card>

            {/* Savings Goals with Nemo hugging Coin Jar */}
            <Card>
              <View style={st.rowBetween}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2.5) }}>
                  <Nemo mood="happy" prop="jar" size={62} reducedMotion={reducedMotion} />
                  <View>
                    <Text style={t.heading}>Savings goals</Text>
                    <Text style={t.caption}>
                      {goals.length === 0
                        ? 'Create a jar to watch it grow'
                        : `${goals.length} active jar${goals.length === 1 ? '' : 's'}`}
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => router.push('/(tabs)/money?segment=goals')}>
                  <Text style={st.link}>Manage</Text>
                </Pressable>
              </View>

              {goals.length > 0 && (
                <View style={{ gap: s(3), marginTop: s(3) }}>
                  {goals.slice(0, 3).map((g) => {
                    const pct = Math.min(100, Math.round((g.saved / g.target) * 100));
                    return (
                      <View key={g.id} style={st.goalRow}>
                        <View style={{ flex: 1, gap: 6 }}>
                          <View style={st.rowBetween}>
                            <Text style={{ fontWeight: '700', color: c.ink }}>{g.title}</Text>
                            <Text style={[t.num, { fontSize: 13 }]}>
                              {formatMoney(g.saved)} / {formatMoney(g.target)}
                            </Text>
                          </View>
                          <View style={st.barTrack}>
                            <View
                              style={[
                                st.barFill,
                                {
                                  width: `${pct}%`,
                                  backgroundColor: pct >= 100 ? c.green : c.tealDeep,
                                },
                              ]}
                            />
                          </View>
                        </View>
                        <Pressable
                          onPress={() => {
                            tapLight();
                            setAddingGoal(g);
                          }}
                          style={st.goalAddBtn}
                        >
                          <Text style={st.goalAddTxt}>+ Add</Text>
                        </Pressable>
                      </View>
                    );
                  })}
                </View>
              )}
            </Card>

            {/* Recent transactions */}
            {recentTx.length === 0 ? (
              <EmptyState
                title="No transactions yet"
                subtitle="Log your first expense or import a PDF bank statement to see activity here."
                actionLabel="Add expense"
                onAction={() => {
                  setEditingTx(null);
                  setTxDefaultType('expense');
                  setTxSheetOpen(true);
                }}
              />
            ) : (
              <Card>
                <View style={st.rowBetween}>
                  <Text style={t.heading}>Recent transactions</Text>
                  <Pressable onPress={() => router.push('/(tabs)/money?segment=expenses')}>
                    <Text style={st.link}>View all</Text>
                  </Pressable>
                </View>
                <View style={{ marginTop: s(2) }}>
                  {recentTx.map((tx, idx) => (
                    <Pressable
                      key={tx.id}
                      onPress={() => {
                        tapLight();
                        setEditingTx(tx);
                        setTxSheetOpen(true);
                      }}
                      style={[
                        st.txRow,
                        idx === recentTx.length - 1 && { borderBottomWidth: 0 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(1.5) }}>
                          <Text style={st.txTitle} numberOfLines={1}>
                            {tx.description}
                          </Text>
                          {tx.source === 'estimate' && <EstimateChip label="Est." />}
                        </View>
                        <Text style={t.caption}>
                          {tx.category} • {tx.date}
                        </Text>
                      </View>
                      <Text
                        style={[
                          t.num,
                          { fontSize: 15, color: tx.type === 'income' ? c.green : c.ink },
                        ]}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatMoney(tx.amount)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </Card>
            )}
          </Animated.View>
        )}
      </ScrollView>

      <ExpenseSheet
        visible={txSheetOpen}
        initial={editingTx}
        defaultType={txDefaultType}
        onClose={() => setTxSheetOpen(false)}
      />
      <AddToGoalSheet
        visible={Boolean(addingGoal)}
        goal={addingGoal}
        onClose={() => setAddingGoal(null)}
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  scroll: { padding: s(5), paddingBottom: s(10) },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  uploadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(1.5),
    backgroundColor: c.mint,
    paddingHorizontal: s(3),
    paddingVertical: s(2),
    borderRadius: r.pill,
  },
  uploadTxt: { fontSize: 13, fontWeight: '700', color: c.tealDeep },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  heroNum: { fontSize: 38, marginTop: s(1) },
  splitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: s(4),
    paddingTop: s(3.5),
    borderTopWidth: 1,
    borderTopColor: c.line,
  },
  splitBox: { flex: 1, gap: 4 },
  dividerV: { width: 1, height: 34, backgroundColor: c.line, marginHorizontal: s(3) },
  subNum: { fontSize: 19 },
  quickRow: { flexDirection: 'row', gap: s(2.5) },
  quickBtn: {
    flex: 1,
    backgroundColor: c.card,
    borderRadius: r.md,
    borderWidth: 1,
    borderColor: c.line,
    paddingVertical: s(3),
    alignItems: 'center',
    gap: s(1.5),
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickTxt: { fontSize: 13, fontWeight: '700', color: c.ink },
  link: { fontSize: 14, fontWeight: '700', color: c.tealDeep },
  dot: { width: 9, height: 9, borderRadius: 5 },
  barTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#F1ECE3',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 99 },
  goalRow: { flexDirection: 'row', alignItems: 'center', gap: s(3) },
  goalAddBtn: {
    backgroundColor: c.mint,
    paddingHorizontal: s(3),
    paddingVertical: s(2),
    borderRadius: r.pill,
  },
  goalAddTxt: { color: c.tealDeep, fontSize: 13, fontWeight: '700' },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: s(3),
    borderBottomWidth: 1,
    borderBottomColor: c.line,
    gap: s(3),
  },
  txTitle: { fontSize: 15, fontWeight: '600', color: c.ink, flexShrink: 1 },
});
