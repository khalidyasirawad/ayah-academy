import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';

import type { Profile } from '@/lib/database.types';
import { requireSupabase, supabase, supabaseConfigurationReady } from '@/lib/supabase';

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  profileError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (input: SignUpInput) => Promise<boolean>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
};

export type SignUpInput = {
  fullName: string;
  email: string;
  password: string;
  institutionType: 'ayah' | 'external';
  state?: string;
  school?: string;
  gradeLevel?: string;
  phone?: string;
  teacherDetails?: { subject: string; workEmail: string; phone: string };
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(supabaseConfigurationReady);
  const [profileError, setProfileError] = useState<string | null>(null);
  const requestId = useRef(0);

  const syncSession = useCallback(async (nextSession: Session | null) => {
    const currentRequest = ++requestId.current;
    setSession(nextSession);
    setProfile(null);
    setProfileError(null);

    if (!nextSession || !supabase) {
      setLoading(false);
      return;
    }

    setLoading(true);
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', nextSession.user.id)
      .maybeSingle();

    if (currentRequest !== requestId.current) return;

    if (error) {
      setProfileError(`تعذّر تحميل ملفك المدرسي: ${error.message}`);
    } else if (!data) {
      setProfileError('لا يوجد ملف مدرسي لهذا الحساب. اطلب المساعدة من إدارة المدرسة.');
    } else {
      setProfile(data);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!supabase) {
      return;
    }

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setTimeout(() => {
        void syncSession(nextSession);
      }, 0);
    });

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setProfileError(`تعذّر استعادة جلسة الدخول: ${error.message}`);
        setLoading(false);
        return;
      }
      void syncSession(data.session);
    });

    return () => {
      requestId.current += 1;
      subscription.unsubscribe();
    };
  }, [syncSession]);

  const value: AuthContextValue = {
    session,
    profile,
    loading,
    profileError,
    async signIn(email, password) {
      const client = requireSupabase();
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async signUp(input) {
      const client = requireSupabase();
      const { data, error } = await client.auth.signUp({
        email: input.email,
        password: input.password,
        options: {
          data: {
            full_name: input.fullName,
            institution_type: input.institutionType,
            account_type: input.teacherDetails ? 'teacher' : 'student',
            ...(input.institutionType === 'external'
              ? {
                  external_state: input.state,
                  external_school: input.school,
                  grade_level: input.gradeLevel,
                  contact_phone: input.phone || null,
                }
              : {}),
            ...(input.teacherDetails
              ? {
                  teacher_subject: input.teacherDetails.subject,
                  teacher_work_email: input.teacherDetails.workEmail,
                  teacher_phone: input.teacherDetails.phone,
                }
              : {}),
          },
        },
      });
      if (error) throw error;
      return data.session === null;
    },
    async signOut() {
      const { error } = await requireSupabase().auth.signOut();
      if (error) throw error;
    },
    async resetPassword(email) {
      const { error } = await requireSupabase().auth.resetPasswordForEmail(email, {
        redirectTo: Linking.createURL('/reset-password'),
      });
      if (error) throw error;
    },
    async refreshProfile() {
      const activeSession = session;
      if (activeSession) await syncSession(activeSession);
    },
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('يجب استخدام useAuth داخل AuthProvider.');
  return context;
}
