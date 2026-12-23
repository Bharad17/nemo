export type Mood =
  | 'happy'
  | 'thinking'
  | 'concerned'
  | 'celebrate'
  | 'sleepy'
  | 'curious'
  | 'listening'
  | 'speaking'
  | 'confused';

export type NemoProp = 'none' | 'jar' | 'magnifier' | 'confetti' | 'zzz';

export type Frequency = 'weekly' | 'biweekly' | 'twice_monthly' | 'monthly' | 'yearly';

export type TxType = 'income' | 'expense';
export type TxSource = 'manual' | 'statement' | 'estimate';

export type OnboardingStepId =
  | 'you'
  | 'income'
  | 'expenses'
  | 'savings_debt'
  | 'goals'
  | 'challenges'
  | 'statement'
  | 'checklist';

export interface Profile {
  id: string;
  name: string | null;
  age_range: string | null;
  employment: string | null;
  occupation: string | null;
  pay_frequency: Frequency | string | null;
  savings: number;
  other_commitments: number;
  challenges: string[];
  goals: string[];
  onboarding_step: OnboardingStepId | string | null;
  onboarded: boolean;
  updated_at?: string;
}

export interface IncomeSource {
  id: string;
  user_id?: string;
  source: string;
  amount: number;
  frequency: Frequency | string;
  is_primary: boolean;
  is_estimate: boolean;
  created_at?: string;
}

export interface Transaction {
  id: string;
  user_id?: string;
  date: string;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  source: TxSource;
  confidence?: number | null;
  created_at?: string;
}

export interface Budget {
  id: string;
  user_id?: string;
  month: string;
  category: string;
  amount: number;
}

export interface Goal {
  id: string;
  user_id?: string;
  title: string;
  target: number;
  saved: number;
  deadline: string | null;
  created_at?: string;
}

export interface Debt {
  id: string;
  user_id?: string;
  name: string;
  balance: number;
  monthly_payment: number;
  created_at?: string;
}

export interface Conversation {
  id: string;
  user_id?: string;
  title: string;
  updated_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant';
  content: string;
  suggestions?: string[];
  created_at: string;
}

export interface NotificationPrefs {
  user_id?: string;
  budget_reminder: boolean;
  goal_reminder: boolean;
  spend_alert: boolean;
  monthly_summary: boolean;
}

export interface Insight {
  id: string;
  severity: 'alert' | 'warn' | 'info' | 'good' | 'tip';
  title: string;
  body: string;
  isEstimate: boolean;
  askPrompt: string;
}

export interface ExtractedTransaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: TxType;
  category: string;
  confidence: number;
}
