import { computeFinanceContext, runTool } from './finance.js';

function fmt(n) {
  const val = Number(n) || 0;
  const abs = Math.abs(val).toLocaleString('en-IN', {
    minimumFractionDigits: Math.abs(val % 1) > 0.005 ? 2 : 0,
    maximumFractionDigits: 2,
  });
  return val < 0 ? `-₹${abs}` : `₹${abs}`;
}

export function computeInsights(finance = {}) {
  const ctx = computeFinanceContext(finance);
  const categories = runTool('spend_by_category', {}, finance);
  const budgets = runTool('get_budgets', {}, finance);
  const subs = runTool('list_subscriptions', {}, finance);
  const insights = [];
  const isEst = ctx.hasEstimatedIncome || ctx.hasEstimatedExpenses;

  // 1. Overspending check (income vs expenses)
  if (ctx.monthlyIncome > 0 && ctx.totalExpenses > ctx.monthlyIncome) {
    const shortfall = ctx.totalExpenses - ctx.monthlyIncome;
    insights.push({
      id: 'overspend-income',
      severity: 'alert',
      title: 'Spending exceeds income',
      body: `Expenses (${fmt(ctx.totalExpenses)}) are ${fmt(shortfall)} above monthly income (${fmt(ctx.monthlyIncome)}).`,
      isEstimate: isEst,
      askPrompt: 'Why am I spending more than I earn and how can I close the gap?',
    });
  }

  // 2. Over-budget or near-limit categories
  for (const b of budgets) {
    if (b.budget <= 0) continue;
    const label = b.category === 'overall' ? 'Overall budget' : b.category;
    if (b.spent > b.budget) {
      insights.push({
        id: `over-budget-${b.category}`,
        severity: 'alert',
        title: `${label} is over budget`,
        body: `${label} is over its ${fmt(b.budget)} budget by ${fmt(b.spent - b.budget)}.`,
        isEstimate: ctx.hasEstimatedExpenses,
        askPrompt: `How can I bring ${b.category} back under budget?`,
      });
    } else if (b.percent_used >= 90) {
      insights.push({
        id: `near-budget-${b.category}`,
        severity: 'warn',
        title: `${label} is at ${b.percent_used}%`,
        body: `${fmt(b.remaining)} remaining in your ${label.toLowerCase()} budget this month.`,
        isEstimate: ctx.hasEstimatedExpenses,
        askPrompt: `How much can I still spend on ${b.category} this month?`,
      });
    }
  }

  // 3. Largest monthly expense
  if (categories.length > 0 && categories[0].total > 0) {
    const top = categories[0];
    const pctIncome = ctx.monthlyIncome > 0 ? Math.round((top.total / ctx.monthlyIncome) * 100) : null;
    const pctLabel = pctIncome !== null ? `${pctIncome}% of monthly income` : `${top.percent_of_spend}% of spending`;
    insights.push({
      id: 'largest-category',
      severity: 'info',
      title: `Largest expense: ${top.category}`,
      body: `${top.category} is ${fmt(top.total)} (${pctLabel}).`,
      isEstimate: top.is_estimate || ctx.hasEstimatedIncome,
      askPrompt: `Tell me more about my ${top.category} spending.`,
    });
  }

  // 4. Recurring subscriptions
  if (subs.count > 0 && subs.total > 0) {
    insights.push({
      id: 'subscriptions',
      severity: 'info',
      title: `${subs.count} subscription${subs.count === 1 ? '' : 's'} active`,
      body: `${subs.count} recurring subscription${subs.count === 1 ? '' : 's'} total ${fmt(subs.total)}/month.`,
      isEstimate: subs.items.some((i) => i.is_estimate),
      askPrompt: 'How much do I spend on subscriptions and which ones stand out?',
    });
  }

  // 5. Money remaining
  if (ctx.monthlyIncome > 0 && ctx.left >= 0) {
    insights.push({
      id: 'money-left',
      severity: 'good',
      title: `${fmt(ctx.left)} left this month`,
      body: `After ${fmt(ctx.totalExpenses)} in recorded expenses, you have ${fmt(ctx.left)} remaining.`,
      isEstimate: isEst,
      askPrompt: 'How much should I save from what is left this month?',
    });
  }

  // 6. Discretionary trim suggestion
  const discretionary = categories.find((c) =>
    ['Shopping', 'Entertainment', 'Subscriptions'].includes(c.category)
  );
  if (discretionary && discretionary.total >= 40) {
    const save15 = Math.round(discretionary.total * 0.15);
    if (save15 >= 5) {
      insights.push({
        id: 'trim-discretionary',
        severity: 'tip',
        title: `Trim ${discretionary.category} to save ${fmt(save15)}/mo`,
        body: `Cutting ${discretionary.category} (${fmt(discretionary.total)}) by 15% frees up ${fmt(save15)} a month.`,
        isEstimate: discretionary.is_estimate,
        askPrompt: `How can I cut my ${discretionary.category} expenses?`,
      });
    }
  }

  const hasAlert = insights.some((i) => i.severity === 'alert');
  const hasWarn = insights.some((i) => i.severity === 'warn');
  const topMood = hasAlert ? 'concerned' : hasWarn ? 'curious' : insights.length > 0 ? 'happy' : 'sleepy';

  return {
    insights,
    topMood,
    topInsight: insights[0] ?? null,
  };
}
