import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase'
import { processStockIn } from '@/lib/inventory-utils'
import { updateProductSalesCOGS, logCOGSUpdate } from '@/lib/update-sales-cogs'

// GET - 查詢進貨記錄
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const limit = searchParams.get('limit') || '50'

    const { data, error } = await supabaseAdmin
      .from('stock_in')
      .select('*')
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(parseInt(limit))

    if (error) {
      throw error
    }

    return NextResponse.json(data)
  } catch (error: any) {
    console.error('Error fetching stock-in records:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to fetch stock-in records' },
      { status: 500 }
    )
  }
}

// POST - 創建進貨記錄
export async function POST(request: Request) {
  try {
    const body = await request.json()

    const {
      date,
      order_type,
      product_name,
      color,
      ip_category,
      total_quantity,
      unit_cost,
      note,
      created_by = 'system',
    } = body

    // 驗證必填欄位
    if (!order_type || !product_name || !unit_cost || !total_quantity) {
      return NextResponse.json(
        { error: '缺少必填欄位: order_type, product_name, unit_cost, total_quantity' },
        { status: 400 }
      )
    }

    if (total_quantity <= 0) {
      return NextResponse.json(
        { error: '總數量必須大於 0' },
        { status: 400 }
      )
    }

    const total_cost = unit_cost * total_quantity

    // 處理進貨
    const result = await processStockIn({
      date: date || new Date().toISOString().split('T')[0],
      order_type,
      product_name,
      color: color || null,
      ip_category: ip_category || null,
      total_quantity,
      unit_cost: parseFloat(unit_cost),
      total_cost,
      note: note || null,
      created_by,
    })

    return NextResponse.json({
      success: true,
      data: result,
      message: `進貨成功: ${product_name} x ${total_quantity}`,
    })

  } catch (error: any) {
    console.error('Error creating stock-in:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to create stock-in' },
      { status: 500 }
    )
  }
}

// DELETE - 刪除進貨記錄並回退庫存
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')
    const force = searchParams.get('force') === 'true'

    if (!id) {
      return NextResponse.json(
        { error: '缺少進貨記錄 ID' },
        { status: 400 }
      )
    }

    // 1. 查詢進貨記錄
    const { data: stockInRecord, error: fetchError } = await supabaseAdmin
      .from('stock_in')
      .select('*')
      .eq('id', parseInt(id))
      .single()

    if (fetchError || !stockInRecord) {
      return NextResponse.json(
        { error: '找不到進貨記錄' },
        { status: 404 }
      )
    }

    // 2. 查詢對應的產品
    let query = supabaseAdmin
      .from('products')
      .select('*')
      .eq('product_name', stockInRecord.product_name)

    if (stockInRecord.color) {
      query = query.eq('color', stockInRecord.color)
    } else {
      query = query.is('color', null)
    }

    const { data: product, error: productError } = await query.single()

    // 如果找不到產品（可能已被刪除）
    if (productError || !product) {
      if (force) {
        const { error: deleteError } = await supabaseAdmin
          .from('stock_in')
          .delete()
          .eq('id', parseInt(id))

        if (deleteError) {
          throw deleteError
        }

        return NextResponse.json({
          success: true,
          message: `已強制刪除進貨記錄（對應產品已不存在，無法回退庫存）: ${stockInRecord.product_name} x ${stockInRecord.total_quantity}`,
        })
      }

      return NextResponse.json(
        {
          error: '找不到對應的產品，可能已被刪除。如需強制刪除請加上 force=true 參數',
          canForceDelete: true
        },
        { status: 404 }
      )
    }

    // 3. 檢查總庫存是否足夠
    const newTotalStock = product.total_stock - stockInRecord.total_quantity

    if (newTotalStock < 0) {
      return NextResponse.json(
        { error: `無法刪除: 總庫存不足 (當前總庫存: ${product.total_stock}, 需要回退: ${stockInRecord.total_quantity})` },
        { status: 400 }
      )
    }

    // 4. 查詢刪除後剩餘的所有進貨記錄
    let stockInQuery = supabaseAdmin
      .from('stock_in')
      .select('total_cost, total_quantity')
      .eq('product_name', product.product_name)
      .neq('id', parseInt(id))

    if (product.color) {
      stockInQuery = stockInQuery.eq('color', product.color)
    } else {
      stockInQuery = stockInQuery.is('color', null)
    }

    const { data: remainingStockIns } = await stockInQuery
    const totalStockInCost = remainingStockIns?.reduce((sum, s) => sum + (s.total_cost || 0), 0) || 0
    const totalStockInQty = remainingStockIns?.reduce((sum, s) => sum + (s.total_quantity || 0), 0) || 0

    // 計算新的平均成本（基於剩餘進貨）
    const newAvgUnitCost = totalStockInQty > 0 ? totalStockInCost / totalStockInQty : 0

    // 5. 更新產品的庫存和平均成本
    const { error: updateError } = await supabaseAdmin
      .from('products')
      .update({
        total_stock: newTotalStock,
        avg_unit_cost: newAvgUnitCost,
        updated_at: new Date().toISOString(),
      })
      .eq('id', product.id)

    if (updateError) {
      throw updateError
    }

    // 6. 調用 updateProductSalesCOGS 來重新計算 COGS 和 total_cost_value
    const oldAvgCost = product.avg_unit_cost
    const { updated } = await updateProductSalesCOGS(product.id, newAvgUnitCost, totalStockInCost)

    if (updated > 0) {
      await logCOGSUpdate(
        product.id,
        'stock_in_deletion',
        parseInt(id),
        oldAvgCost,
        newAvgUnitCost,
        updated
      )
    }

    // 7. 記錄庫存異動
    await supabaseAdmin
      .from('inventory_movements')
      .insert({
        product_id: product.id,
        movement_type: 'adjustment',
        quantity: -stockInRecord.total_quantity,
        previous_total: product.total_stock,
        current_total: newTotalStock,
        reference_type: 'stock_in_deletion',
        reference_id: parseInt(id),
        note: `刪除進貨記錄 #${id}: ${stockInRecord.product_name}`,
      })

    // 8. 刪除進貨記錄
    const { error: deleteError } = await supabaseAdmin
      .from('stock_in')
      .delete()
      .eq('id', parseInt(id))

    if (deleteError) {
      throw deleteError
    }

    return NextResponse.json({
      success: true,
      message: `已刪除進貨記錄並回退庫存: ${stockInRecord.product_name} x ${stockInRecord.total_quantity}`,
    })

  } catch (error: any) {
    console.error('Error deleting stock-in:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to delete stock-in' },
      { status: 500 }
    )
  }
}

// PUT - 更新進貨記錄
export async function PUT(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const id = searchParams.get('id')

    if (!id) {
      return NextResponse.json(
        { error: '缺少進貨記錄 ID' },
        { status: 400 }
      )
    }

    const body = await request.json()
    const {
      date,
      order_type,
      unit_cost,
      note,
      total_quantity,
    } = body

    // 1. 先查詢進貨記錄獲取完整資訊
    const { data: stockInRecord, error: fetchError } = await supabaseAdmin
      .from('stock_in')
      .select('*')
      .eq('id', parseInt(id))
      .single()

    if (fetchError || !stockInRecord) {
      return NextResponse.json(
        { error: '找不到進貨記錄' },
        { status: 404 }
      )
    }

    const updateData: any = {}

    if (date) updateData.date = date
    if (order_type) updateData.order_type = order_type
    if (note !== undefined) updateData.note = note

    // 2. 查詢對應的產品
    let productQuery = supabaseAdmin
      .from('products')
      .select('*')
      .eq('product_name', stockInRecord.product_name)

    if (stockInRecord.color) {
      productQuery = productQuery.eq('color', stockInRecord.color)
    } else {
      productQuery = productQuery.is('color', null)
    }

    const { data: product } = await productQuery.single()

    if (!product) {
      return NextResponse.json(
        { error: '找不到對應的產品' },
        { status: 404 }
      )
    }

    // 處理數量變更
    let newTotalQuantity = stockInRecord.total_quantity
    let quantityDifference = 0

    if (total_quantity !== undefined) {
      newTotalQuantity = total_quantity

      if (newTotalQuantity <= 0) {
        return NextResponse.json(
          { error: '總數量必須大於 0' },
          { status: 400 }
        )
      }

      quantityDifference = newTotalQuantity - stockInRecord.total_quantity
      updateData.total_quantity = newTotalQuantity

      // 更新產品庫存
      const newProductTotalStock = product.total_stock + quantityDifference

      if (newProductTotalStock < 0) {
        return NextResponse.json(
          { error: '無法更新: 總庫存將變為負數' },
          { status: 400 }
        )
      }

      // 計算新的成本
      const finalUnitCost = unit_cost !== undefined ? parseFloat(unit_cost) : stockInRecord.unit_cost
      const newTotalCost = finalUnitCost * newTotalQuantity

      updateData.unit_cost = finalUnitCost
      updateData.total_cost = newTotalCost

      // 完全重算平均成本
      let stockInQueryForCost = supabaseAdmin
        .from('stock_in')
        .select('id, total_cost, total_quantity')
        .eq('product_name', product.product_name)

      if (product.color) {
        stockInQueryForCost = stockInQueryForCost.eq('color', product.color)
      } else {
        stockInQueryForCost = stockInQueryForCost.is('color', null)
      }

      const { data: allStockInsForCost } = await stockInQueryForCost

      // 計算總進貨成本和數量（包含當前修改）
      let totalStockInCostCalc = 0
      let totalStockInQtyCalc = 0

      allStockInsForCost?.forEach(si => {
        if (si.id === parseInt(id)) {
          totalStockInCostCalc += newTotalCost
          totalStockInQtyCalc += newTotalQuantity
        } else {
          totalStockInCostCalc += si.total_cost || 0
          totalStockInQtyCalc += si.total_quantity || 0
        }
      })

      // 計算新的平均成本（基於總進貨）
      const newAvgUnitCost = totalStockInQtyCalc > 0 ? totalStockInCostCalc / totalStockInQtyCalc : 0

      // 先更新產品的庫存和平均成本
      await supabaseAdmin
        .from('products')
        .update({
          total_stock: newProductTotalStock,
          avg_unit_cost: newAvgUnitCost,
          updated_at: new Date().toISOString(),
        })
        .eq('id', product.id)

      // 調用 updateProductSalesCOGS 來重新計算 COGS 和 total_cost_value
      const oldAvgCost = product.avg_unit_cost
      const { updated } = await updateProductSalesCOGS(product.id, newAvgUnitCost, totalStockInCostCalc)

      if (updated > 0) {
        await logCOGSUpdate(
          product.id,
          'stock_in_edit',
          parseInt(id),
          oldAvgCost,
          newAvgUnitCost,
          updated
        )
      }

      // 記錄庫存異動
      if (quantityDifference !== 0) {
        await supabaseAdmin
          .from('inventory_movements')
          .insert({
            product_id: product.id,
            movement_type: 'adjustment',
            quantity: quantityDifference,
            previous_total: product.total_stock,
            current_total: newProductTotalStock,
            reference_type: 'stock_in_edit',
            reference_id: parseInt(id),
            note: `編輯進貨記錄 #${id}: ${stockInRecord.product_name} (${quantityDifference > 0 ? '+' : ''}${quantityDifference})`,
          })
      }
    } else if (unit_cost !== undefined) {
      // 只更新單價，不更新數量
      const newUnitCost = parseFloat(unit_cost)
      const newTotalCost = newUnitCost * stockInRecord.total_quantity

      updateData.unit_cost = newUnitCost
      updateData.total_cost = newTotalCost

      // 完全重算平均成本
      let stockInQuery = supabaseAdmin
        .from('stock_in')
        .select('id, total_cost, total_quantity')
        .eq('product_name', product.product_name)

      if (product.color) {
        stockInQuery = stockInQuery.eq('color', product.color)
      } else {
        stockInQuery = stockInQuery.is('color', null)
      }

      const { data: allStockIns } = await stockInQuery

      // 計算總進貨成本和數量（包含當前修改後的成本）
      let totalStockInCost = 0
      let totalStockInQty = 0

      allStockIns?.forEach(si => {
        if (si.id === parseInt(id)) {
          totalStockInCost += newTotalCost
          totalStockInQty += si.total_quantity || 0
        } else {
          totalStockInCost += si.total_cost || 0
          totalStockInQty += si.total_quantity || 0
        }
      })

      // 計算新的平均成本（基於總進貨）
      const newAvgUnitCost = totalStockInQty > 0 ? totalStockInCost / totalStockInQty : 0

      // 更新產品的平均成本
      await supabaseAdmin
        .from('products')
        .update({
          avg_unit_cost: newAvgUnitCost,
          updated_at: new Date().toISOString(),
        })
        .eq('id', product.id)

      // 調用 updateProductSalesCOGS 來重新計算 COGS 和 total_cost_value
      const oldAvgCost = product.avg_unit_cost
      const { updated } = await updateProductSalesCOGS(product.id, newAvgUnitCost, totalStockInCost)

      if (updated > 0) {
        await logCOGSUpdate(
          product.id,
          'stock_in_edit',
          parseInt(id),
          oldAvgCost,
          newAvgUnitCost,
          updated
        )
      }
    }

    const { data, error } = await supabaseAdmin
      .from('stock_in')
      .update(updateData)
      .eq('id', parseInt(id))
      .select()
      .single()

    if (error) {
      throw error
    }

    return NextResponse.json({
      success: true,
      data,
      message: '進貨記錄已更新，產品庫存與成本已重新計算',
    })

  } catch (error: any) {
    console.error('Error updating stock-in:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to update stock-in' },
      { status: 500 }
    )
  }
}
