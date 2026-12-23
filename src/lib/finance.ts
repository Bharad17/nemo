import { formatMoney, getMonthKey, getPreviousMonthKey, toMonthly } from '../theme';
import type { Budget, Debt, Goal, IncomeSource, Insight, Mood, Profile, Transaction } from './types';

export interface FinanceState {
  profile: Profile | null;
  incomeSources: IncomeSource[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  debts: Debt[];
}

export interface CategorySpend {
  category: string;
  total: number;
  percentOfSpend: number;
  isEstimate: boolean;
}

export interface BudgetStatus {
  id: string;
  category: string;
  month: string;
  budget: number;
  spent: number;
  remaining: number;
  percentUsed: number;
  isEstimate: boolean;
}

export interface DashboardSummary {
  month: string;
  prevMonth: string;
  monthlyIncome: number;
  totalExpenses: number;
  prevExpenses: number;
  left: number;
  safeToSpendTotal: number;
  safeToSpendDaily: number;
  daysLeftInMonth: number;
  incomeIsEstimate: boolean;
  expensesHaveEstimates: boolean;
  leftIsEstimate: boolean;
  categoryBreakdown: CategorySpend[];
  budgetStatuses: BudgetStatus[];
  subscriptionsCount: number;
  subscriptionsTotal: number;
  monthlyDebtPayments: number;
  insights: Insight[];
  topInsight: Insight | null;
  nemoMood: Mood;
}

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function computeDashboardSummary(state: FinanceState): DashboardSummary {
  const now = new Date();
  const month = getMonthKey(now);
  const prevMonth = getPreviousMonthKey(now);

  const allTx = state.transactions ?? [];
  const curMonthTx = allTx.filter((x) => x.date?.startsWith(month));
  const prevMonthTx = allTx.filter((x) => x.date?.startsWith(prevMonth));
  const activeTx = curMonthTx.length > 0 ? curMonthTx : allTx;

  const exp = activeTx.filter((x) => x.type === 'expense');
  const incTx = activeTx.filter((x) => x.type === 'income');

  const recurringIncome = (state.incomeSources ?? []).reduce(
    (acc, src) => acc + toMonthly(src.amount, src.frequency),
    0
  );
  const txIncome = incTx.reduce((acc, x) => acc + (Number(x.amount) || 0), 0);
  const monthlyIncome = r2(recurringIncome + txIncome);
  const totalExpenses = r2(exp.reduce((acc, x) => acc + (Number(x.amount) || 0), 0));
  const prevExpenses = r2(
    prevMonthTx.filter((x) => x.type === 'expense').reduce((acc, x) => acc + (Number(x.amount) || 0), 0)
  );
  const left = r2(monthlyIncome - totalExpenses);

  const incomeIsEstimate =
    (state.incomeSources ?? []).some((s) => s.is_estimate !== false) && txIncome === 0;
  const expensesHaveEstimates = exp.some((x) => x.source === 'estimate');
  const leftIsEstimate = incomeIsEstimate || expensesHaveEstimates;

  const byCat: Record<string, number> = {};
  const estCat: Record<string, boolean> = {};
  for (const x of exp) {
    const cat = x.category || 'Other';
    byCat[cat] = (byCat[cat] ?? 0) + (Number(x.amount) || 0);
    if (x.source === 'estimate') estCat[cat] = true;
  }

  const categoryBreakdown: CategorySpend[] = Object.entries(byCat)
    .sort((a, b) => b[1] - a[1])
    .map(([category, total]) => ({
      category,
      total: r2(total),
      percentOfSpend: totalExpenses > 0 ? Math.round((total / totalExpenses) * 100) : 0,
      isEstimate: Boolean(estCat[category]),
    }));

  const curBudgets = (state.budgets ?? []).filter((b) => !b.month || b.month === month);
  const budgetStatuses: BudgetStatus[] = curBudgets.map((b) => {
    const spent = b.category === 'overall' ? totalExpenses : (byCat[b.category] ?? 0);
    const amount = r2(b.amount);
    return {
      id: b.id,
      category: b.category,
      month: b.month || month,
      budget: amount,
      spent: r2(spent),
      remaining: r2(amount - spent),
      percentUsed: amount > 0 ? Math.round((spent / amount) * 100) : 0,
      isEstimate: b.category === 'overall' ? expensesHaveEstimates : Boolean(estCat[b.category]),
    };
  });

  const subs = exp.filter((x) => x.category === 'Subscriptions');
  const subscriptionsCount = subs.length;
  const subscriptionsTotal = r2(subs.reduce((a, x) => a + (Number(x.amount) || 0), 0));

  const monthlyDebtPayments = r2(
    (state.debts ?? []).reduce((a, d) => a + (Number(d.monthly_payment) || 0), 0)
  );
  const otherCommitments = Number(state.profile?.other_commitments) || 0;
  const goalMonthlyTarget = (state.goals ?? []).reduce((a, g) => {
    const rem = Math.max(0, (Number(g.target) || 0) - (Number(g.saved) || 0));
    if (!g.deadline || rem <= 0) return a;
    const ms = new Date(g.deadline).getTime() - now.getTime();
    const monthsLeft = Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24 * 30)));
    return a + rem / monthsLeft;
  }, 0);

  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeftInMonth = Math.max(1, daysInMonth - now.getDate() + 1);
  const safeToSpendTotal = r2(
    monthlyIncome - totalExpenses - monthlyDebtPayments - otherCommitments - goalMonthlyTarget
  );
  const safeToSpendDaily = r2(safeToSpendTotal / daysLeftInMonth);

  // ---- Insights rules (deterministic, exact numbers) ----
  const insights: Insight[] = [];

  if (monthlyIncome > 0 && totalExpenses > monthlyIncome) {
    const shortfall = totalExpenses - monthlyIncome;
    insights.push({
      id: 'overspend-income',
      severity: 'alert',
      title: 'Spending exceeds income',
      body: `Expenses (${formatMoney(totalExpenses)}) exceed monthly income (${formatMoney(monthlyIncome)}) by ${formatMoney(shortfall)}.`,
      isEstimate: leftIsEstimate,
      askPrompt: 'Why am I spending more than I earn and how can I adjust?',
    });
  }

  for (const b of budgetStatuses) {
    if (b.budget <= 0) continue;
    const label = b.category === 'overall' ? 'Overall budget' : b.category;
    if (b.spent > b.budget) {
      insights.push({
        id: `over-budget-${b.category}`,
        severity: 'alert',
        title: `${label} is over budget`,
        body: `${label} is over its ${formatMoney(b.budget)} budget by ${formatMoney(b.spent - b.budget)}.`,
        isEstimate: b.isEstimate,
        askPrompt: `How can I get ${b.category} back within my budget?`,
      });
    } else if (b.percentUsed >= 90) {
      insights.push({
        id: `near-budget-${b.category}`,
        severity: 'warn',
        title: `${label} is at ${b.percentUsed}%`,
        body: `Only ${formatMoney(b.remaining)} left in your ${label.toLowerCase()} budget this month.`,
        isEstimate: b.isEstimate,
        askPrompt: `How much room is left in my ${b.category} budget?`,
      });
    }
  }

  if (categoryBreakdown.length > 0 && categoryBreakdown[0].total > 0) {
    const top = categoryBreakdown[0];
    const pctIncome = monthlyIncome > 0 ? Math.round((top.total / monthlyIncome) * 100) : null;
    const pctTxt =
      pctIncome !== null ? `${pctIncome}% of monthly income` : `${top.percentOfSpend}% of total spending`;
    insights.push({
      id: 'largest-category',
      severity: 'info',
      title: `Largest expense: ${top.category}`,
      body: `${top.category} is ${formatMoney(top.total)} (${pctTxt}).`,
      isEstimate: top.isEstimate || incomeIsEstimate,
      askPrompt: `Break down my ${top.category} spending.`,
    });
  }

  if (subscriptionsCount > 0 && subscriptionsTotal > 0) {
    insights.push({
      id: 'subscriptions',
      severity: 'info',
      title: `${subscriptionsCount} subscription${subscriptionsCount === 1 ? '' : 's'}`,
      body: `${subscriptionsCount} recurring subscription${subscriptionsCount === 1 ? '' : 's'} total ${formatMoney(subscriptionsTotal)}/month.`,
      isEstimate: subs.some((s) => s.source === 'estimate'),
      askPrompt: 'How much do I spend on subscriptions?',
    });
  }

  if (monthlyIncome > 0 && left >= 0) {
    insights.push({
      id: 'money-left',
      severity: 'good',
      title: `${formatMoney(left)} left this month`,
      body: `After ${formatMoney(totalExpenses)} in recorded expenses, you have ${formatMoney(left)} remaining.`,
      isEstimate: leftIsEstimate,
      askPrompt: 'How much should I save from my paycheck this month?',
    });
  }

  const discretionary = categoryBreakdown.find((c) =>
    ['Shopping', 'Entertainment', 'Subscriptions'].includes(c.category)
  );
  if (discretionary && discretionary.total >= 40) {
    const save15 = Math.round(discretionary.total * 0.15);
    if (save15 >= 5) {
      insights.push({
        id: 'trim-discretionary',
        severity: 'tip',
        title: `Possible ${formatMoney(save15)}/mo savings`,
        body: `Trimming ${discretionary.category} (${formatMoney(discretionary.total)}) by 15% could save ${formatMoney(save15)} each month.`,
        isEstimate: discretionary.isEstimate,
        askPrompt: `How can I cut ${discretionary.category} expenses without feeling restricted?`,
      });
    }
  }

  const hasAlert = insights.some((i) => i.severity === 'alert');
  const hasWarn = insights.some((i) => i.severity === 'warn');
  const nemoMood: Mood = hasAlert
    ? 'concerned'
    : hasWarn
    ? 'curious'
    : insights.length > 0
    ? 'happy'
    : 'sleepy';

  return {
    month,
    prevMonth,
    monthlyIncome,
    totalExpenses,
    prevExpenses,
    left,
    safeToSpendTotal,
    safeToSpendDaily,
    daysLeftInMonth,
    incomeIsEstimate,
    expensesHaveEstimates,
    leftIsEstimate,
    categoryBreakdown,
    budgetStatuses,
    subscriptionsCount,
    subscriptionsTotal,
    monthlyDebtPayments,
    insights,
    topInsight: insights[0] ?? null,
    nemoMood,
  };
}

export function buildFinancePayload(state: FinanceState) {
  return {
    profile: state.profile ?? {},
    income: state.incomeSources ?? [],
    transactions: state.transactions ?? [],
    budgets: state.budgets ?? [],
    goals: state.goals ?? [],
    debts: state.debts ?? [],
  };
}
