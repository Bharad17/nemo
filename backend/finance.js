const FREQUENCY_MULTIPLIERS = {
  weekly: 52 / 12,
  biweekly: 26 / 12,
  twice_monthly: 2,
  monthly: 1,
  yearly: 1 / 12,
};

export function toMonthly(amount, freq) {
  return (Number(amount) || 0) * (FREQUENCY_MULTIPLIERS[freq] ?? 1);
}

export function getMonthKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthKey(date = new Date()) {
  const prev = new Date(date.getFullYear(), date.getMonth() - 1, 1);
  return getMonthKey(prev);
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function monthTransactions(txs, monthKey) {
  return txs.filter((x) => typeof x.date === 'string' && x.date.startsWith(monthKey));
}

export function computeFinanceContext(finance = {}) {
  const now = new Date();
  const curMonth = getMonthKey(now);
  const prevMonth = getPreviousMonthKey(now);

  const tx = Array.isArray(finance.transactions) ? finance.transactions : [];
  const incomeSources = Array.isArray(finance.income) ? finance.income : [];
  const budgets = Array.isArray(finance.budgets) ? finance.budgets : [];
  const goals = Array.isArray(finance.goals) ? finance.goals : [];
  const debts = Array.isArray(finance.debts) ? finance.debts : [];
  const profile = finance.profile ?? {};

  const curTx = monthTransactions(tx, curMonth);
  const activeTx = curTx.length > 0 ? curTx : tx;
  const exp = activeTx.filter((x) => x.type === 'expense');
  const incTx = activeTx.filter((x) => x.type === 'income');

  const recurringIncome = incomeSources.reduce((a, i) => a + toMonthly(i.amount, i.frequency), 0);
  const txIncome = incTx.reduce((a, x) => a + (Number(x.amount) || 0), 0);
  const monthlyIncome = round2(recurringIncome + txIncome);
  const totalExpenses = round2(exp.reduce((a, x) => a + (Number(x.amount) || 0), 0));

  const hasEstimatedIncome =
    incomeSources.some((i) => i.is_estimate !== false) && txIncome === 0;
  const hasEstimatedExpenses = exp.some((x) => x.source === 'estimate');

  return {
    curMonth,
    prevMonth,
    tx,
    curTx,
    activeTx,
    exp,
    incTx,
    incomeSources,
    budgets,
    goals,
    debts,
    profile,
    monthlyIncome,
    totalExpenses,
    left: round2(monthlyIncome - totalExpenses),
    hasEstimatedIncome,
    hasEstimatedExpenses,
  };
}

export function runTool(name, _input, finance = {}) {
  const ctx = computeFinanceContext(finance);

  if (name === 'get_summary') {
    return {
      month: ctx.curMonth,
      monthly_income: ctx.monthlyIncome,
      total_expenses: ctx.totalExpenses,
      left: ctx.left,
      savings: round2(ctx.profile.savings ?? 0),
      income_is_estimate: ctx.hasEstimatedIncome,
      expenses_include_estimates: ctx.hasEstimatedExpenses,
    };
  }

  if (name === 'spend_by_category') {
    const map = {};
    const estMap = {};
    for (const x of ctx.exp) {
      const cat = x.category || 'Other';
      map[cat] = (map[cat] ?? 0) + (Number(x.amount) || 0);
      if (x.source === 'estimate') estMap[cat] = true;
    }
    return Object.entries(map)
      .sort((a, b) => b[1] - a[1])
      .map(([category, total]) => ({
        category,
        total: round2(total),
        percent_of_spend: ctx.totalExpenses > 0 ? Math.round((total / ctx.totalExpenses) * 100) : 0,
        is_estimate: Boolean(estMap[category]),
      }));
  }

  if (name === 'list_subscriptions') {
    const subs = ctx.exp.filter((x) => x.category === 'Subscriptions');
    return {
      count: subs.length,
      items: subs.map((s) => ({
        description: s.description,
        amount: round2(s.amount),
        date: s.date,
        is_estimate: s.source === 'estimate',
      })),
      total: round2(subs.reduce((a, s) => a + (Number(s.amount) || 0), 0)),
    };
  }

  if (name === 'get_budgets') {
    const curBudgets = ctx.budgets.filter((b) => !b.month || b.month === ctx.curMonth);
    const byCat = {};
    for (const x of ctx.exp) {
      const cat = x.category || 'Other';
      byCat[cat] = (byCat[cat] ?? 0) + (Number(x.amount) || 0);
    }
    return curBudgets.map((b) => {
      const spent = b.category === 'overall' ? ctx.totalExpenses : (byCat[b.category] ?? 0);
      const amount = round2(b.amount);
      return {
        category: b.category,
        month: b.month || ctx.curMonth,
        budget: amount,
        spent: round2(spent),
        remaining: round2(amount - spent),
        percent_used: amount > 0 ? Math.round((spent / amount) * 100) : 0,
      };
    });
  }

  if (name === 'get_goals') {
    return ctx.goals.map((g) => {
      const target = round2(g.target);
      const saved = round2(g.saved);
      return {
        title: g.title,
        target,
        saved,
        remaining: round2(Math.max(0, target - saved)),
        percent: target > 0 ? Math.min(100, Math.round((saved / target) * 100)) : 0,
        deadline: g.deadline || null,
      };
    });
  }

  if (name === 'get_commitments') {
    const debtItems = ctx.debts.map((d) => ({
      name: d.name,
      balance: round2(d.balance),
      monthly_payment: round2(d.monthly_payment),
    }));
    const debtTotal = round2(debtItems.reduce((a, d) => a + d.monthly_payment, 0));
    const subs = ctx.exp.filter((x) => x.category === 'Subscriptions');
    const subsTotal = round2(subs.reduce((a, x) => a + (Number(x.amount) || 0), 0));
    const housing = round2(
      ctx.exp.filter((x) => x.category === 'Housing').reduce((a, x) => a + (Number(x.amount) || 0), 0)
    );
    const otherCommitments = round2(ctx.profile.other_commitments ?? 0);
    return {
      debts: debtItems,
      monthly_debt_payments: debtTotal,
      monthly_subscriptions: subsTotal,
      monthly_housing: housing,
      other_commitments: otherCommitments,
      total_fixed_commitments: round2(debtTotal + subsTotal + housing + otherCommitments),
    };
  }

  if (name === 'get_month_comparison') {
    const curMonthTx = monthTransactions(ctx.tx, ctx.curMonth);
    const prevMonthTx = monthTransactions(ctx.tx, ctx.prevMonth);
    const sumExp = (list) =>
      round2(list.filter((x) => x.type === 'expense').reduce((a, x) => a + (Number(x.amount) || 0), 0));
    const curSpent = sumExp(curMonthTx);
    const prevSpent = sumExp(prevMonthTx);
    const diff = round2(curSpent - prevSpent);
    return {
      current_month: ctx.curMonth,
      previous_month: ctx.prevMonth,
      current_expenses: curSpent,
      previous_expenses: prevSpent,
      difference: diff,
      has_previous_month_data: prevMonthTx.length > 0,
    };
  }

  if (name === 'safe_to_spend') {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const monthlyDebt = ctx.debts.reduce((a, d) => a + (Number(d.monthly_payment) || 0), 0);
    const otherCommitments = Number(ctx.profile.other_commitments) || 0;
    const goalMonthlyTarget = ctx.goals.reduce((a, g) => {
      const remaining = Math.max(0, (Number(g.target) || 0) - (Number(g.saved) || 0));
      if (!g.deadline || remaining <= 0) return a;
      const ms = new Date(g.deadline).getTime() - now.getTime();
      const monthsLeft = Math.max(1, Math.ceil(ms / (1000 * 60 * 60 * 24 * 30)));
      return a + remaining / monthsLeft;
    }, 0);

    const safeTotal = round2(
      ctx.monthlyIncome - ctx.totalExpenses - monthlyDebt - otherCommitments - goalMonthlyTarget
    );
    const dailySafe = round2(safeTotal / daysLeft);
    return {
      safe_to_spend_total: safeTotal,
      safe_to_spend_daily: dailySafe,
      days_remaining_in_month: daysLeft,
      budgeted_goal_savings: round2(goalMonthlyTarget),
      monthly_debt_commitments: round2(monthlyDebt + otherCommitments),
      includes_estimates: ctx.hasEstimatedIncome || ctx.hasEstimatedExpenses,
    };
  }

  return { error: 'unknown tool' };
}

export const TOOL_DEFS = [
  ['get_summary', 'Monthly income, expenses, money left, and savings, plus estimate flags.'],
  ['spend_by_category', 'Expenses grouped by category, largest first, with share of spend.'],
  ['list_subscriptions', 'Recurring subscriptions and their monthly total.'],
  ['get_budgets', 'Budgets set by the user with actual spent, remaining, and percent used.'],
  ['get_goals', 'Savings goals, saved amount, target, remaining, and deadline.'],
  ['get_commitments', 'Debts, monthly debt payments, subscriptions, housing, and other commitments.'],
  ['get_month_comparison', 'Compares current month spending against last month.'],
  ['safe_to_spend', 'Calculates total and daily safe-to-spend after expenses, debt commitments, and goal savings.'],
].map(([name, description]) => ({
  name,
  description,
  input_schema: { type: 'object', properties: {} },
}));
