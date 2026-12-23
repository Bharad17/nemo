import React, { useEffect } from 'react';
import {
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { c, r, s, t } from '../theme';

interface BottomSheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}

export function BottomSheet({ visible, title, onClose, children }: BottomSheetProps) {
  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => subscription.remove();
  }, [visible, onClose]);

  // Keep inactive sheets out of the native view tree. Several screens mount
  // sheets at once; on Android stacked hidden Modal hosts can leave the app
  // covered by a blank dialog when another sheet is opened.
  if (!visible) return null;

  return (
    <View style={st.overlay}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={st.wrap}
      >
        <Pressable style={st.backdrop} onPress={onClose} />
        <View style={st.sheet}>
          <View style={st.handle} />
          <View style={st.header}>
            <Text style={t.heading}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <Text style={st.close}>Close</Text>
            </Pressable>
          </View>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: s(6) }}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const st = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 1000,
    elevation: 24,
  },
  wrap: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(20, 49, 43, 0.35)',
    zIndex: 0,
  },
  sheet: {
    backgroundColor: c.cream,
    borderTopLeftRadius: r.lg,
    borderTopRightRadius: r.lg,
    paddingHorizontal: s(5),
    paddingTop: s(3),
    maxHeight: '88%',
    borderTopWidth: 1,
    borderColor: c.line,
    zIndex: 1,
    elevation: 1,
  },
  handle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 99,
    backgroundColor: c.line,
    marginBottom: s(3),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: s(4),
  },
  close: {
    color: c.muted,
    fontSize: 15,
    fontWeight: '600',
  },
});
