'use client'

import { useState } from 'react'
import { supabase } from '@/lib/supabase'

export default function TestSupabasePage() {
  const [result, setResult] = useState<any>(null)
  const [loading, setLoading] = useState(false)

  const testAuth = async () => {
    setLoading(true)
    try {
      const { data: { session }, error } = await supabase.auth.getSession()
      setResult({
        type: 'auth',
        session: session ? {
          user_id: session.user.id,
          email: session.user.email,
          role: session.user.role,
        } : null,
        error: error?.message
      })
    } catch (err) {
      setResult({ type: 'auth', error: String(err) })
    } finally {
      setLoading(false)
    }
  }

  const testUserProfiles = async () => {
    setLoading(true)
    try {
      console.log('開始查詢 user_profiles...')

      const startTime = Date.now()

      const { data, error, count } = await supabase
        .from('user_profiles')
        .select('*', { count: 'exact' })

      const duration = Date.now() - startTime

      console.log('查詢完成，耗時:', duration, 'ms')

      setResult({
        type: 'user_profiles',
        data,
        error: error ? {
          message: error.message,
          code: error.code,
          details: error.details,
          hint: error.hint
        } : null,
        count,
        duration
      })
    } catch (err) {
      console.error('查詢錯誤:', err)
      setResult({
        type: 'user_profiles',
        error: err instanceof Error ? {
          message: err.message,
          stack: err.stack
        } : String(err)
      })
    } finally {
      setLoading(false)
    }
  }

  const testDirectQuery = async () => {
    setLoading(true)
    try {
      console.log('執行原始 SQL 查詢...')

      const { data, error } = await supabase.rpc('exec_sql', {
        query: 'SELECT COUNT(*) as count FROM public.user_profiles'
      })

      setResult({
        type: 'direct_sql',
        data,
        error: error ? {
          message: error.message,
          code: error.code
        } : null
      })
    } catch (err) {
      setResult({
        type: 'direct_sql',
        error: String(err)
      })
    } finally {
      setLoading(false)
    }
  }

  const testRLS = async () => {
    setLoading(true)
    try {
      // 測試不同的查詢
      const tests = []

      // 測試 1: 基本查詢
      const test1 = await supabase.from('user_profiles').select('count', { count: 'exact', head: true })
      tests.push({ name: 'Count query', result: test1 })

      // 測試 2: 單行查詢
      const test2 = await supabase.from('user_profiles').select('*').limit(1).single()
      tests.push({ name: 'Single row', result: test2 })

      // 測試 3: 多行查詢
      const test3 = await supabase.from('user_profiles').select('*').limit(5)
      tests.push({ name: 'Multiple rows', result: test3 })

      setResult({
        type: 'rls_tests',
        tests: tests.map(t => ({
          name: t.name,
          success: !t.result.error,
          error: t.result.error?.message,
          count: t.result.count,
          dataLength: t.result.data ? (Array.isArray(t.result.data) ? t.result.data.length : 1) : 0
        }))
      })
    } catch (err) {
      setResult({
        type: 'rls_tests',
        error: String(err)
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold mb-6 text-gray-900 dark:text-gray-100">
          Supabase 測試工具
        </h1>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <button
            onClick={testAuth}
            disabled={loading}
            className="px-4 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50"
          >
            測試認證
          </button>

          <button
            onClick={testUserProfiles}
            disabled={loading}
            className="px-4 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
          >
            測試 user_profiles 查詢
          </button>

          <button
            onClick={testRLS}
            disabled={loading}
            className="px-4 py-3 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
          >
            測試 RLS 政策
          </button>

          <button
            onClick={() => setResult(null)}
            className="px-4 py-3 bg-gray-600 text-white rounded-lg hover:bg-gray-700"
          >
            清除結果
          </button>
        </div>

        {loading && (
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-300 dark:border-yellow-700 p-4 rounded-lg mb-6">
            <div className="flex items-center">
              <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-yellow-600 mr-3"></div>
              <p className="text-yellow-800 dark:text-yellow-300">執行中...</p>
            </div>
          </div>
        )}

        {result && (
          <div className="bg-white dark:bg-gray-800 p-6 rounded-lg shadow-lg">
            <h2 className="text-xl font-semibold mb-4 text-gray-900 dark:text-gray-100">
              測試結果: {result.type}
            </h2>
            <pre className="bg-gray-100 dark:bg-gray-900 p-4 rounded overflow-auto text-sm text-gray-800 dark:text-gray-200">
              {JSON.stringify(result, null, 2)}
            </pre>
          </div>
        )}

        <div className="mt-6 bg-blue-50 dark:bg-blue-900/20 border border-blue-300 dark:border-blue-700 p-4 rounded-lg">
          <h3 className="font-semibold text-blue-900 dark:text-blue-300 mb-2">使用說明</h3>
          <ul className="text-sm text-blue-800 dark:text-blue-400 space-y-1 list-disc list-inside">
            <li><strong>測試認證</strong>: 檢查當前登入狀態</li>
            <li><strong>測試 user_profiles 查詢</strong>: 嘗試查詢所有用戶</li>
            <li><strong>測試 RLS 政策</strong>: 執行多個查詢測試權限</li>
          </ul>
        </div>
      </div>
    </div>
  )
}
