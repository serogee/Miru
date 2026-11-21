import type { Preferences, Profile } from '../../../shared/contracts';
import { supabase } from './supabase';

export const defaultPreferences: Preferences = {
    weekStartsOn: 1,
    reducedMotion: false,
    suggestions: false,
    autoAdvance: true,
};

export const defaultProfile: Profile = {
    displayName: '',
    dateOfBirth: null,
    referenceSex: null,
    height: null,
    weight: null,
    measuredOn: null,
    provenance: 'unknown',
};

export async function getProfile(userId: string): Promise<Profile> {
    const { data, error } = await supabase
        .from('profiles')
        .select('data')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    return data
        ? ({ ...defaultProfile, ...data.data } as Profile)
        : defaultProfile;
}

export async function setProfile(
    userId: string,
    profile: Profile,
): Promise<void> {
    const { error } = await supabase.from('profiles').upsert(
        {
            user_id: userId,
            data: profile,
            updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
    );
    if (error) throw error;
}

export async function getSettings(userId: string): Promise<Preferences> {
    const { data, error } = await supabase
        .from('user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();
    if (error) throw error;
    if (!data) return defaultPreferences;
    return {
        weekStartsOn: data.week_starts_on,
        reducedMotion: data.reduced_motion,
        suggestions: data.suggestions,
        autoAdvance: data.auto_advance,
    };
}

export async function setSettings(
    userId: string,
    preferences: Preferences,
): Promise<void> {
    const { error } = await supabase.from('user_settings').upsert(
        {
            user_id: userId,
            week_starts_on: preferences.weekStartsOn,
            reduced_motion: preferences.reducedMotion,
            suggestions: preferences.suggestions,
            auto_advance: preferences.autoAdvance,
            updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' },
    );
    if (error) throw error;
}
