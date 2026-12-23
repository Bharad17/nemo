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
import { isSupabaseConfigured } from '../src/lib/supabase';
import { useAppStore } from '../src/store/useAppStore';

export default function SignUp() {
  const router = useRouter();
  const signUp = useAppStore((st) => st.signUp);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [focused, setFocused] = useState<'name' | 'email' | 'password' | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const lookY = focused === 'name' ? -0.6 : focused === 'email' ? 0 : focused === 'password' ? 0.7 : 0;

  const submit = async () => {
    setErr(null);
    if (!name.trim()) {
      setErr('Please enter your first name so Nemo knows what to call you.');
      hapticError();
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email.trim())) {
      setErr('Enter a valid email address.');
      hapticError();
      return;
    }
    if (password.length < 6) {
      setErr('Choose a password with at least 6 characters.');
      hapticError();
      return;
    }
    setLoading(true);
    try {
      await signUp(name, email, password);
      hapticSuccess();
      router.replace('/onboarding');
    } catch (e: any) {
      setErr(e?.message || 'Could not create your account. Please try again.');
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
            lookY={lookY}
            size={84}
            message={
              err
                ? err
                : "Let's get you set up! Create an account and we'll build your calm money plan in two minutes."
            }
          />

          {!isSupabaseConfigured && (
            <Card dashed style={{ marginTop: s(4), backgroundColor: c.amberSoft, borderColor: c.amber }}>
              <Text style={{ fontWeight: '700', color: c.ink, marginBottom: 4 }}>
                Supabase keys needed
              </Text>
              <Text style={t.caption}>
                Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in your .env file to enable live sign up.
              </Text>
            </Card>
          )}

          <Card style={{ marginTop: s(5), gap: s(3) }}>
            <Text style={t.title}>Create account</Text>
            <View>
              <Text style={st.lbl}>First name</Text>
              <TextInput
                value={name}
                onChangeText={setName}
                onFocus={() => setFocused('name')}
                onBlur={() => setFocused(null)}
                placeholder="Alex"
                placeholderTextColor={c.muted}
                style={st.input}
                autoCapitalize="words"
              />
            </View>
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
                placeholder="At least 6 characters"
                placeholderTextColor={c.muted}
                style={st.input}
                secureTextEntry
              />
            </View>
            {err ? <Text style={st.errTxt}>{err}</Text> : null}
            <PrimaryButton title="Create account" onPress={submit} loading={loading} />
          </Card>

          <Pressable
            onPress={() => {
              tapLight();
              router.replace('/login');
            }}
            style={st.linkWrap}
          >
            <Text style={st.linkTxt}>Already have an account? Log in</Text>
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
