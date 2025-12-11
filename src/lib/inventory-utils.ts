import { supabaseAdmin } from './supabase'
import { Database } from './database.types'

type Product = Database['public']['Tables']['products']['Row']
type StockIn = Database['public']['Tables']['stock_in']['Insert']

/**
 * 處理進貨並更新庫存
 */
export async function processStockIn(stockInData: StockIn) {
  try {
    // 1. 插入進貨記錄
    const { data: stockIn, error: stockInError } = await supabaseAdmin
      .from('stock_in')
      .insert([stockInData])
      .select()
      .single()

    if (stockInError) {
      throw new Error(`插入進貨記錄失敗: ${stockInError.message}`)
    }

    // 2. 查找或創建產品
    let productQuery = supabaseAdmin
      .from('products')
      .select('*')
      .eq('product_name', stockInData.product_name)

    // 正確處理 null 值匹配
    if (stockInData.color) {
      productQuery = productQuery.eq('color', stockInData.color)
    } else {
      productQuery = productQuery.is('color', null)
    }

    const { data: existingProduct, error: findError } = await productQuery.maybeSingle()

    if (findError) {
      throw new Error(`查詢產品失敗: ${findError.message}`)
    }

    let productId: number
    let previousStock = 0
    let previousTotalCostValue = 0

    if (existingProduct) {
      // 產品已存在，更新庫存
      productId = existingProduct.id
      previousStock = existingProduct.total_stock
      previousTotalCostValue = existingProduct.total_cost_value

      const newTotalStock = previousStock + stockInData.total_quantity

      // 查詢該產品的所有進貨記錄，計算總進貨成本和數量
      let stockInQuery = supabaseAdmin
        .from('stock_in')
        .select('total_cost, total_quantity')
        .eq('product_name', existingProduct.product_name)

      if (existingProduct.color) {
        stockInQuery = stockInQuery.eq('color', existingProduct.color)
      } else {
        stockInQuery = stockInQuery.is('color', null)
      }

      const { data: allStockIns } = await stockInQuery

      // 計算總進貨成本和數量（包含所有進貨記錄）
      let totalStockInCost = 0
      let totalStockInQty = 0

      allStockIns?.forEach(si => {
        totalStockInCost += si.total_cost || 0
        totalStockInQty += si.total_quantity || 0
      })

      // 計算新的平均成本（基於總進貨數量，而非當前庫存）
      const newAvgUnitCost = totalStockInQty > 0 ? totalStockInCost / totalStockInQty : 0

      // 當前庫存的成本價值 = 當前庫存數量 × 平均成本
      const newTotalCostValue = newTotalStock * newAvgUnitCost

      // 更新產品
      const { error: updateError } = await supabaseAdmin
        .from('products')
        .update({
          total_stock: newTotalStock,
          avg_unit_cost: newAvgUnitCost,
          total_cost_value: newTotalCostValue,
        })
        .eq('id', productId)

      if (updateError) {
        throw new Error(`更新產品失敗: ${updateError.message}`)
      }

    } else {
      // 創建新產品
      const { data: newProduct, error: insertError } = await supabaseAdmin
        .from('products')
        .insert([{
          product_name: stockInData.product_name,
          color: stockInData.color,
          ip_category: stockInData.ip_category,
          total_stock: stockInData.total_quantity,
          avg_unit_cost: stockInData.unit_cost,
          total_cost_value: stockInData.total_cost,
        }])
        .select()
        .single()

      if (insertError) {
        throw new Error(`創建產品失敗: ${insertError.message}`)
      }

      productId = newProduct.id
    }

    // 3. 記錄庫存異動
    const { error: movementError } = await supabaseAdmin
      .from('inventory_movements')
      .insert([{
        product_id: productId,
        movement_type: 'stock_in' as const,
        quantity: stockInData.total_quantity,
        previous_total: previousStock,
        current_total: previousStock + stockInData.total_quantity,
        reference_type: 'stock_in',
        reference_id: stockIn.id,
        note: `進貨: ${stockInData.product_name}`,
        created_by: stockInData.created_by,
      }])

    if (movementError) {
      console.error('記錄庫存異動失敗:', movementError)
    }

    return {
      success: true,
      stockIn,
      productId,
    }

  } catch (error: any) {
    console.error('處理進貨失敗:', error)
    throw error
  }
}

/**
 * 處理銷售並扣減庫存
 */
export async function processSale(saleData: {
  date?: string
  product_id: number
  product_name: string
  channel?: '實體' | '網路' | null
  shipping_method?: '現場' | '店到店' | '宅配' | null
  payment_method?: '信用卡' | 'Line Pay' | 'Apple Pay' | 'ATM 轉帳' | '現金' | null
  unit_price: number
  quantity: number
  total_amount: number
  cost_of_goods_sold?: number | null
  note?: string | null
  created_by?: string | null
}) {
  try {
    // 1. 查詢產品當前庫存
    const { data: product, error: productError } = await supabaseAdmin
      .from('products')
      .select('*')
      .eq('id', saleData.product_id)
      .single()

    if (productError || !product) {
      throw new Error(`找不到產品: ${saleData.product_id}`)
    }

    // 2. 檢查庫存是否足夠
    if (product.total_stock < saleData.quantity) {
      throw new Error(`庫存不足: ${saleData.product_name} - 可用: ${product.total_stock}, 需要: ${saleData.quantity}`)
    }

    // 3. 計算銷售成本
    const costOfGoodsSold = product.avg_unit_cost * saleData.quantity

    // 防禦性檢查：禁止銷售成本為 0 的產品
    if (costOfGoodsSold === 0) {
      throw new Error(
        `無法銷售：產品「${saleData.product_name}」的平均成本為 0。\n` +
        `這通常表示產品尚未進貨或進貨記錄未正確處理。\n` +
        `請先新增進貨記錄，確保產品有正確的成本後再進行銷售。\n` +
        `當前產品狀態：庫存 ${product.total_stock}，平均成本 $${product.avg_unit_cost}`
      )
    }

    // 將計算出的 COGS 加入銷售數據（如果未提供）
    if (saleData.cost_of_goods_sold === undefined || saleData.cost_of_goods_sold === null) {
      saleData.cost_of_goods_sold = costOfGoodsSold
    }

    // 4. 插入銷售記錄
    const { data: sale, error: saleError } = await supabaseAdmin
      .from('sales')
      .insert([saleData])
      .select()
      .single()

    if (saleError) {
      throw new Error(`插入銷售記錄失敗: ${saleError.message}`)
    }

    // 5. 扣減庫存
    const newTotalStock = product.total_stock - saleData.quantity

    // 平均成本保持不變
    const newAvgUnitCost = product.avg_unit_cost

    // total_cost_value = 新庫存數量 × 平均成本
    const newTotalCostValue = newTotalStock * newAvgUnitCost

    const { error: updateError } = await supabaseAdmin
      .from('products')
      .update({
        total_stock: newTotalStock,
        avg_unit_cost: newAvgUnitCost,
        total_cost_value: newTotalCostValue,
      })
      .eq('id', saleData.product_id)

    if (updateError) {
      throw new Error(`更新庫存失敗: ${updateError.message}`)
    }

    // 6. 記錄庫存異動
    const { error: movementError } = await supabaseAdmin
      .from('inventory_movements')
      .insert([{
        product_id: saleData.product_id,
        movement_type: 'sale',
        quantity: -saleData.quantity,  // 負數表示減少
        previous_total: product.total_stock,
        current_total: newTotalStock,
        reference_type: 'sale',
        reference_id: sale.id,
        note: `銷售: ${saleData.product_name}`,
        created_by: saleData.created_by,
      }])

    if (movementError) {
      console.error('記錄庫存異動失敗:', movementError)
    }

    return {
      success: true,
      sale,
      previousStock: product.total_stock,
      newStock: newTotalStock,
    }

  } catch (error: any) {
    console.error('處理銷售失敗:', error)
    throw error
  }
}

/**
 * 查詢產品 (支援模糊搜尋)
 */
export async function findProduct(params: {
  product_name: string
  color?: string | null
}) {
  let query = supabaseAdmin
    .from('products')
    .select('*')

  // 精確匹配
  query = query.eq('product_name', params.product_name)

  // 正確處理 null 值匹配
  if (params.color) {
    query = query.eq('color', params.color)
  } else {
    query = query.is('color', null)
  }

  const { data, error } = await query.maybeSingle()

  if (error) {
    throw new Error(`查詢產品失敗: ${error.message}`)
  }

  return data
}

/**
 * 查詢產品列表
 */
export async function getProducts() {
  const { data, error } = await supabaseAdmin
    .from('products')
    .select('*')
    .order('updated_at', { ascending: false })

  if (error) {
    throw new Error(`查詢產品列表失敗: ${error.message}`)
  }

  return data
}
