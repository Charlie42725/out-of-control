'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { supabase } from '@/lib/supabase'
import ProtectedLayout from '@/components/ProtectedLayout'

interface UserProfile {
  id: string
  email: string
  role: 'boss' | 'employee'
  display_name: string | null
  is_active: boolean
  created_at: string
}

export default function UsersPage() {
  const { user, isBoss } = useAuth()
  const router = useRouter()
  const [users, setUsers] = useState<UserProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  useEffect(() => {
    // 如果不是老闆，重定向到首頁
    if (user && !isBoss) {
      router.push('/')
    }
  }, [user, isBoss, router])

  useEffect(() => {
    if (isBoss) {
      fetchUsers()
    }
  }, [isBoss])

  const fetchUsers = async () => {
    try {
      setLoading(true)
      setError('')

      console.log('Fetching users...')

      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .order('created_at', { ascending: false })

      console.log('Supabase response:', { data, error })

      if (error) {
        console.error('Supabase error:', error)
        throw new Error(`資料庫錯誤: ${error.message} (代碼: ${error.code})`)
      }

      if (!data) {
        console.warn('No data returned from user_profiles')
        setUsers([])
      } else {
        console.log(`成功獲取 ${data.length} 位用戶`)
        setUsers(data)
      }
    } catch (err) {
      console.error('Error fetching users:', err)
      const errorMessage = err instanceof Error ? err.message : '獲取用戶列表失敗'
      setError(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  const handleRoleChange = async (userId: string, newRole: 'boss' | 'employee') => {
    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({ role: newRole })
        .eq('id', userId)

      if (error) throw error

      setSuccessMessage('用戶角色已更新')
      setTimeout(() => setSuccessMessage(''), 3000)
      fetchUsers()
    } catch (err) {
      console.error('Error updating role:', err)
      setError(err instanceof Error ? err.message : '更新角色失敗')
      setTimeout(() => setError(''), 3000)
    }
  }

  const handleToggleActive = async (userId: string, isActive: boolean) => {
    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({ is_active: !isActive })
        .eq('id', userId)

      if (error) throw error

      setSuccessMessage(`用戶已${!isActive ? '啟用' : '停用'}`)
      setTimeout(() => setSuccessMessage(''), 3000)
      fetchUsers()
    } catch (err) {
      console.error('Error toggling active status:', err)
      setError(err instanceof Error ? err.message : '更新狀態失敗')
      setTimeout(() => setError(''), 3000)
    }
  }

  const handleUpdateDisplayName = async (userId: string, currentName: string | null) => {
    const newName = prompt('請輸入新的顯示名稱', currentName || '')
    if (newName === null) return // 用戶取消

    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({ display_name: newName || null })
        .eq('id', userId)

      if (error) throw error

      setSuccessMessage('顯示名稱已更新')
      setTimeout(() => setSuccessMessage(''), 3000)
      fetchUsers()
    } catch (err) {
      console.error('Error updating display name:', err)
      setError(err instanceof Error ? err.message : '更新顯示名稱失敗')
      setTimeout(() => setError(''), 3000)
    }
  }

  if (!isBoss) {
    return null
  }

  return (
    <ProtectedLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">用戶管理</h1>
          <div className="text-sm text-gray-600 dark:text-gray-400">
            共 {users.length} 位用戶
          </div>
        </div>

        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 px-4 py-3 rounded-md">
            {error}
          </div>
        )}

        {successMessage && (
          <div className="bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 text-green-600 dark:text-green-400 px-4 py-3 rounded-md">
            {successMessage}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600 dark:border-indigo-400 mx-auto"></div>
              <p className="mt-4 text-gray-600 dark:text-gray-400">載入用戶資料中...</p>
            </div>
          </div>
        ) : (
          <div className="bg-white dark:bg-gray-800 shadow-md rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                <thead className="bg-gray-50 dark:bg-gray-900">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      用戶
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      角色
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      狀態
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      註冊時間
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                      操作
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                  {users.map((userProfile) => (
                    <tr key={userProfile.id} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <div className="flex items-center">
                          <div className="flex-shrink-0 h-10 w-10 rounded-full bg-indigo-600 flex items-center justify-center text-white font-semibold">
                            {(userProfile.display_name || userProfile.email).charAt(0).toUpperCase()}
                          </div>
                          <div className="ml-4">
                            <div className="text-sm font-medium text-gray-900 dark:text-gray-100">
                              {userProfile.display_name || '未設定'}
                            </div>
                            <div className="text-sm text-gray-500 dark:text-gray-400">
                              {userProfile.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <select
                          value={userProfile.role}
                          onChange={(e) => handleRoleChange(userProfile.id, e.target.value as 'boss' | 'employee')}
                          className="text-sm border border-gray-300 dark:border-gray-600 rounded-md px-3 py-1.5 bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-indigo-500 focus:border-indigo-500"
                          disabled={userProfile.id === user?.id}
                        >
                          <option value="employee">員工</option>
                          <option value="boss">老闆</option>
                        </select>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                          userProfile.is_active
                            ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-400'
                            : 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-400'
                        }`}>
                          {userProfile.is_active ? '啟用' : '停用'}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400">
                        {new Date(userProfile.created_at).toLocaleDateString('zh-TW', {
                          year: 'numeric',
                          month: '2-digit',
                          day: '2-digit',
                        })}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium space-x-2">
                        <button
                          onClick={() => handleUpdateDisplayName(userProfile.id, userProfile.display_name)}
                          className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300"
                        >
                          編輯名稱
                        </button>
                        {userProfile.id !== user?.id && (
                          <button
                            onClick={() => handleToggleActive(userProfile.id, userProfile.is_active)}
                            className={`${
                              userProfile.is_active
                                ? 'text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300'
                                : 'text-green-600 dark:text-green-400 hover:text-green-900 dark:hover:text-green-300'
                            }`}
                          >
                            {userProfile.is_active ? '停用' : '啟用'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {users.length === 0 && !error && (
              <div className="text-center py-12">
                <svg className="w-16 h-16 mx-auto text-gray-400 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
                <p className="text-gray-500 dark:text-gray-400 text-lg mb-2">
                  目前沒有用戶
                </p>
                <p className="text-gray-400 dark:text-gray-500 text-sm">
                  用戶註冊後會自動出現在這裡
                </p>
                <button
                  onClick={fetchUsers}
                  className="mt-4 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                >
                  重新載入
                </button>
              </div>
            )}
          </div>
        )}

        <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4">
          <h3 className="text-sm font-medium text-blue-900 dark:text-blue-300 mb-2">提示</h3>
          <ul className="text-sm text-blue-700 dark:text-blue-400 space-y-1 list-disc list-inside">
            <li>您可以更改用戶的角色（老闆或員工）</li>
            <li>停用的用戶將無法登入系統</li>
            <li>您不能停用自己的帳戶</li>
            <li>新註冊的用戶預設為「員工」角色</li>
          </ul>
        </div>
      </div>
    </ProtectedLayout>
  )
}
