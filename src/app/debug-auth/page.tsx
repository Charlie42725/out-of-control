'use client'

import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase'

export default function DebugAuthPage() {
  const [session, setSession] = useState<any>(null)
  const [profile, setProfile] = useState<any>(null)
  const [error, setError] = useState<string>('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = async () => {
    try {
      setLoading(true)
      setError('')

      // 1. 檢查 session
      const { data: { session }, error: sessionError } = await supabase.auth.getSession()

      if (sessionError) {
        setError('Session Error: ' + sessionError.message)
        return
      }

      setSession(session)

      // 2. 如果有 session，檢查 profile
      if (session?.user) {
        const { data: profile, error: profileError } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', session.user.id)
          .single()

        if (profileError) {
          setError('Profile Error: ' + profileError.message + ' (Code: ' + profileError.code + ')')
        } else {
          setProfile(profile)
        }
      }
    } catch (err) {
      setError('Unexpected Error: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setLoading(false)
    }
  }

  const testLogin = async () => {
    const email = prompt('輸入測試 Email:')
    const password = prompt('輸入測試 Password:')

    if (!email || !password) return

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        alert('登入失敗: ' + error.message)
      } else {
        alert('登入成功！')
        checkAuth()
      }
    } catch (err) {
      alert('錯誤: ' + (err instanceof Error ? err.message : String(err)))
    }
  }

  const testSignOut = async () => {
    try {
      await supabase.auth.signOut()
      alert('登出成功！')
      checkAuth()
    } catch (err) {
      alert('登出失敗: ' + (err instanceof Error ? err.message : String(err)))
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-6 text-gray-900 dark:text-gray-100">
          認證系統診斷
        </h1>

        <div className="space-y-6">
          {/* 控制按鈕 */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
              操作
            </h2>
            <div className="flex gap-4">
              <button
                onClick={checkAuth}
                className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
              >
                重新檢查
              </button>
              <button
                onClick={testLogin}
                className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700"
              >
                測試登入
              </button>
              <button
                onClick={testSignOut}
                className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
              >
                登出
              </button>
            </div>
          </div>

          {/* 錯誤訊息 */}
          {error && (
            <div className="bg-red-50 dark:bg-red-900/20 border border-red-300 dark:border-red-700 p-4 rounded-lg">
              <h3 className="font-semibold text-red-800 dark:text-red-300 mb-2">錯誤</h3>
              <p className="text-red-700 dark:text-red-400 font-mono text-sm">{error}</p>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-300 dark:border-blue-700 p-4 rounded-lg">
              <p className="text-blue-700 dark:text-blue-400">載入中...</p>
            </div>
          )}

          {/* Session 資訊 */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
              Session 狀態
            </h2>
            {session ? (
              <div className="space-y-2">
                <p className="text-green-600 dark:text-green-400 font-semibold">✓ 已登入</p>
                <div className="bg-gray-100 dark:bg-gray-700 p-4 rounded overflow-auto">
                  <pre className="text-sm text-gray-800 dark:text-gray-200">
                    {JSON.stringify({
                      user_id: session.user.id,
                      email: session.user.email,
                      created_at: session.user.created_at,
                    }, null, 2)}
                  </pre>
                </div>
              </div>
            ) : (
              <p className="text-red-600 dark:text-red-400">✗ 未登入</p>
            )}
          </div>

          {/* Profile 資訊 */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
              User Profile 狀態
            </h2>
            {profile ? (
              <div className="space-y-2">
                <p className="text-green-600 dark:text-green-400 font-semibold">✓ Profile 存在</p>
                <div className="bg-gray-100 dark:bg-gray-700 p-4 rounded overflow-auto">
                  <pre className="text-sm text-gray-800 dark:text-gray-200">
                    {JSON.stringify(profile, null, 2)}
                  </pre>
                </div>
              </div>
            ) : session ? (
              <p className="text-yellow-600 dark:text-yellow-400">⚠ 有 Session 但沒有 Profile</p>
            ) : (
              <p className="text-gray-600 dark:text-gray-400">需要先登入</p>
            )}
          </div>

          {/* 環境變數檢查 */}
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
              環境變數檢查
            </h2>
            <div className="space-y-2">
              <p className="text-gray-700 dark:text-gray-300">
                NEXT_PUBLIC_SUPABASE_URL: {' '}
                <span className={process.env.NEXT_PUBLIC_SUPABASE_URL ? 'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_SUPABASE_URL ? '✓ 已設置' : '✗ 未設置'}
                </span>
              </p>
              <p className="text-gray-700 dark:text-gray-300">
                NEXT_PUBLIC_SUPABASE_ANON_KEY: {' '}
                <span className={process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? 'text-green-600' : 'text-red-600'}>
                  {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ? '✓ 已設置' : '✗ 未設置'}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
