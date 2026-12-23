import React, { useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet } from '../../src/components/BottomSheet';
import { DebtSheet } from '../../src/components/MoneySheets';
import { Card, PrimaryButton, Screen, SecondaryButton } from '../../src/components/UI';
import { c, formatMoney, r, s, t } from '../../src/theme';
import { hasNotificationPermission, requestNotificationPermission } from '../../src/lib/notifications';
import { hapticError, hapticSuccess, tapLight } from '../../src/lib/haptics';
import { useAppStore } from '../../src/store/useAppStore';
import type { Debt, NotificationPrefs } from '../../src/lib/types';

type NotificationPrefKey = keyof Omit<NotificationPrefs, 'user_id'>;

export default function SettingsScreen() {
  const router = useRouter();
  const user = useAppStore((st) => st.user);
  const profile = useAppStore((st) => st.profile);
  const debts = useAppStore((st) => st.debts);
  const notificationPrefs = useAppStore((st) => st.notificationPrefs);

  const saveProfile = useAppStore((st) => st.saveProfile);
  const deleteDebt = useAppStore((st) => st.deleteDebt);
  const updateNotificationPrefs = useAppStore((st) => st.updateNotificationPrefs);
  const deleteAllConversations = useAppStore((st) => st.deleteAllConversations);
  const changePassword = useAppStore((st) => st.changePassword);
  const deleteAccountData = useAppStore((st) => st.deleteAccountData);
  const signOut = useAppStore((st) => st.signOut);

  const [profileOpen, setProfileOpen] = useState(false);
  const [name, setName] = useState(profile?.name || '');
  const [occupation, setOccupation] = useState(profile?.occupation || '');
  const [savings, setSavings] = useState(String(profile?.savings ?? 0));
  const [commitments, setCommitments] = useState(String(profile?.other_commitments ?? 0));

  const [debtSheetOpen, setDebtSheetOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<Debt | null>(null);

  const [pwOpen, setPwOpen] = useState(false);
  const [newPw, setNewPw] = useState('');
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pendingPreference, setPendingPreference] = useState<NotificationPrefKey | null>(null);
  const [preferenceOverrides, setPreferenceOverrides] = useState<
    Partial<Record<NotificationPrefKey, boolean>>
  >({});
  const preferenceLock = useRef(false);

  const openProfileEdit = () => {
    setName(profile?.name || '');
    setOccupation(profile?.occupation || '');
    setSavings(String(profile?.savings ?? 0));
    setCommitments(String(profile?.other_commitments ?? 0));
    setProfileOpen(true);
  };

  const saveProfileEdits = async () => {
    setSaving(true);
    try {
      await saveProfile({
        name: name.trim() || null,
        occupation: occupation.trim() || null,
        savings: parseFloat(savings) || 0,
        other_commitments: parseFloat(commitments) || 0,
      });
      hapticSuccess();
      setProfileOpen(false);
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update profile.');
      hapticError();
    } finally {
      setSaving(false);
    }
  };

  const togglePref = async (key: NotificationPrefKey, nextVal: boolean) => {
    if (preferenceLock.current) return;
    preferenceLock.current = true;
    tapLight();
    let updateStarted = false;
    try {
      if (nextVal) {
        const already = await hasNotificationPermission();
        if (!already) {
          const shouldRequest = await new Promise<boolean>((resolve) => {
            Alert.alert(
              'Allow Nemo reminders?',
              'Nemo sends gentle local reminders for monthly budgets, weekly savings goals, and spending limits.',
              [
                { text: 'Not now', style: 'cancel', onPress: () => resolve(false) },
                { text: 'Allow', onPress: () => resolve(true) },
              ],
              { cancelable: true, onDismiss: () => resolve(false) }
            );
          });
          if (!shouldRequest) return;
          const granted = await requestNotificationPermission();
          if (!granted) {
            Alert.alert('Notifications disabled', 'Enable notifications in Android Settings anytime.');
            return;
          }
        }
      }
      updateStarted = true;
      setPendingPreference(key);
      setPreferenceOverrides((current) => ({ ...current, [key]: nextVal }));
      await updateNotificationPrefs({ [key]: nextVal });
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update reminder settings.');
      hapticError();
    } finally {
      if (updateStarted) {
        setPendingPreference(null);
        setPreferenceOverrides((current) => {
          const next = { ...current };
          delete next[key];
          return next;
        });
      }
      preferenceLock.current = false;
    }
  };

  const handleDeleteChats = () => {
    Alert.alert('Delete all conversations?', 'This clears all chat history with Nemo.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete all',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAllConversations();
            hapticSuccess();
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete conversations.');
            hapticError();
          }
        },
      },
    ]);
  };

  const handleDeleteDebt = (debt: Debt) => {
    Alert.alert('Delete debt?', `Remove "${debt.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteDebt(debt.id);
            hapticSuccess();
          } catch (e: any) {
            Alert.alert('Error', e?.message || 'Could not delete debt.');
            hapticError();
          }
        },
      },
    ]);
  };

  const handleChangePassword = async () => {
    if (newPw.length < 6) {
      Alert.alert('Password too short', 'Use at least 6 characters.');
      return;
    }
    setSaving(true);
    try {
      await changePassword(newPw);
      setNewPw('');
      setPwOpen(false);
      hapticSuccess();
      Alert.alert('Updated', 'Your password has been changed.');
    } catch (e: any) {
      Alert.alert('Error', e?.message || 'Could not update password.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete account data?',
      'This removes your profile, transactions, budgets, goals, and chat history and logs you out.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteAccountData();
              router.replace('/');
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Could not delete account data.');
              hapticError();
            }
          },
        },
      ]
    );
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={st.scroll} showsVerticalScrollIndicator={false}>
        <Text style={t.title}>Settings</Text>

        {/* Profile */}
        <Card>
          <View style={st.rowBetween}>
            <View>
              <Text style={t.heading}>{profile?.name || 'Nemo Member'}</Text>
              <Text style={t.caption}>{user?.email || 'Signed in'}</Text>
              {profile?.occupation ? (
                <Text style={t.caption}>{profile.occupation}</Text>
              ) : null}
            </View>
            <Pressable onPress={openProfileEdit} style={st.editPill}>
              <Text style={st.editTxt}>Edit</Text>
            </Pressable>
          </View>
        </Card>

        {/* Financial info & debts */}
        <Card style={{ gap: s(2.5) }}>
          <View style={st.rowBetween}>
            <Text style={t.heading}>Financial snapshot</Text>
            <Pressable onPress={openProfileEdit}>
              <Text style={st.link}>Edit</Text>
            </Pressable>
          </View>
          <View style={st.rowBetween}>
            <Text style={t.body}>Current savings</Text>
            <Text style={[t.num, { fontSize: 16 }]}>{formatMoney(profile?.savings ?? 0)}</Text>
          </View>
          <View style={st.rowBetween}>
            <Text style={t.body}>Other commitments</Text>
            <Text style={[t.num, { fontSize: 16 }]}>
              {formatMoney(profile?.other_commitments ?? 0)}/mo
            </Text>
          </View>

          <View style={st.divider} />
          <View style={st.rowBetween}>
            <Text style={{ fontWeight: '700', color: c.ink }}>Debts</Text>
            <Pressable
              onPress={() => {
                setEditingDebt(null);
                setDebtSheetOpen(true);
              }}
            >
              <Text style={st.link}>+ Add debt</Text>
            </Pressable>
          </View>
          {debts.length === 0 ? (
            <Text style={t.caption}>No debts recorded.</Text>
          ) : (
            debts.map((d) => (
              <View key={d.id} style={st.rowBetween}>
                <Pressable
                  onPress={() => {
                    setEditingDebt(d);
                    setDebtSheetOpen(true);
                  }}
                  style={{ flex: 1 }}
                >
                  <Text style={{ fontWeight: '600', color: c.ink }}>{d.name}</Text>
                  <Text style={t.caption}>Balance {formatMoney(d.balance)}</Text>
                </Pressable>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: s(2) }}>
                  <Text style={[t.num, { fontSize: 14 }]}>{formatMoney(d.monthly_payment)}/mo</Text>
                  <Pressable onPress={() => handleDeleteDebt(d)} hitSlop={8}>
                    <Ionicons name="trash-outline" size={16} color={c.coral} />
                  </Pressable>
                </View>
              </View>
            ))
          )}

          <SecondaryButton
            title="Upload bank statement PDF"
            onPress={() => router.push('/statement')}
            style={{ marginTop: s(1) }}
          />
          <SecondaryButton
            title="Re-open onboarding checklist"
            onPress={() => router.push('/onboarding')}
          />
        </Card>

        {/* Notifications */}
        <Card style={{ gap: s(2.5) }}>
          <Text style={t.heading}>Reminders</Text>
          {[
            { key: 'budget_reminder' as const, label: 'Monthly budget check-in' },
            { key: 'goal_reminder' as const, label: 'Weekly savings goal reminder' },
            { key: 'spend_alert' as const, label: 'Spending limit alert (90%+)' },
            { key: 'monthly_summary' as const, label: 'End-of-month summary' },
          ].map((item) => (
            <View key={item.key} style={st.rowBetween}>
              <Text style={{ color: c.ink, fontSize: 15, fontWeight: '500', flex: 1 }}>
                {item.label}
              </Text>
              <Switch
                value={preferenceOverrides[item.key] ?? Boolean(notificationPrefs[item.key])}
                onValueChange={(val) => togglePref(item.key, val)}
                disabled={pendingPreference !== null}
                trackColor={{ false: c.line, true: c.teal }}
                thumbColor="#fff"
              />
            </View>
          ))}
        </Card>

        {/* Conversations, privacy & account */}
        <Card style={{ gap: s(2.5) }}>
          <Text style={t.heading}>Privacy & account</Text>
          <Pressable onPress={() => setPrivacyOpen(true)} style={st.menuRow}>
            <Text style={st.menuTxt}>Privacy & how Nemo works</Text>
            <Ionicons name="chevron-forward" size={18} color={c.muted} />
          </Pressable>
          <Pressable onPress={() => setPwOpen(true)} style={st.menuRow}>
            <Text style={st.menuTxt}>Change password</Text>
            <Ionicons name="chevron-forward" size={18} color={c.muted} />
          </Pressable>
          <Pressable onPress={handleDeleteChats} style={st.menuRow}>
            <Text style={[st.menuTxt, { color: c.coral }]}>Delete all chat history</Text>
            <Ionicons name="trash-outline" size={18} color={c.coral} />
          </Pressable>
          <Pressable onPress={handleDeleteAccount} style={st.menuRow}>
            <Text style={[st.menuTxt, { color: c.coral }]}>Delete account</Text>
            <Ionicons name="warning-outline" size={18} color={c.coral} />
          </Pressable>
        </Card>

        <SecondaryButton
          title="Log out"
          onPress={async () => {
            try {
              await signOut();
              router.replace('/');
            } catch (e: any) {
              Alert.alert('Error', e?.message || 'Could not log out.');
              hapticError();
            }
          }}
        />
      </ScrollView>

      {/* Edit Profile & Financial Snapshot */}
      <BottomSheet
        visible={profileOpen}
        title="Edit profile & savings"
        onClose={() => setProfileOpen(false)}
      >
        <Text style={st.lbl}>Name</Text>
        <TextInput value={name} onChangeText={setName} style={st.input} />
        <Text style={st.lbl}>Occupation</Text>
        <TextInput value={occupation} onChangeText={setOccupation} style={st.input} />
        <Text style={st.lbl}>Current savings (₹)</Text>
        <TextInput
          value={savings}
          onChangeText={setSavings}
          keyboardType="decimal-pad"
          style={st.input}
        />
        <Text style={st.lbl}>Other monthly commitments (₹)</Text>
        <TextInput
          value={commitments}
          onChangeText={setCommitments}
          keyboardType="decimal-pad"
          style={st.input}
        />
        <PrimaryButton title="Save changes" onPress={saveProfileEdits} loading={saving} />
      </BottomSheet>

      {/* Change Password */}
      <BottomSheet visible={pwOpen} title="Change password" onClose={() => setPwOpen(false)}>
        <Text style={st.lbl}>New password</Text>
        <TextInput
          value={newPw}
          onChangeText={setNewPw}
          secureTextEntry
          placeholder="At least 6 characters"
          placeholderTextColor={c.muted}
          style={st.input}
        />
        <PrimaryButton title="Update password" onPress={handleChangePassword} loading={saving} />
      </BottomSheet>

      {/* Privacy Info */}
      <BottomSheet visible={privacyOpen} title="Privacy & Nemo" onClose={() => setPrivacyOpen(false)}>
        <View style={{ gap: s(3) }}>
          <Text style={t.body}>
            <Text style={{ fontWeight: '700', color: c.ink }}>What is stored: </Text>
            Your profile, income sources, transactions, budgets, goals, debts, and Nemo chat messages are stored securely in your private Supabase account protected by row-level security.
          </Text>
          <Text style={t.body}>
            <Text style={{ fontWeight: '700', color: c.ink }}>Statement processing: </Text>
            Uploaded PDF statements are stored in your private bucket and sent to the Nemo backend solely to extract transactions for your review. Statement contents are never logged by the server.
          </Text>
          <Text style={t.body}>
            <Text style={{ fontWeight: '700', color: c.ink }}>Educational guidance: </Text>
            Nemo is an educational personal finance companion, not a licensed financial, tax, or legal advisor.
          </Text>
          <PrimaryButton title="Got it" onPress={() => setPrivacyOpen(false)} />
        </View>
      </BottomSheet>

      <DebtSheet
        visible={debtSheetOpen}
        initial={editingDebt}
        onClose={() => setDebtSheetOpen(false)}
      />
    </Screen>
  );
}

const st = StyleSheet.create({
  scroll: { padding: s(5), paddingBottom: s(10), gap: s(4) },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  editPill: {
    backgroundColor: c.mint,
    paddingHorizontal: s(3),
    paddingVertical: s(1.5),
    borderRadius: r.pill,
  },
  editTxt: { color: c.tealDeep, fontWeight: '700', fontSize: 13 },
  link: { color: c.tealDeep, fontWeight: '700', fontSize: 14 },
  divider: { height: 1, backgroundColor: c.line, marginVertical: s(1) },
  menuRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: s(1.5),
  },
  menuTxt: { fontSize: 15, fontWeight: '600', color: c.ink },
  lbl: { fontSize: 13, fontWeight: '700', color: c.ink, marginBottom: s(1.5) },
  input: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.sm,
    paddingHorizontal: s(3.5),
    paddingVertical: s(3),
    fontSize: 16,
    color: c.ink,
    marginBottom: s(3),
  },
});
