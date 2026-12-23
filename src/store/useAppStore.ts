import { create } from 'zustand';
import { AccessibilityInfo } from 'react-native';
import type { Session, User } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import {
  buildFinancePayload,
  computeDashboardSummary,
  type DashboardSummary,
} from '../lib/finance';
import { chatWithNemo, generateChatTitle } from '../lib/api';
import { syncScheduledReminders, triggerSpendAlertNotification } from '../lib/notifications';
import { getMonthKey, getTodayISO } from '../theme';
import type {
  Budget,
  ChatMessage,
  Conversation,
  Debt,
  Goal,
  IncomeSource,
  NotificationPrefs,
  Profile,
  Transaction,
} from '../lib/types';

interface AppState {
  initialized: boolean;
  loading: boolean;
  error: string | null;
  reducedMotion: boolean;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  incomeSources: IncomeSource[];
  transactions: Transaction[];
  budgets: Budget[];
  goals: Goal[];
  debts: Debt[];
  conversations: Conversation[];
  activeConversationId: string | null;
  messagesByConv: Record<string, ChatMessage[]>;
  notificationPrefs: NotificationPrefs;
  celebratingGoal: Goal | null;
  pendingNemoPrompt: string | null;

  bootstrap: () => Promise<void>;
  clearError: () => void;
  setCelebratingGoal: (goal: Goal | null) => void;
  setPendingNemoPrompt: (prompt: string | null) => void;

  signUp: (name: string, email: string, password: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;

  saveProfile: (patch: Partial<Profile>) => Promise<void>;
  upsertIncome: (item: Partial<IncomeSource> & { source: string; amount: number; frequency: string }) => Promise<void>;
  deleteIncome: (id: string) => Promise<void>;

  upsertTransaction: (
    item: Partial<Transaction> & {
      date: string;
      description: string;
      amount: number;
      type: 'income' | 'expense';
      category: string;
      source?: 'manual' | 'statement' | 'estimate';
    }
  ) => Promise<void>;
  saveOnboardingEstimates: (estimates: Record<string, number>) => Promise<void>;
  bulkInsertStatementTransactions: (
    rows: Array<{
      date: string;
      description: string;
      amount: number;
      type: 'income' | 'expense';
      category: string;
      confidence?: number;
    }>
  ) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;

  upsertBudget: (category: string, amount: number, month?: string) => Promise<void>;
  deleteBudget: (id: string) => Promise<void>;

  upsertGoal: (item: Partial<Goal> & { title: string; target: number }) => Promise<void>;
  addToGoal: (id: string, delta: number) => Promise<boolean>;
  deleteGoal: (id: string) => Promise<void>;

  upsertDebt: (item: Partial<Debt> & { name: string; balance: number; monthly_payment: number }) => Promise<void>;
  deleteDebt: (id: string) => Promise<void>;

  updateNotificationPrefs: (patch: Partial<NotificationPrefs>) => Promise<void>;

  loadConversations: () => Promise<void>;
  selectConversation: (id: string | null) => Promise<void>;
  createConversation: (title?: string) => Promise<string>;
  deleteConversation: (id: string) => Promise<void>;
  deleteAllConversations: () => Promise<void>;
  sendChatMessage: (text: string) => Promise<{ reply: string; suggestions: string[] }>;

  changePassword: (newPassword: string) => Promise<void>;
  deleteAccountData: () => Promise<void>;
  getSummary: () => DashboardSummary;
}

const DEFAULT_PREFS: NotificationPrefs = {
  budget_reminder: true,
  goal_reminder: true,
  spend_alert: true,
  monthly_summary: true,
};

let authUnsubscribed = false;

export const useAppStore = create<AppState>((set, get) => ({
  initialized: false,
  loading: false,
  error: null,
  reducedMotion: false,
  session: null,
  user: null,
  profile: null,
  incomeSources: [],
  transactions: [],
  budgets: [],
  goals: [],
  debts: [],
  conversations: [],
  activeConversationId: null,
  messagesByConv: {},
  notificationPrefs: DEFAULT_PREFS,
  celebratingGoal: null,
  pendingNemoPrompt: null,

  clearError: () => set({ error: null }),
  setCelebratingGoal: (goal) => set({ celebratingGoal: goal }),
  setPendingNemoPrompt: (prompt) => set({ pendingNemoPrompt: prompt }),

  getSummary: () => {
    const s = get();
    return computeDashboardSummary({
      profile: s.profile,
      incomeSources: s.incomeSources,
      transactions: s.transactions,
      budgets: s.budgets,
      goals: s.goals,
      debts: s.debts,
    });
  },

  bootstrap: async () => {
    try {
      const rm = await AccessibilityInfo.isReduceMotionEnabled().catch(() => false);
      set({ reducedMotion: rm });
      AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
        set({ reducedMotion: enabled });
      });

      if (!isSupabaseConfigured) {
        set({ initialized: true });
        return;
      }

      if (!authUnsubscribed) {
        authUnsubscribed = true;
        supabase.auth.onAuthStateChange((_event, session) => {
          set({ session, user: session?.user ?? null });
          if (session?.user) {
            get().refreshAll().catch(() => {});
          } else {
            set({
              profile: null,
              incomeSources: [],
              transactions: [],
              budgets: [],
              goals: [],
              debts: [],
              conversations: [],
              activeConversationId: null,
              messagesByConv: {},
              notificationPrefs: DEFAULT_PREFS,
            });
          }
        });
      }

      const { data } = await supabase.auth.getSession();
      const session = data.session ?? null;
      set({ session, user: session?.user ?? null });
      if (session?.user) {
        await get().refreshAll();
      }
    } catch (e: any) {
      set({ error: e?.message || 'Could not initialize Nemo.' });
    } finally {
      set({ initialized: true });
    }
  },

  signUp: async (name, email, password) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase keys are missing. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
    }
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: { data: { name: name.trim() } },
      });
      if (error) {
        if (/already registered|exists/i.test(error.message)) {
          throw new Error('An account with this email already exists. Try signing in instead.');
        }
        throw new Error(error.message);
      }
      if (!data.session) {
        throw new Error(
          'Account created! Please check your email to confirm (or disable email confirmation in Supabase Auth for demo).'
        );
      }
      const userId = data.session.user.id;
      await supabase.from('profiles').upsert({
        id: userId,
        name: name.trim(),
        onboarded: false,
        onboarding_step: 'you',
      });
      await supabase.from('notification_prefs').upsert({ user_id: userId, ...DEFAULT_PREFS });
      set({ session: data.session, user: data.session.user });
      await get().refreshAll();
    } finally {
      set({ loading: false });
    }
  },

  signIn: async (email, password) => {
    if (!isSupabaseConfigured) {
      throw new Error('Supabase keys are missing. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY.');
    }
    set({ loading: true, error: null });
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (error) {
        if (/invalid login/i.test(error.message)) {
          throw new Error('Incorrect email or password. Please check and try again.');
        }
        throw new Error(error.message);
      }
      set({ session: data.session, user: data.user });
      await get().refreshAll();
    } finally {
      set({ loading: false });
    }
  },

  signOut: async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
    set({
      session: null,
      user: null,
      profile: null,
      incomeSources: [],
      transactions: [],
      budgets: [],
      goals: [],
      debts: [],
      conversations: [],
      activeConversationId: null,
      messagesByConv: {},
      notificationPrefs: DEFAULT_PREFS,
    });
  },

  refreshAll: async () => {
    const userId = get().user?.id;
    if (!userId || !isSupabaseConfigured) return;
    set({ loading: true, error: null });
    try {
      const [profRes, incRes, txRes, budRes, goalRes, debtRes, prefRes, convRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('income_sources').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        supabase.from('transactions').select('*').eq('user_id', userId).order('date', { ascending: false }),
        supabase.from('budgets').select('*').eq('user_id', userId),
        supabase.from('goals').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        supabase.from('debts').select('*').eq('user_id', userId).order('created_at', { ascending: true }),
        supabase.from('notification_prefs').select('*').eq('user_id', userId).maybeSingle(),
        supabase.from('conversations').select('*').eq('user_id', userId).order('updated_at', { ascending: false }),
      ]);

      let profile = profRes.data as Profile | null;
      if (!profile) {
        const metaName = (get().user?.user_metadata?.name as string | undefined) || null;
        const { data: created } = await supabase
          .from('profiles')
          .upsert({ id: userId, name: metaName, onboarded: false, onboarding_step: 'you' })
          .select('*')
          .single();
        profile = created as Profile | null;
      }

      const prefs = (prefRes.data as NotificationPrefs | null) ?? DEFAULT_PREFS;
      set({
        profile,
        incomeSources: (incRes.data as IncomeSource[]) ?? [],
        transactions: (txRes.data as Transaction[]) ?? [],
        budgets: (budRes.data as Budget[]) ?? [],
        goals: (goalRes.data as Goal[]) ?? [],
        debts: (debtRes.data as Debt[]) ?? [],
        notificationPrefs: prefs,
        conversations: (convRes.data as Conversation[]) ?? [],
      });
    } catch (e: any) {
      set({ error: e?.message || 'Could not load your financial data.' });
    } finally {
      set({ loading: false });
    }
  },

  saveProfile: async (patch) => {
    const userId = get().user?.id;
    if (!userId) return;
    const next = {
      ...(get().profile ?? { id: userId }),
      ...patch,
      id: userId,
      updated_at: new Date().toISOString(),
    };
    const { data, error } = await supabase.from('profiles').upsert(next).select('*').single();
    if (error) throw new Error(error.message);
    set({ profile: data as Profile });
  },

  upsertIncome: async (item) => {
    const userId = get().user?.id;
    if (!userId) return;
    const payload = {
      user_id: userId,
      source: item.source.trim(),
      amount: Number(item.amount) || 0,
      frequency: item.frequency || 'monthly',
      is_primary: item.is_primary ?? false,
      is_estimate: item.is_estimate ?? true,
    };
    if (item.id) {
      const { data, error } = await supabase
        .from('income_sources')
        .update(payload)
        .eq('id', item.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      set({ incomeSources: get().incomeSources.map((i) => (i.id === item.id ? (data as IncomeSource) : i)) });
    } else {
      const { data, error } = await supabase.from('income_sources').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      set({ incomeSources: [...get().incomeSources, data as IncomeSource] });
    }
  },

  deleteIncome: async (id) => {
    const { error } = await supabase.from('income_sources').delete().eq('id', id);
    if (error) throw new Error(error.message);
    set({ incomeSources: get().incomeSources.filter((i) => i.id !== id) });
  },

  upsertTransaction: async (item) => {
    const userId = get().user?.id;
    if (!userId) return;
    const payload = {
      user_id: userId,
      date: item.date || getTodayISO(),
      description: item.description.trim() || item.category,
      amount: Math.abs(Number(item.amount) || 0),
      type: item.type,
      category: item.category,
      source: item.source ?? 'manual',
      confidence: item.confidence ?? null,
    };

    if (item.id) {
      const { data, error } = await supabase
        .from('transactions')
        .update(payload)
        .eq('id', item.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      const updated = data as Transaction;
      set({
        transactions: get()
          .transactions.map((t) => (t.id === item.id ? updated : t))
          .sort((a, b) => b.date.localeCompare(a.date)),
      });
    } else {
      const { data, error } = await supabase.from('transactions').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      const created = data as Transaction;
      const nextTxs = [created, ...get().transactions].sort((a, b) => b.date.localeCompare(a.date));
      set({ transactions: nextTxs });

      if (created.type === 'expense') {
        const summary = get().getSummary();
        const catBudget = summary.budgetStatuses.find((b) => b.category === created.category);
        if (catBudget) {
          await triggerSpendAlertNotification(
            catBudget.category,
            catBudget.spent,
            catBudget.budget,
            get().notificationPrefs.spend_alert
          );
        }
        const overallBudget = summary.budgetStatuses.find((b) => b.category === 'overall');
        if (overallBudget) {
          await triggerSpendAlertNotification(
            'overall',
            overallBudget.spent,
            overallBudget.budget,
            get().notificationPrefs.spend_alert
          );
        }
      }
    }
  },

  saveOnboardingEstimates: async (estimates) => {
    const userId = get().user?.id;
    if (!userId) return;
    const month = getMonthKey();
    const today = `${month}-01`;

    // Replace existing current-month onboarding estimates cleanly so re-editing never duplicates
    const { error: deleteError } = await supabase
      .from('transactions')
      .delete()
      .eq('user_id', userId)
      .eq('source', 'estimate')
      .gte('date', `${month}-01`);
    if (deleteError) throw new Error(deleteError.message);

    const rows = Object.entries(estimates)
      .filter(([, amt]) => Number(amt) > 0)
      .map(([category, amount]) => ({
        user_id: userId,
        date: today,
        description: `${category} (monthly estimate)`,
        amount: Math.abs(Number(amount)),
        type: 'expense' as const,
        category,
        source: 'estimate' as const,
      }));

    if (rows.length > 0) {
      const { error } = await supabase.from('transactions').insert(rows);
      if (error) throw new Error(error.message);
    }
    const { data: allTx } = await supabase
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });
    set({ transactions: (allTx as Transaction[]) ?? [] });
  },

  bulkInsertStatementTransactions: async (rows) => {
    const userId = get().user?.id;
    if (!userId || rows.length === 0) return;
    const payload = rows.map((r) => ({
      user_id: userId,
      date: r.date || getTodayISO(),
      description: r.description.trim() || r.category,
      amount: Math.abs(Number(r.amount) || 0),
      type: r.type,
      category: r.category,
      source: 'statement' as const,
      confidence: r.confidence ?? 1,
    }));
    const { data, error } = await supabase.from('transactions').insert(payload).select('*');
    if (error) throw new Error(error.message);
    const merged = [...((data as Transaction[]) ?? []), ...get().transactions].sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    set({ transactions: merged });
  },

  deleteTransaction: async (id) => {
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) throw new Error(error.message);
    set({ transactions: get().transactions.filter((t) => t.id !== id) });
  },

  upsertBudget: async (category, amount, month = getMonthKey()) => {
    const userId = get().user?.id;
    if (!userId) return;
    const { data, error } = await supabase
      .from('budgets')
      .upsert(
        { user_id: userId, month, category, amount: Math.max(0, Number(amount) || 0) },
        { onConflict: 'user_id,month,category' }
      )
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const saved = data as Budget;
    const exists = get().budgets.some((b) => b.id === saved.id);
    set({
      budgets: exists
        ? get().budgets.map((b) => (b.id === saved.id ? saved : b))
        : [...get().budgets, saved],
    });
  },

  deleteBudget: async (id) => {
    const { error } = await supabase.from('budgets').delete().eq('id', id);
    if (error) throw new Error(error.message);
    set({ budgets: get().budgets.filter((b) => b.id !== id) });
  },

  upsertGoal: async (item) => {
    const userId = get().user?.id;
    if (!userId) return;
    const payload = {
      user_id: userId,
      title: item.title.trim(),
      target: Math.max(1, Number(item.target) || 1),
      saved: Math.max(0, Number(item.saved) || 0),
      deadline: item.deadline || null,
    };
    if (item.id) {
      const { data, error } = await supabase
        .from('goals')
        .update(payload)
        .eq('id', item.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      const updated = data as Goal;
      set({ goals: get().goals.map((g) => (g.id === item.id ? updated : g)) });
      if (updated.saved >= updated.target) set({ celebratingGoal: updated });
    } else {
      const { data, error } = await supabase.from('goals').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      const created = data as Goal;
      set({ goals: [...get().goals, created] });
      if (created.saved >= created.target) set({ celebratingGoal: created });
    }
  },

  addToGoal: async (id, delta) => {
    const goal = get().goals.find((g) => g.id === id);
    if (!goal) return false;
    const wasComplete = goal.saved >= goal.target;
    const nextSaved = Math.max(0, (Number(goal.saved) || 0) + (Number(delta) || 0));
    const { data, error } = await supabase
      .from('goals')
      .update({ saved: nextSaved })
      .eq('id', id)
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const updated = data as Goal;
    set({ goals: get().goals.map((g) => (g.id === id ? updated : g)) });
    const reachedNow = !wasComplete && updated.saved >= updated.target;
    if (reachedNow) {
      set({ celebratingGoal: updated });
    }
    return reachedNow;
  },

  deleteGoal: async (id) => {
    const { error } = await supabase.from('goals').delete().eq('id', id);
    if (error) throw new Error(error.message);
    set({ goals: get().goals.filter((g) => g.id !== id) });
  },

  upsertDebt: async (item) => {
    const userId = get().user?.id;
    if (!userId) return;
    const payload = {
      user_id: userId,
      name: item.name.trim(),
      balance: Math.max(0, Number(item.balance) || 0),
      monthly_payment: Math.max(0, Number(item.monthly_payment) || 0),
    };
    if (item.id) {
      const { data, error } = await supabase
        .from('debts')
        .update(payload)
        .eq('id', item.id)
        .select('*')
        .single();
      if (error) throw new Error(error.message);
      set({ debts: get().debts.map((d) => (d.id === item.id ? (data as Debt) : d)) });
    } else {
      const { data, error } = await supabase.from('debts').insert(payload).select('*').single();
      if (error) throw new Error(error.message);
      set({ debts: [...get().debts, data as Debt] });
    }
  },

  deleteDebt: async (id) => {
    const { error } = await supabase.from('debts').delete().eq('id', id);
    if (error) throw new Error(error.message);
    set({ debts: get().debts.filter((d) => d.id !== id) });
  },

  updateNotificationPrefs: async (patch) => {
    const userId = get().user?.id;
    if (!userId) return;
    const next: NotificationPrefs = { ...get().notificationPrefs, ...patch, user_id: userId };
    const { error } = await supabase.from('notification_prefs').upsert(next);
    if (error) throw new Error(error.message);
    set({ notificationPrefs: next });
    await syncScheduledReminders(next);
  },

  loadConversations: async () => {
    const userId = get().user?.id;
    if (!userId) return;
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false });
    if (error) throw new Error(error.message);
    set({ conversations: (data as Conversation[]) ?? [] });
  },

  selectConversation: async (id) => {
    set({ activeConversationId: id });
    if (!id) return;
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: true });
    if (error) throw new Error(error.message);
    set({
      messagesByConv: {
        ...get().messagesByConv,
        [id]: (data as ChatMessage[]) ?? [],
      },
    });
  },

  createConversation: async (title = 'New chat') => {
    const userId = get().user?.id;
    if (!userId) throw new Error('Please sign in first.');
    const { data, error } = await supabase
      .from('conversations')
      .insert({ user_id: userId, title, updated_at: new Date().toISOString() })
      .select('*')
      .single();
    if (error) throw new Error(error.message);
    const conv = data as Conversation;
    set({
      conversations: [conv, ...get().conversations],
      activeConversationId: conv.id,
      messagesByConv: { ...get().messagesByConv, [conv.id]: [] },
    });
    return conv.id;
  },

  deleteConversation: async (id) => {
    const { error } = await supabase.from('conversations').delete().eq('id', id);
    if (error) throw new Error(error.message);
    const nextConvs = get().conversations.filter((c) => c.id !== id);
    const nextMsgs = { ...get().messagesByConv };
    delete nextMsgs[id];
    set({
      conversations: nextConvs,
      messagesByConv: nextMsgs,
      activeConversationId: get().activeConversationId === id ? null : get().activeConversationId,
    });
  },

  deleteAllConversations: async () => {
    const userId = get().user?.id;
    if (!userId) return;
    const { error } = await supabase.from('conversations').delete().eq('user_id', userId);
    if (error) throw new Error(error.message);
    set({ conversations: [], activeConversationId: null, messagesByConv: {} });
  },

  sendChatMessage: async (text) => {
    const clean = text.trim();
    if (!clean) throw new Error('Type a question for Nemo.');

    let convId = get().activeConversationId;
    const isNewConv = !convId;
    if (!convId) {
      convId = await get().createConversation('New chat');
    }

    const existingMsgs = get().messagesByConv[convId] ?? [];
    const userTempMsg: ChatMessage = {
      id: `local-${Date.now()}`,
      conversation_id: convId,
      role: 'user',
      content: clean,
      created_at: new Date().toISOString(),
    };

    const optimisticList = [...existingMsgs, userTempMsg];
    set({
      messagesByConv: { ...get().messagesByConv, [convId]: optimisticList },
    });

    let savedUser: ChatMessage | null = null;
    try {
      const { data, error: uErr } = await supabase
        .from('messages')
        .insert({ conversation_id: convId, role: 'user', content: clean })
        .select('*')
        .single();
      if (uErr) throw new Error(uErr.message);
      savedUser = data as ChatMessage;
    } catch (error) {
      set({
        messagesByConv: {
          ...get().messagesByConv,
          [convId]: existingMsgs,
        },
      });
      throw error;
    }

    const historyForApi = [...existingMsgs, savedUser]
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.content }));

    const financePayload = buildFinancePayload({
      profile: get().profile,
      incomeSources: get().incomeSources,
      transactions: get().transactions,
      budgets: get().budgets,
      goals: get().goals,
      debts: get().debts,
    });

    let reply: string;
    let suggestions: string[];
    try {
      ({ reply, suggestions } = await chatWithNemo(historyForApi, financePayload));
    } catch (error) {
      set({
        messagesByConv: {
          ...get().messagesByConv,
          [convId]: [...existingMsgs, savedUser],
        },
      });
      throw error;
    }

    const { data: savedBot, error: bErr } = await supabase
      .from('messages')
      .insert({
        conversation_id: convId,
        role: 'assistant',
        content: reply,
        suggestions,
      })
      .select('*')
      .single();
    if (bErr) throw new Error(bErr.message);

    const nowIso = new Date().toISOString();
    let titleUpdate: string | undefined;
    if (isNewConv || existingMsgs.length === 0) {
      try {
        titleUpdate = await generateChatTitle(clean);
      } catch {
        titleUpdate = clean.split(/\s+/).slice(0, 5).join(' ');
      }
    }

    await supabase
      .from('conversations')
      .update({
        updated_at: nowIso,
        ...(titleUpdate ? { title: titleUpdate } : {}),
      })
      .eq('id', convId);

    const finalMsgs = [...existingMsgs, savedUser, savedBot as ChatMessage];
    set({
      messagesByConv: { ...get().messagesByConv, [convId]: finalMsgs },
      conversations: get()
        .conversations.map((c) =>
          c.id === convId ? { ...c, updated_at: nowIso, title: titleUpdate || c.title } : c
        )
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at)),
    });

    return { reply, suggestions };
  },

  changePassword: async (newPassword) => {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
  },

  deleteAccountData: async () => {
    const userId = get().user?.id;
    if (!userId) return;
    const results = await Promise.all([
      supabase.from('income_sources').delete().eq('user_id', userId),
      supabase.from('transactions').delete().eq('user_id', userId),
      supabase.from('budgets').delete().eq('user_id', userId),
      supabase.from('goals').delete().eq('user_id', userId),
      supabase.from('debts').delete().eq('user_id', userId),
      supabase.from('conversations').delete().eq('user_id', userId),
      supabase.from('notification_prefs').delete().eq('user_id', userId),
      supabase.from('profiles').delete().eq('id', userId),
    ]);
    const failure = results.find((result) => result.error);
    if (failure?.error) throw new Error(failure.error.message);
    await get().signOut();
  },
}));
