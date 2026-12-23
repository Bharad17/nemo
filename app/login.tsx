import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { NemoBubble } from '../src/components/NemoBubble';
import { Card, PrimaryButton, Screen } from '../src/components/UI';
import { c, r, s, t } from '../src/theme';
import { hapticError, hapticSuccess, tapLight } from '../src/lib/haptics';
import { useAppStore } from '../src/store/useAppStore';

export default function Login() {
  const router = useRouter();
  const signIn = useAppStore((st) => st.signIn);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (!/\S+@\S+\.\S+/.test(email.trim())) {
      setErr('Enter your email address.');
      hapticError();
      return;
    }
    if (!password) {
      setErr('Enter your password.');
      hapticError();
      return;
    }
    setLoading(true);
    try {
      await signIn(email, password);
      hapticSuccess();
      const onboarded = useAppStore.getState().profile?.onboarded;
      router.replace(onboarded ? '/(tabs)' : '/onboarding');
    } catch (e: any) {
      setErr(e?.message || 'Could not log in. Check your email and password.');
      hapticError();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={st.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Pressable
            onPress={() => {
              tapLight();
              router.back();
            }}
            style={st.back}
          >
            <Ionicons name="arrow-back" size={22} color={c.ink} />
          </Pressable>

          <NemoBubble
            mood={err ? 'confused' : focused ? 'curious' : 'happy'}
            lookY={focused === 'email' ? -0.4 : focused === 'password' ? 0.6 : 0}
            size={84}
            message={err ? err : 'Welcome back! Log in to check your spending, budgets, and goals.'}
          />

          <Card style={{ marginTop: s(5), gap: s(3) }}>
            <Text style={t.title}>Welcome back</Text>
            <View>
              <Text style={st.lbl}>Email</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                onFocus={() => setFocused('email')}
                onBlur={() => setFocused(null)}
                placeholder="alex@example.com"
                placeholderTextColor={c.muted}
                style={st.input}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>
            <View>
              <Text style={st.lbl}>Password</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
                placeholder="Your password"
                placeholderTextColor={c.muted}
                style={st.input}
                secureTextEntry
              />
            </View>
            {err ? <Text style={st.errTxt}>{err}</Text> : null}
            <PrimaryButton title="Log in" onPress={submit} loading={loading} />
          </Card>

          <Pressable
            onPress={() => {
              tapLight();
              router.replace('/signup');
            }}
            style={st.linkWrap}
          >
            <Text style={st.linkTxt}>New here? Create an account</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const st = StyleSheet.create({
  scroll: { padding: s(5), paddingBottom: s(10) },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.line,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: s(4),
  },
  lbl: { fontSize: 13, fontWeight: '700', color: c.ink, marginBottom: s(1.5) },
  input: {
    backgroundColor: c.cream,
    borderWidth: 1,
    borderColor: c.line,
    borderRadius: r.sm,
    paddingHorizontal: s(3.5),
    paddingVertical: s(3),
    fontSize: 16,
    color: c.ink,
  },
  errTxt: { color: c.coral, fontSize: 13, fontWeight: '600' },
  linkWrap: { alignItems: 'center', marginTop: s(5) },
  linkTxt: { color: c.tealDeep, fontSize: 15, fontWeight: '700' },
});
