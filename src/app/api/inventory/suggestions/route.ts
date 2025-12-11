import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'

// GET - 獲取產品名稱建議
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const query = searchParams.get('query') || ''

    // 從 products 表獲取唯一的產品名稱
    let productQuery = supabaseAdmin
      .from('products')
      .select('product_name, color, ip_category')
      .order('product_name')

    if (query) {
      productQuery = productQuery.ilike('product_name', `%${query}%`)
    }

    const { data: products, error } = await productQuery.limit(20)

    if (error) {
      throw error
    }

    // 格式化結果
    const suggestions = products?.map(p => ({
      product_name: p.product_name,
      color: p.color,
      ip_category: p.ip_category,
    })) || []

    return NextResponse.json(suggestions)
  } catch (error: any) {
    console.error('Error fetching product suggestions:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch suggestions' },
      { status: 500 }
    )
  }
}
