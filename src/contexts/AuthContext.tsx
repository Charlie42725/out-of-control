'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { User as SupabaseUser } from '@supabase/supabase-js'

export type UserRole = 'boss' | 'employee'

interface UserProfile {
  id: string
  email: string
  role: UserRole
  display_name: string | null
  is_active: boolean
}

interface User {
  id: string
  email: string
  role: UserRole
  displayName: string | null
  isActive: boolean
}

interface AuthContextType {
  user: User | null
  loading: boolean
  signOut: () => Promise<void>
  signIn: (email: string, password: string) => Promise<void>
  signUp: (email: string, password: string, displayName?: string) => Promise<void>
  isBoss: boolean
  isEmployee: boolean
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signOut: async () => {},
  signIn: async () => {},
  signUp: async () => {},
  isBoss: false,
  isEmployee: false,
})

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // 從 user_profiles 獲取用戶資料
  const fetchUserProfile = async (authUser: SupabaseUser): Promise<User | null> => {
    try {
      const { data: profile, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', authUser.id)
        .single()

      // 如果找不到 profile，嘗試創建一個
      if (error && error.code === 'PGRST116') {
        console.log('Profile not found, creating new profile...')
        const { data: newProfile, error: insertError } = await supabase
          .from('user_profiles')
          .insert({
            id: authUser.id,
            email: authUser.email,
            role: 'employee',
            is_active: true,
          })
          .select()
          .single()

        if (insertError) {
          console.error('Error creating user profile:', insertError)
          throw new Error('無法創建用戶資料，請稍後再試')
        }

        if (!newProfile) {
          throw new Error('創建用戶資料失敗')
        }

        return {
          id: newProfile.id,
          email: newProfile.email || authUser.email || '',
          role: newProfile.role as UserRole,
          displayName: newProfile.display_name,
          isActive: newProfile.is_active,
        }
      }

      if (error) {
        console.error('Error fetching user profile:', error)
        throw new Error('獲取用戶資料失敗: ' + (error.message || '未知錯誤'))
      }

      if (!profile) {
        throw new Error('找不到用戶資料')
      }

      // 檢查帳戶是否被停用
      if (!profile.is_active) {
        throw new Error('您的帳戶已被停用，請聯繫管理員')
      }

      return {
        id: profile.id,
        email: profile.email || authUser.email || '',
        role: profile.role as UserRole,
        displayName: profile.display_name,
        isActive: profile.is_active,
      }
    } catch (error) {
      console.error('Error in fetchUserProfile:', error)
      throw error
    }
  }

  useEffect(() => {
    // 檢查當前 session
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user) {
        fetchUserProfile(session.user)
          .then(setUser)
          .catch((error) => {
            console.error('Failed to fetch user profile:', error)
            setUser(null)
          })
          .finally(() => setLoading(false))
      } else {
        setLoading(false)
      }
    })

    // 監聽 auth 狀態變化
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        try {
          const profile = await fetchUserProfile(session.user)
          setUser(profile)
        } catch (error) {
          console.error('Failed to fetch user profile:', error)
          setUser(null)
        }
      } else {
        setUser(null)
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  const signIn = async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      throw new Error(error.message || '登入失敗')
    }

    if (data.user) {
      const profile = await fetchUserProfile(data.user)
      if (!profile) {
        throw new Error('無法獲取用戶資料')
      }
      setUser(profile)
    }
  }

  const signUp = async (email: string, password: string, displayName?: string) => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          display_name: displayName,
        },
      },
    })

    if (error) {
      throw new Error(error.message || '註冊失敗')
    }

    if (data.user) {
      // 如果提供了 displayName，更新 user_profiles
      if (displayName) {
        await supabase
          .from('user_profiles')
          .update({ display_name: displayName })
          .eq('id', data.user.id)
      }

      const profile = await fetchUserProfile(data.user)
      if (profile) {
        setUser(profile)
      }
    }
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    if (error) {
      throw new Error(error.message || '登出失敗')
    }
    setUser(null)
  }

  const value = {
    user,
    loading,
    signOut,
    signIn,
    signUp,
    isBoss: user?.role === 'boss',
    isEmployee: user?.role === 'employee',
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}