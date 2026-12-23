import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItemInfo,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Svg, { Circle } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { Nemo } from '../../src/components/Nemo';
import {
  Card,
  Chip,
  EmptyState,
  EstimateChip,
  PrimaryButton,
  Screen,
} from '../../src/components/UI';
import {
  AddToGoalSheet,
  BudgetSheet,
  ExpenseSheet,
  GoalSheet,
  IncomeSourceSheet,
} from '../../src/components/MoneySheets';
import {
  EXPENSE_CATEGORIES,
  c,
  formatMoney,
  getMonthKey,
  getPreviousMonthKey,
  r,
  s,
  t,
  toMonthly,
} from '../../src/theme';
import { tapLight } from '../../src/lib/haptics';
import { useAppStore } from '../../src/store/useAppStore';
import type { Budget, Goal, IncomeSource, Transaction } from '../../src/lib/types';

type Segment = 'income' | 'expenses' | 'budgets' | 'goals';
type Period = 'week' | 'month' | 'last_month';

function ProgressRing({ pct, color, size = 56 }: { pct: number; color: string; size?: number }) {
  const stroke = 6;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circ - (clamped / 100) * circ;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="#EFE8DD"
          strokeWidth={stroke}
          fill="none"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${circ} ${circ}`}
          strokeDashoffset={offset}
          strokeLinecap="round"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <Text style={[t.num, { position: 'absolute', fontSize: 12 }]}>{Math.round(pct)}%</Text>
    </View>
  );
}

export default function MoneyScreen() {
  const params = useLocalSearchParams<{ segment?: string; category?: string }>();
  const router = useRouter();

  const incomeSources = useAppStore((st) => st.incomeSources);
  const transactions = useAppStore((st) => st.transactions);
  const budgets = useAppStore((st) => st.budgets);
  const goals = useAppStore((st) => st.goals);
  const profile = useAppStore((st) => st.profile);
  const debts = useAppStore((st) => st.debts);
  const reducedMotion = useAppStore((st) => st.reducedMotion);
  const getSummary = useAppStore((st) => st.getSummary);

  const summary = useMemo(
    () => getSummary(),
    [profile, incomeSources, transactions, budgets, goals, debts]
  );

  const [segment, setSegment] = useState<Segment>('expenses');
  const [period, setPeriod] = useState<Period>('month');
  const [catFilter, setCatFilter] = useState<string>('All');

  const [incomeSheetOpen, setIncomeSheetOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<IncomeSource | null>(null);

  const [txSheetOpen, setTxSheetOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [budgetSheetOpen, setBudgetSheetOpen] = useState(false);
  const [editingBudget, setEditingBudget] = useState<Budget | null>(null);

  const [goalSheetOpen, setGoalSheetOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [addingGoal, setAddingGoal] = useState<Goal | null>(null);

  useEffect(() => {
    const seg = params.segment;
    if (seg === 'income' || seg === 'expenses' || seg === 'budgets' || seg === 'goals') {
      setSegment(seg);
    }
    if (params.category && params.category !== 'overall') {
      setCatFilter(params.category);
    }
  }, [params.segment, params.category]);

  const filteredExpenses = useMemo(() => {
    const curMonth = getMonthKey();
    const prevMonth = getPreviousMonthKey();
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    return transactions
      .filter((tx) => tx.type === 'expense')
      .filter((tx) => {
        if (period === 'week') return tx.date >= weekAgo;
        if (period === 'month') return tx.date.startsWith(curMonth);
        return tx.date.startsWith(prevMonth);
      })
      .filter((tx) => (catFilter === 'All' ? true : tx.category === catFilter));
  }, [transactions, period, catFilter]);

  const groupedExpenses = useMemo(() => {
    const map: Record<string, Transaction[]> = {};
    for (const tx of filteredExpenses) {
      map[tx.date] = map[tx.date] ?? [];
      map[tx.date].push(tx);
    }
    return Object.entries(map).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filteredExpenses]);

  const oneOffIncomeTx = useMemo(
    () => transactions.filter((tx) => tx.type === 'income'),
    [transactions]
  );

  const renderExpenseGroup = useCallback(
    ({ item: [date, list] }: ListRenderItemInfo<[string, Transaction[]]>) => (
      <View style={{ gap: s(1.5) }}>
        <Text style={st.dateHeader}>{date}</Text>
        <Card style={{ paddingVertical: s(2) }}>
          {list.map((tx, idx) => (
            <Pressable
              key={tx.id}
              onPress={() => {
                tapLight();
                setEditingTx(tx);
                setTxSheetOpen(true);
              }}
              style={[st.txItem, idx === list.length - 1 && { borderBottomWidth: 0 }]}
            >
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(1.5) }}>
                  <Text style={{ fontWeight: '700', color: c.ink, fontSize: 15 }}>
                    {tx.description}
                  </Text>
                  {tx.source === 'estimate' && <EstimateChip label="Est." />}
                </View>
                <Text style={t.caption}>
                  {tx.category} • {tx.source}
                </Text>
              </View>
              <Text style={[t.num, { fontSize: 16 }]}>-{formatMoney(tx.amount)}</Text>
            </Pressable>
          ))}
        </Card>
      </View>
    ),
    []
  );

  const expenseListHeader = useMemo(
    () => (
      <View style={{ gap: s(3), paddingBottom: s(3) }}>
        <View style={{ flexDirection: 'row', gap: s(2) }}>
          <Chip
            label="This week"
            selected={period === 'week'}
            onPress={() => setPeriod('week')}
          />
          <Chip
            label="This month"
            selected={period === 'month'}
            onPress={() => setPeriod('month')}
          />
          <Chip
            label="Last month"
            selected={period === 'last_month'}
            onPress={() => setPeriod('last_month')}
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: s(2) }}
        >
          <Chip
            label="All"
            selected={catFilter === 'All'}
            onPress={() => setCatFilter('All')}
          />
          {EXPENSE_CATEGORIES.map((cat) => (
            <Chip
              key={cat}
              label={cat}
              selected={catFilter === cat}
              onPress={() => setCatFilter(cat)}
            />
          ))}
        </ScrollView>

        <Pressable onPress={() => router.push('/statement')} style={st.importBanner}>
          <Ionicons name="document-text-outline" size={18} color={c.tealDeep} />
          <Text style={{ color: c.tealDeep, fontWeight: '700', fontSize: 14 }}>
            Import transactions from a PDF statement
          </Text>
        </Pressable>
      </View>
    ),
    [period, catFilter, router]
  );

  return (
    <Screen>
      <View style={st.header}>
        <Text style={t.title}>Money</Text>
        <Pressable
          onPress={() => {
            tapLight();
            if (segment === 'income') {
              setEditingIncome(null);
              setIncomeSheetOpen(true);
            } else if (segment === 'expenses') {
              setEditingTx(null);
              setTxSheetOpen(true);
            } else if (segment === 'budgets') {
              setEditingBudget(null);
              setBudgetSheetOpen(true);
            } else {
              setEditingGoal(null);
              setGoalSheetOpen(true);
            }
          }}
          style={st.addBtn}
        >
          <Ionicons name="add" size={18} color="#fff" />
          <Text style={st.addTxt}>Add</Text>
        </Pressable>
      </View>

      {/* 4 Segments */}
      <View style={st.segWrap}>
        {(['income', 'expenses', 'budgets', 'goals'] as Segment[]).map((seg) => {
          const active = segment === seg;
          return (
            <Pressable
              key={seg}
              onPress={() => {
                tapLight();
                setSegment(seg);
              }}
              style={[st.segPill, active && st.segPillActive]}
            >
              <Text style={[st.segTxt, active && st.segTxtActive]}>
                {seg[0].toUpperCase() + seg.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {segment === 'expenses' ? (
        <FlatList
          style={{ flex: 1 }}
          data={groupedExpenses}
          keyExtractor={([date]) => date}
          renderItem={renderExpenseGroup}
          ListHeaderComponent={expenseListHeader}
          ListEmptyComponent={
            <EmptyState
              title="No expenses for this filter"
              subtitle="Try switching the time period or add an expense."
              actionLabel="Add expense"
              onAction={() => {
                setEditingTx(null);
                setTxSheetOpen(true);
              }}
            />
          }
          contentContainerStyle={st.scroll}
          showsVerticalScrollIndicator={false}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={5}
          removeClippedSubviews
        />
      ) : (
      <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>
        {/* INCOME SEGMENT */}
        {segment === 'income' && (
          <View style={{ gap: s(3) }}>
            <Card dashed={summary.incomeIsEstimate}>
              <View style={st.rowBetween}>
                <Text style={t.caption}>Estimated monthly income</Text>
                {summary.incomeIsEstimate && <EstimateChip />}
              </View>
              <Text style={[t.num, { fontSize: 30, color: c.green, marginTop: 4 }]}>
                {formatMoney(summary.monthlyIncome)}
              </Text>
            </Card>

            {incomeSources.length === 0 && oneOffIncomeTx.length === 0 ? (
              <EmptyState
                title="No income sources yet"
                subtitle="Add your paycheck or side income so Nemo can calculate what is safe to spend."
                actionLabel="Add income source"
                onAction={() => {
                  setEditingIncome(null);
                  setIncomeSheetOpen(true);
                }}
              />
            ) : (
              <>
                {incomeSources.map((src) => (
                  <Pressable
                    key={src.id}
                    onPress={() => {
                      tapLight();
                      setEditingIncome(src);
                      setIncomeSheetOpen(true);
                    }}
                  >
                    <Card dashed={src.is_estimate !== false}>
                      <View style={st.rowBetween}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2) }}>
                            <Text style={t.heading}>{src.source}</Text>
                            {src.is_estimate !== false && <EstimateChip label="Est." />}
                          </View>
                          <Text style={t.caption}>
                            {formatMoney(src.amount)} • {src.frequency.replace('_', ' ')}
                          </Text>
                        </View>
                        <Text style={[t.num, { fontSize: 18, color: c.green }]}>
                          {formatMoney(toMonthly(src.amount, src.frequency))}/mo
                        </Text>
                      </View>
                    </Card>
                  </Pressable>
                ))}

                {oneOffIncomeTx.map((tx) => (
                  <Pressable
                    key={tx.id}
                    onPress={() => {
                      tapLight();
                      setEditingTx(tx);
                      setTxSheetOpen(true);
                    }}
                  >
                    <Card>
                      <View style={st.rowBetween}>
                        <View>
                          <Text style={t.heading}>{tx.description}</Text>
                          <Text style={t.caption}>
                            {tx.date} • {tx.source}
                          </Text>
                        </View>
                        <Text style={[t.num, { fontSize: 18, color: c.green }]}>
                          +{formatMoney(tx.amount)}
                        </Text>
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </>
            )}
          </View>
        )}

        {/* BUDGETS SEGMENT */}
        {segment === 'budgets' && (
          <View style={{ gap: s(3) }}>
            {summary.budgetStatuses.length === 0 ? (
              <EmptyState
                title="No budgets set yet"
                subtitle="Set an overall monthly limit or category budgets so Nemo can alert you before overspending."
                actionLabel="Set monthly budget"
                onAction={() => {
                  setEditingBudget(null);
                  setBudgetSheetOpen(true);
                }}
              />
            ) : (
              summary.budgetStatuses.map((b) => {
                const rawBudget = budgets.find((x) => x.id === b.id) || null;
                const warn = b.percentUsed >= 90;
                const over = b.spent > b.budget;
                return (
                  <Pressable
                    key={b.id}
                    onPress={() => {
                      tapLight();
                      setEditingBudget(rawBudget);
                      setBudgetSheetOpen(true);
                    }}
                  >
                    <Card dashed={b.isEstimate}>
                      <View style={st.rowBetween}>
                        <View>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2) }}>
                            <Text style={t.heading}>
                              {b.category === 'overall' ? 'Overall monthly' : b.category}
                            </Text>
                            {b.isEstimate && <EstimateChip label="Est." />}
                          </View>
                          <Text style={t.caption}>
                            {over
                              ? `Over by ${formatMoney(b.spent - b.budget)}`
                              : `${formatMoney(b.remaining)} left of ${formatMoney(b.budget)}`}
                          </Text>
                        </View>
                        <Text style={[t.num, { fontSize: 17, color: warn ? c.coral : c.ink }]}>
                          {b.percentUsed}%
                        </Text>
                      </View>
                      <View style={[st.barTrack, { marginTop: s(2.5) }]}>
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
                    </Card>
                  </Pressable>
                );
              })
            )}
          </View>
        )}

        {/* GOALS SEGMENT */}
        {segment === 'goals' && (
          <View style={{ gap: s(3) }}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: s(3) }}>
              <Nemo mood="happy" prop="jar" size={76} reducedMotion={reducedMotion} />
              <View style={{ flex: 1 }}>
                <Text style={t.heading}>Coin jars</Text>
                <Text style={[t.caption, { marginTop: 2 }]}>
                  Tap “+ Add money” anytime you put cash aside. Hit 100% for a celebration!
                </Text>
              </View>
            </Card>

            {goals.length === 0 ? (
              <EmptyState
                title="No savings goals yet"
                subtitle="Create a goal for an emergency fund, trip, or big purchase."
                actionLabel="Create goal"
                onAction={() => {
                  setEditingGoal(null);
                  setGoalSheetOpen(true);
                }}
              />
            ) : (
              goals.map((g) => {
                const pct = g.target > 0 ? Math.min(100, Math.round((g.saved / g.target) * 100)) : 0;
                return (
                  <Card key={g.id}>
                    <View style={st.rowBetween}>
                      <Pressable
                        onPress={() => {
                          tapLight();
                          setEditingGoal(g);
                          setGoalSheetOpen(true);
                        }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: s(3), flex: 1 }}
                      >
                        <ProgressRing
                          pct={pct}
                          color={pct >= 100 ? c.green : c.tealDeep}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={t.heading}>{g.title}</Text>
                          <Text style={t.caption}>
                            {formatMoney(g.saved)} of {formatMoney(g.target)}
                            {g.deadline ? ` • by ${g.deadline}` : ''}
                          </Text>
                        </View>
                      </Pressable>
                      <PrimaryButton
                        title="+ Add"
                        onPress={() => setAddingGoal(g)}
                        style={{ paddingVertical: s(2), paddingHorizontal: s(3.5) }}
                      />
                    </View>
                  </Card>
                );
              })
            )}
          </View>
        )}
      </ScrollView>
      )}

      <IncomeSourceSheet
        visible={incomeSheetOpen}
        initial={editingIncome}
        onClose={() => setIncomeSheetOpen(false)}
      />
      <ExpenseSheet
        visible={txSheetOpen}
        initial={editingTx}
        defaultType={segment === 'income' ? 'income' : 'expense'}
        onClose={() => setTxSheetOpen(false)}
      />
      <BudgetSheet
        visible={budgetSheetOpen}
        initial={editingBudget}
        onClose={() => setBudgetSheetOpen(false)}
      />
      <GoalSheet
        visible={goalSheetOpen}
        initial={editingGoal}
        onClose={() => setGoalSheetOpen(false)}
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: s(5),
    paddingTop: s(2),
    paddingBottom: s(3),
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: c.tealDeep,
    paddingHorizontal: s(3.5),
    paddingVertical: s(2),
    borderRadius: r.pill,
  },
  addTxt: { color: '#fff', fontWeight: '700', fontSize: 14 },
  segWrap: {
    flexDirection: 'row',
    marginHorizontal: s(5),
    backgroundColor: c.card,
    borderRadius: r.pill,
    borderWidth: 1,
    borderColor: c.line,
    padding: 4,
    marginBottom: s(3),
  },
  segPill: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: s(2),
    borderRadius: r.pill,
  },
  segPillActive: {
    backgroundColor: c.mint,
  },
  segTxt: { fontSize: 13, fontWeight: '600', color: c.muted },
  segTxtActive: { color: c.tealDeep, fontWeight: '700' },
  scroll: { paddingHorizontal: s(5), paddingBottom: s(10) },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  importBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: s(2),
    backgroundColor: c.mint,
    borderRadius: r.sm,
    padding: s(3),
    borderWidth: 1,
    borderColor: c.tealDeep,
    borderStyle: 'dashed',
  },
  dateHeader: {
    fontSize: 12,
    fontWeight: '700',
    color: c.muted,
    marginTop: s(1),
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: s(2.5),
    borderBottomWidth: 1,
    borderBottomColor: c.line,
  },
  barTrack: {
    height: 8,
    borderRadius: 99,
    backgroundColor: '#F1ECE3',
    overflow: 'hidden',
  },
  barFill: { height: '100%', borderRadius: 99 },
});
