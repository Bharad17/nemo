import React, { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { BottomSheet } from './BottomSheet';
import { NumericKeypad } from './NumericKeypad';
import { Chip, PrimaryButton, SecondaryButton } from './UI';
import {
  EXPENSE_CATEGORIES,
  FREQUENCIES,
  c,
  formatMoney,
  getMonthKey,
  getTodayISO,
  r,
  s,
  t,
} from '../theme';
import { hapticError, hapticSuccess } from '../lib/haptics';
import { useAppStore } from '../store/useAppStore';
import type { Budget, Debt, Goal, IncomeSource, Transaction } from '../lib/types';

export function ExpenseSheet({
  visible,
  initial,
  defaultType = 'expense',
  onClose,
}: {
  visible: boolean;
  initial?: Transaction | null;
  defaultType?: 'expense' | 'income';
  onClose: () => void;
}) {
  const upsertTransaction = useAppStore((st) => st.upsertTransaction);
  const deleteTransaction = useAppStore((st) => st.deleteTransaction);

  const [amountStr, setAmountStr] = useState('');
  const [type, setType] = useState<'expense' | 'income'>(defaultType);
  const [category, setCategory] = useState('Groceries');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErr(null);
    if (initial) {
      setAmountStr(String(initial.amount));
      setType(initial.type);
      setCategory(initial.category);
      setDescription(initial.description);
      setDate(initial.date);
    } else {
      setAmountStr('');
      setType(defaultType);
      setCategory(defaultType === 'income' ? 'Income' : 'Groceries');
      setDescription('');
      setDate(getTodayISO());
    }
  }, [visible, initial, defaultType]);

  const save = async () => {
    const amt = parseFloat(amountStr);
    if (!amt || amt <= 0) {
      setErr('Enter an amount greater than ₹0.');
      hapticError();
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await upsertTransaction({
        id: initial?.id,
        date,
        description: description.trim() || category,
        amount: amt,
        type,
        category: type === 'income' ? 'Income' : category,
        source: initial?.source === 'statement' ? 'statement' : 'manual',
      });
      hapticSuccess();
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Could not save entry.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!initial?.id) return;
    Alert.alert('Delete entry?', `Remove "${initial.description}" (${formatMoney(initial.amount)})?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteTransaction(initial.id);
            onClose();
          } catch (e: any) {
            setErr(e?.message || 'Could not delete entry.');
            hapticError();
          }
        },
      },
    ]);
  };

  return (
    <BottomSheet
      visible={visible}
      title={initial ? 'Edit entry' : type === 'income' ? 'Add income' : 'Add expense'}
      onClose={onClose}
    >
      <View style={st.rowGap}>
        <Chip
          label="Expense"
          selected={type === 'expense'}
          onPress={() => {
            setType('expense');
            if (category === 'Income') setCategory('Groceries');
          }}
        />
        <Chip
          label="Income"
          selected={type === 'income'}
          onPress={() => {
            setType('income');
            setCategory('Income');
          }}
        />
      </View>

      <NumericKeypad value={amountStr} onChange={setAmountStr} />

      {type === 'expense' && (
        <>
          <Text style={st.label}>Category</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={st.chipRow}
          >
            {EXPENSE_CATEGORIES.map((cat) => (
              <Chip
                key={cat}
                label={cat}
                selected={category === cat}
                onPress={() => setCategory(cat)}
              />
            ))}
          </ScrollView>
        </>
      )}

      <Text style={st.label}>Description</Text>
      <TextInput
        value={description}
        onChangeText={setDescription}
        placeholder={type === 'income' ? 'e.g., Freelance payment' : 'e.g., Trader Joe’s'}
        placeholderTextColor={c.muted}
        style={st.input}
      />

      <Text style={st.label}>Date (YYYY-MM-DD)</Text>
      <TextInput
        value={date}
        onChangeText={setDate}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={c.muted}
        style={st.input}
      />

      {err ? <Text style={st.err}>{err}</Text> : null}

      <PrimaryButton
        title={initial ? 'Update entry' : type === 'income' ? 'Save income' : 'Save expense'}
        onPress={save}
        loading={saving}
        style={{ marginTop: s(3) }}
      />
      {initial ? (
        <SecondaryButton
          title="Delete entry"
          danger
          onPress={remove}
          style={{ marginTop: s(2.5) }}
        />
      ) : null}
    </BottomSheet>
  );
}

export function IncomeSourceSheet({
  visible,
  initial,
  onClose,
}: {
  visible: boolean;
  initial?: IncomeSource | null;
  onClose: () => void;
}) {
  const upsertIncome = useAppStore((st) => st.upsertIncome);
  const deleteIncome = useAppStore((st) => st.deleteIncome);

  const [source, setSource] = useState('');
  const [amountStr, setAmountStr] = useState('');
  const [frequency, setFrequency] = useState('monthly');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErr(null);
    if (initial) {
      setSource(initial.source);
      setAmountStr(String(initial.amount));
      setFrequency(initial.frequency);
    } else {
      setSource('');
      setAmountStr('');
      setFrequency('monthly');
    }
  }, [visible, initial]);

  const save = async () => {
    const amt = parseFloat(amountStr);
    if (!source.trim()) {
      setErr('Enter an income source name.');
      hapticError();
      return;
    }
    if (!amt || amt <= 0) {
      setErr('Enter an amount greater than ₹0.');
      hapticError();
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await upsertIncome({
        id: initial?.id,
        source: source.trim(),
        amount: amt,
        frequency,
        is_primary: initial?.is_primary ?? false,
        is_estimate: true,
      });
      hapticSuccess();
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Could not save income source.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!initial?.id) return;
    Alert.alert('Delete income?', `Remove "${initial.source}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteIncome(initial.id);
            onClose();
          } catch (e: any) {
            setErr(e?.message || 'Could not delete income source.');
            hapticError();
          }
        },
      },
    ]);
  };

  return (
    <BottomSheet
      visible={visible}
      title={initial ? 'Edit income source' : 'Add income source'}
      onClose={onClose}
    >
      <Text style={st.label}>Source name</Text>
      <TextInput
        value={source}
        onChangeText={setSource}
        placeholder="e.g., Paycheck, Freelance"
        placeholderTextColor={c.muted}
        style={st.input}
      />

      <NumericKeypad value={amountStr} onChange={setAmountStr} />

      <Text style={st.label}>How often?</Text>
      <View style={st.wrapChips}>
        {FREQUENCIES.map((f) => (
          <Chip
            key={f.id}
            label={f.label}
            selected={frequency === f.id}
            onPress={() => setFrequency(f.id)}
          />
        ))}
      </View>

      {err ? <Text style={st.err}>{err}</Text> : null}

      <PrimaryButton
        title={initial ? 'Update income' : 'Save income'}
        onPress={save}
        loading={saving}
        style={{ marginTop: s(4) }}
      />
      {initial ? (
        <SecondaryButton
          title="Delete income"
          danger
          onPress={remove}
          style={{ marginTop: s(2.5) }}
        />
      ) : null}
    </BottomSheet>
  );
}

export function BudgetSheet({
  visible,
  initial,
  onClose,
}: {
  visible: boolean;
  initial?: Budget | null;
  onClose: () => void;
}) {
  const upsertBudget = useAppStore((st) => st.upsertBudget);
  const deleteBudget = useAppStore((st) => st.deleteBudget);

  const [category, setCategory] = useState('overall');
  const [amountStr, setAmountStr] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErr(null);
    if (initial) {
      setCategory(initial.category);
      setAmountStr(String(initial.amount));
    } else {
      setCategory('overall');
      setAmountStr('');
    }
  }, [visible, initial]);

  const save = async () => {
    const amt = parseFloat(amountStr);
    if (!amt || amt <= 0) {
      setErr('Enter a monthly budget greater than ₹0.');
      hapticError();
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await upsertBudget(category, amt, initial?.month || getMonthKey());
      hapticSuccess();
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Could not save budget.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      title={initial ? 'Edit budget' : 'Set monthly budget'}
      onClose={onClose}
    >
      <Text style={st.label}>Category</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={st.chipRow}
      >
        <Chip
          label="Overall monthly"
          selected={category === 'overall'}
          onPress={() => setCategory('overall')}
        />
        {EXPENSE_CATEGORIES.map((cat) => (
          <Chip
            key={cat}
            label={cat}
            selected={category === cat}
            onPress={() => setCategory(cat)}
          />
        ))}
      </ScrollView>

      <NumericKeypad value={amountStr} onChange={setAmountStr} />
      {err ? <Text style={st.err}>{err}</Text> : null}

      <PrimaryButton title="Save budget" onPress={save} loading={saving} style={{ marginTop: s(2) }} />
      {initial ? (
        <SecondaryButton
          title="Delete budget"
          danger
          onPress={async () => {
            try {
              await deleteBudget(initial.id);
              onClose();
            } catch (e: any) {
              setErr(e?.message || 'Could not delete budget.');
              hapticError();
            }
          }}
          style={{ marginTop: s(2.5) }}
        />
      ) : null}
    </BottomSheet>
  );
}

export function GoalSheet({
  visible,
  initial,
  onClose,
}: {
  visible: boolean;
  initial?: Goal | null;
  onClose: () => void;
}) {
  const upsertGoal = useAppStore((st) => st.upsertGoal);
  const deleteGoal = useAppStore((st) => st.deleteGoal);

  const [title, setTitle] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [deadline, setDeadline] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErr(null);
    if (initial) {
      setTitle(initial.title);
      setTargetStr(String(initial.target));
      setDeadline(initial.deadline || '');
    } else {
      setTitle('');
      setTargetStr('');
      setDeadline('');
    }
  }, [visible, initial]);

  const save = async () => {
    const target = parseFloat(targetStr);
    if (!title.trim()) {
      setErr('Give your goal a short title.');
      hapticError();
      return;
    }
    if (!target || target <= 0) {
      setErr('Enter a target amount greater than ₹0.');
      hapticError();
      return;
    }
    setSaving(true);
    setErr(null);
    try {
      await upsertGoal({
        id: initial?.id,
        title: title.trim(),
        target,
        saved: initial?.saved ?? 0,
        deadline: deadline.trim() || null,
      });
      hapticSuccess();
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Could not save goal.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      title={initial ? 'Edit savings goal' : 'Create savings goal'}
      onClose={onClose}
    >
      <Text style={st.label}>Goal name</Text>
      <TextInput
        value={title}
        onChangeText={setTitle}
        placeholder="e.g., Emergency fund, Trip"
        placeholderTextColor={c.muted}
        style={st.input}
      />

      <Text style={st.label}>Target amount</Text>
      <NumericKeypad value={targetStr} onChange={setTargetStr} />

      <Text style={st.label}>Target date (optional, YYYY-MM-DD)</Text>
      <TextInput
        value={deadline}
        onChangeText={setDeadline}
        placeholder="2027-06-01"
        placeholderTextColor={c.muted}
        style={st.input}
      />

      {err ? <Text style={st.err}>{err}</Text> : null}

      <PrimaryButton
        title={initial ? 'Update goal' : 'Save goal'}
        onPress={save}
        loading={saving}
        style={{ marginTop: s(3) }}
      />
      {initial ? (
        <SecondaryButton
          title="Delete goal"
          danger
          onPress={async () => {
            try {
              await deleteGoal(initial.id);
              onClose();
            } catch (e: any) {
              setErr(e?.message || 'Could not delete goal.');
              hapticError();
            }
          }}
          style={{ marginTop: s(2.5) }}
        />
      ) : null}
    </BottomSheet>
  );
}

export function AddToGoalSheet({
  visible,
  goal,
  onClose,
}: {
  visible: boolean;
  goal: Goal | null;
  onClose: () => void;
}) {
  const addToGoal = useAppStore((st) => st.addToGoal);
  const [amountStr, setAmountStr] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setAmountStr('');
      setErr(null);
    }
  }, [visible, goal]);

  if (!goal) return null;

  const save = async () => {
    const amt = parseFloat(amountStr);
    if (!amt || amt <= 0) {
      setErr('Enter how much to add.');
      hapticError();
      return;
    }
    setSaving(true);
    try {
      await addToGoal(goal.id, amt);
      hapticSuccess();
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Could not update goal.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible={visible} title={`Add to ${goal.title}`} onClose={onClose}>
      <Text style={[t.body, { marginBottom: s(3), fontSize: 14 }]}>
        Saved {formatMoney(goal.saved)} of {formatMoney(goal.target)}
      </Text>
      <View style={st.wrapChips}>
        {['25', '50', '100', '250'].map((preset) => (
          <Chip
            key={preset}
            label={`+${formatMoney(Number(preset))}`}
            selected={amountStr === preset}
            onPress={() => setAmountStr(preset)}
          />
        ))}
      </View>
      <NumericKeypad value={amountStr} onChange={setAmountStr} />
      {err ? <Text style={st.err}>{err}</Text> : null}
      <PrimaryButton title="Add to goal" onPress={save} loading={saving} />
    </BottomSheet>
  );
}

export function DebtSheet({
  visible,
  initial,
  onClose,
}: {
  visible: boolean;
  initial?: Debt | null;
  onClose: () => void;
}) {
  const upsertDebt = useAppStore((st) => st.upsertDebt);
  const deleteDebt = useAppStore((st) => st.deleteDebt);
  const [name, setName] = useState('');
  const [balance, setBalance] = useState('');
  const [monthly, setMonthly] = useState('');
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setErr(null);
    if (initial) {
      setName(initial.name);
      setBalance(String(initial.balance));
      setMonthly(String(initial.monthly_payment));
    } else {
      setName('');
      setBalance('');
      setMonthly('');
    }
  }, [visible, initial]);

  const save = async () => {
    if (!name.trim()) {
      setErr('Enter a debt name.');
      return;
    }
    setSaving(true);
    try {
      await upsertDebt({
        id: initial?.id,
        name: name.trim(),
        balance: parseFloat(balance) || 0,
        monthly_payment: parseFloat(monthly) || 0,
      });
      hapticSuccess();
      onClose();
    } catch (e: any) {
      setErr(e?.message || 'Could not save debt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet visible={visible} title={initial ? 'Edit debt' : 'Add debt'} onClose={onClose}>
      <Text style={st.label}>Name</Text>
      <TextInput
        value={name}
        onChangeText={setName}
        placeholder="e.g., Student loan, Credit card"
        placeholderTextColor={c.muted}
        style={st.input}
      />
      <Text style={st.label}>Remaining balance (₹)</Text>
      <TextInput
        value={balance}
        onChangeText={setBalance}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={c.muted}
        style={st.input}
      />
      <Text style={st.label}>Monthly payment (₹)</Text>
      <TextInput
        value={monthly}
        onChangeText={setMonthly}
        keyboardType="decimal-pad"
        placeholder="0"
        placeholderTextColor={c.muted}
        style={st.input}
      />
      {err ? <Text style={st.err}>{err}</Text> : null}
      <PrimaryButton title="Save debt" onPress={save} loading={saving} style={{ marginTop: s(3) }} />
      {initial ? (
        <SecondaryButton
          title="Delete debt"
          danger
          onPress={async () => {
            try {
              await deleteDebt(initial.id);
              onClose();
            } catch (e: any) {
              setErr(e?.message || 'Could not delete debt.');
              hapticError();
            }
          }}
          style={{ marginTop: s(2.5) }}
        />
      ) : null}
    </BottomSheet>
  );
}

const st = StyleSheet.create({
  rowGap: { flexDirection: 'row', gap: s(2), marginBottom: s(3) },
  chipRow: { gap: s(2), paddingVertical: s(1), marginBottom: s(3) },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: s(2), marginBottom: s(3) },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: c.ink,
    marginBottom: s(1.5),
    marginTop: s(1),
  },
  input: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.sm,
    paddingHorizontal: s(3.5),
    paddingVertical: s(3),
    fontSize: 16,
    color: c.ink,
    marginBottom: s(2.5),
  },
  err: {
    color: c.coral,
    fontSize: 13,
    fontWeight: '600',
    marginTop: s(1),
    marginBottom: s(2),
  },
});
