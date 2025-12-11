import { NextRequest, NextResponse } from 'next/server'
import { supabase } from '@/lib/supabase'

export async function POST(request: NextRequest) {
  try {
    const { userId, newRole } = await request.json()

    // 獲取當前用戶的 session
    const authHeader = request.headers.get('authorization')
    if (!authHeader) {
      return NextResponse.json({ error: '未授權' }, { status: 401 })
    }

    // 從 header 中提取 token
    const token = authHeader.replace('Bearer ', '')

    // 驗證 token 並獲取用戶
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      return NextResponse.json({ error: '無效的認證' }, { status: 401 })
    }

    // 檢查當前用戶是否為老闆
    const { data: currentUserProfile, error: profileError } = await supabase
      .from('user_profiles')
      .select('role')
      .eq('id', user.id)
      .single()

    if (profileError || !currentUserProfile) {
      return NextResponse.json({ error: '無法獲取用戶資料' }, { status: 500 })
    }

    if (currentUserProfile.role !== 'boss') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 })
    }

    // 更新目標用戶的角色
    const { error: updateError } = await supabase
      .from('user_profiles')
      .update({ role: newRole })
      .eq('id', userId)

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 })
    }

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Error updating role:', error)
    return NextResponse.json({ error: '更新失敗' }, { status: 500 })
  }
}
