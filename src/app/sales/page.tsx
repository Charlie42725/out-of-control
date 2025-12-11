'use client'

import { useEffect, useState } from 'react'
import { useAuth } from '@/contexts/AuthContext'
import ProtectedLayout from '@/components/ProtectedLayout'
import ConfirmDialog from '@/components/ConfirmDialog'
import { CHANNELS, SHIPPING_METHODS, PAYMENT_METHODS } from '@/lib/database.types'
import { formatCurrency, formatInteger, formatNumber } from '@/lib/format-utils'

interface Product {
  id: number
  product_name: string
  color: string | null
  ip_category: string | null
  total_stock: number
  avg_unit_cost: number
}

interface Sale {
  id: number
  date: string
  product_name: string
  channel: string | null
  shipping_method: string | null
  payment_method: string | null
  unit_price: number
  quantity: number
  total_amount: number
  note: string | null
  created_at: string
  product?: Product
}

// 分頁組件
function Pagination({
  currentPage,
  totalPages,
  onPageChange
}: {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
}) {
  if (totalPages <= 1) return null

  const getPageNumbers = () => {
    const pages: (number | string)[] = []
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i)
    } else {
      if (currentPage <= 3) {
        pages.push(1, 2, 3, 4, '...', totalPages)
      } else if (currentPage >= totalPages - 2) {
        pages.push(1, '...', totalPages - 3, totalPages - 2, totalPages - 1, totalPages)
      } else {
        pages.push(1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages)
      }
    }
    return pages
  }

  return (
    <div className="flex items-center justify-center gap-1 sm:gap-2 mt-4 flex-wrap">
      <button
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded-md bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        上一頁
      </button>
      {getPageNumbers().map((page, index) => (
        typeof page === 'number' ? (
          <button
            key={index}
            onClick={() => onPageChange(page)}
            className={`px-2 sm:px-3 py-1 text-xs sm:text-sm rounded-md transition-colors ${
              currentPage === page
                ? 'bg-indigo-600 text-white'
                : 'bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600'
            }`}
          >
            {page}
          </button>
        ) : (
          <span key={index} className="px-1 sm:px-2 text-gray-500 dark:text-gray-400">...</span>
        )
      ))}
      <button
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="px-2 sm:px-3 py-1 text-xs sm:text-sm rounded-md bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-300 hover:bg-gray-300 dark:hover:bg-gray-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        下一頁
      </button>
    </div>
  )
}

export default function SalesPage() {
  const [sales, setSales] = useState<Sale[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [showSaleModal, setShowSaleModal] = useState(false)
  const [editingSale, setEditingSale] = useState<Sale | null>(null)
  const [search, setSearch] = useState('')
  const [deleteConfirm, setDeleteConfirm] = useState<{
    isOpen: boolean
    id: number | null
    name: string
  }>({
    isOpen: false,
    id: null,
    name: ''
  })

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    setLoading(true)
    try {
      const [salesRes, productsRes] = await Promise.all([
        fetch('/api/sales?limit=200'),
        fetch('/api/inventory')
      ])

      if (!salesRes.ok || !productsRes.ok) {
        throw new Error('Failed to fetch data')
      }

      const [salesData, productsData] = await Promise.all([
        salesRes.json(),
        productsRes.json()
      ])

      setSales(salesData)
      setProducts(productsData)
    } catch (error) {
      console.error('Error fetching data:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: number, name: string) => {
    setDeleteConfirm({
      isOpen: true,
      id,
      name
    })
  }

  const confirmDelete = async () => {
    if (!deleteConfirm.id) return

    try {
      const res = await fetch(`/api/sales?id=${deleteConfirm.id}`, {
        method: 'DELETE',
      })

      const data = await res.json()

      if (data.success) {
        alert(data.message)
        fetchData()
      } else {
        alert(`錯誤: ${data.error}`)
      }
    } catch (error) {
      console.error('Error deleting sale:', error)
      alert('刪除失敗')
    } finally {
      setDeleteConfirm({ isOpen: false, id: null, name: '' })
    }
  }

  const [currentPage, setCurrentPage] = useState(1)
  const itemsPerPage = 50

  const filteredSales = sales.filter(sale =>
    sale.product_name.toLowerCase().includes(search.toLowerCase()) ||
    (sale.note && sale.note.toLowerCase().includes(search.toLowerCase()))
  )

  const totalPages = Math.ceil(filteredSales.length / itemsPerPage)
  const paginatedSales = filteredSales.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage)

  // 當篩選變更時重置頁碼
  useEffect(() => {
    setCurrentPage(1)
  }, [search, sales.length])

  if (loading) {
    return (
      <ProtectedLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
        </div>
      </ProtectedLayout>
    )
  }

  // 計算統計
  const stats = {
    total: filteredSales.length,
    totalAmount: filteredSales.reduce((sum, sale) => sum + sale.total_amount, 0),
    totalQuantity: filteredSales.reduce((sum, sale) => sum + sale.quantity, 0),
    avgPrice: filteredSales.length > 0
      ? filteredSales.reduce((sum, sale) => sum + sale.unit_price, 0) / filteredSales.length
      : 0
  }

  return (
    <ProtectedLayout>
      <div className="space-y-4 sm:space-y-6 px-2 sm:px-0">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3 sm:gap-0">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-gray-100">銷售記錄</h1>
            <p className="mt-1 sm:mt-2 text-sm sm:text-base text-gray-600 dark:text-gray-400">管理銷售記錄並自動扣減庫存</p>
          </div>
          <button
            onClick={() => setShowSaleModal(true)}
            className="btn bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-md flex items-center justify-center text-sm sm:text-base transition-colors whitespace-nowrap"
          >
            <span className="mr-2">+</span>
            新增銷售
          </button>
        </div>

        {/* 統計卡片 */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-6">
          <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg transition-colors">
            <div className="p-3 sm:p-5">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 bg-blue-500 rounded-md flex items-center justify-center">
                    <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
                    </svg>
                  </div>
                </div>
                <div className="ml-3 sm:ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 truncate">總銷售筆數</dt>
                    <dd className="text-base sm:text-lg font-medium text-gray-900 dark:text-gray-100">{formatInteger(stats.total)}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg transition-colors">
            <div className="p-3 sm:p-5">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 bg-green-500 rounded-md flex items-center justify-center">
                    <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                </div>
                <div className="ml-3 sm:ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 truncate">總銷售金額</dt>
                    <dd className="text-base sm:text-lg font-medium text-green-600 dark:text-green-500">{formatCurrency(stats.totalAmount)}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg transition-colors">
            <div className="p-3 sm:p-5">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 bg-purple-500 rounded-md flex items-center justify-center">
                    <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                    </svg>
                  </div>
                </div>
                <div className="ml-3 sm:ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 truncate">總銷售數量</dt>
                    <dd className="text-base sm:text-lg font-medium text-purple-600 dark:text-purple-500">{formatInteger(stats.totalQuantity)}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 overflow-hidden shadow rounded-lg transition-colors">
            <div className="p-3 sm:p-5">
              <div className="flex items-center">
                <div className="flex-shrink-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 bg-orange-500 rounded-md flex items-center justify-center">
                    <svg className="w-4 h-4 sm:w-5 sm:h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                  </div>
                </div>
                <div className="ml-3 sm:ml-5 w-0 flex-1">
                  <dl>
                    <dt className="text-xs sm:text-sm font-medium text-gray-500 dark:text-gray-400 truncate">平均單價</dt>
                    <dd className="text-base sm:text-lg font-medium text-orange-600 dark:text-orange-500">{formatCurrency(stats.avgPrice)}</dd>
                  </dl>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 搜尋 */}
        <div className="bg-white dark:bg-gray-800 p-3 sm:p-4 rounded-lg shadow-sm transition-colors">
          <input
            type="text"
            placeholder="搜尋產品名稱或備註..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="block w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm text-sm sm:text-base
                      focus:outline-none focus:ring-indigo-500 focus:border-indigo-500
                      bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 transition-colors"
          />
        </div>

        {/* 銷售表格 */}
        <div className="bg-white dark:bg-gray-800 shadow rounded-lg overflow-hidden transition-colors">
          <div className="overflow-x-auto -mx-2 sm:mx-0">
            <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
              <thead className="bg-gray-50 dark:bg-gray-900">
                <tr>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    日期
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    產品名稱
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden sm:table-cell">
                    數量
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden md:table-cell">
                    單價
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    總額
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden xl:table-cell">
                    通路
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden xl:table-cell">
                    配送方式
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden xl:table-cell">
                    付款方式
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider hidden lg:table-cell">
                    備註
                  </th>
                  <th className="px-3 sm:px-6 py-2 sm:py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                    操作
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                {paginatedSales.length > 0 ? (
                  paginatedSales.map((sale) => (
                    <tr key={sale.id} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                        {new Date(sale.date).toLocaleDateString('zh-TW')}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100">
                        <div className="min-w-[100px] max-w-[150px] sm:max-w-none break-words">
                          {sale.product_name}
                        </div>
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 hidden sm:table-cell">
                        {formatInteger(sale.quantity)}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center text-xs sm:text-sm text-gray-900 dark:text-gray-100 hidden md:table-cell">
                        {formatCurrency(sale.unit_price)}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center text-xs sm:text-sm font-bold text-gray-900 dark:text-gray-100">
                        {formatCurrency(sale.total_amount)}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400 hidden xl:table-cell">
                        {sale.channel || '-'}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400 hidden xl:table-cell">
                        {sale.shipping_method || '-'}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-sm text-gray-600 dark:text-gray-400 hidden xl:table-cell">
                        {sale.payment_method || '-'}
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 text-xs sm:text-sm text-gray-600 dark:text-gray-400 max-w-xs hidden lg:table-cell">
                        <div className="truncate" title={sale.note || ''}>
                          {sale.note || '-'}
                        </div>
                      </td>
                      <td className="px-3 sm:px-6 py-3 sm:py-4 whitespace-nowrap text-center text-xs sm:text-sm font-medium">
                        <button
                          onClick={() => setEditingSale(sale)}
                          className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-900 dark:hover:text-indigo-300 mr-3 transition-colors"
                        >
                          編輯
                        </button>
                        <button
                          onClick={() => handleDelete(sale.id, sale.product_name)}
                          className="text-red-600 dark:text-red-400 hover:text-red-900 dark:hover:text-red-300 transition-colors"
                        >
                          刪除
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={10} className="px-3 sm:px-6 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                      {search ? '沒有符合搜尋條件的銷售記錄' : '目前沒有銷售記錄'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {filteredSales.length > 0 && (
            <>
              <div className="mt-2 text-xs sm:text-sm text-gray-500 dark:text-gray-400 text-center">
                共 {filteredSales.length} 筆資料，第 {currentPage} / {totalPages} 頁
              </div>
              <Pagination currentPage={currentPage} totalPages={totalPages} onPageChange={setCurrentPage} />
            </>
          )}
        </div>

        {/* 銷售 Modal */}
        {showSaleModal && (
          <SaleModal
            products={products}
            onClose={() => setShowSaleModal(false)}
            onSuccess={() => {
              setShowSaleModal(false)
              fetchData()
            }}
          />
        )}

        {/* 編輯銷售 Modal */}
        {editingSale && (
          <EditSaleModal
            sale={editingSale}
            onClose={() => setEditingSale(null)}
            onSuccess={() => {
              setEditingSale(null)
              fetchData()
            }}
          />
        )}

        {/* 刪除確認對話框 */}
        <ConfirmDialog
          isOpen={deleteConfirm.isOpen}
          title="確認刪除"
          message={`確定要刪除銷售記錄「${deleteConfirm.name}」嗎？庫存將會恢復。`}
          confirmText="刪除"
          cancelText="取消"
          onConfirm={confirmDelete}
          onCancel={() => setDeleteConfirm({ isOpen: false, id: null, name: '' })}
          type="danger"
        />
      </div>
    </ProtectedLayout>
  )
}

// 銷售 Modal
function SaleModal({
  products,
  onClose,
  onSuccess
}: {
  products: Product[]
  onClose: () => void
  onSuccess: () => void
}) {
  const { isBoss } = useAuth()
  const [formData, setFormData] = useState({
    date: new Date().toISOString().split('T')[0],
    product_id: '',
    channel: '實體',
    shipping_method: '現場',
    payment_method: '',
    unit_price: '',
    quantity: '',
    note: ''
  })
  const [loading, setLoading] = useState(false)

  const selectedProduct = products.find(p => p.id === parseInt(formData.product_id || '0'))

  const calculateTotal = () => {
    const price = parseFloat(formData.unit_price) || 0
    const qty = parseInt(formData.quantity) || 0
    return (price * qty).toFixed(2)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!selectedProduct) {
      alert('請選擇產品')
      return
    }

    // 檢查庫存
    const qty = parseInt(formData.quantity)
    if (selectedProduct.total_stock < qty) {
      alert(`庫存不足！當前庫存只有 ${selectedProduct.total_stock}`)
      return
    }

    setLoading(true)

    try {
      const res = await fetch('/api/sales', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: formData.date,
          product_id: parseInt(formData.product_id),
          product_name: selectedProduct.product_name,
          channel: formData.channel || null,
          shipping_method: formData.shipping_method || null,
          payment_method: formData.payment_method || null,
          unit_price: parseFloat(formData.unit_price),
          quantity: parseInt(formData.quantity),
          note: formData.note || null,
        }),
      })

      const data = await res.json()

      if (data.success) {
        alert(data.message)
        onSuccess()
      } else {
        alert(`錯誤: ${data.error}`)
        setLoading(false)
      }
    } catch (error) {
      console.error('Failed to submit sale:', error)
      alert('銷售失敗')
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sm:p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto transition-colors">
        <div className="flex justify-between items-center mb-3 sm:mb-4">
          <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100">新增銷售</h3>
          <button onClick={onClose} className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 text-xl transition-colors">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">日期</label>
            <input
              type="date"
              value={formData.date}
              onChange={e => setFormData({...formData, date: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">產品 *</label>
            <select
              value={formData.product_id}
              onChange={e => setFormData({...formData, product_id: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
              required
            >
              <option value="">請選擇產品</option>
              {products
                .filter(p => p.total_stock > 0)
                .map(product => {
                  const avgCost = product.avg_unit_cost || 0
                  // 只有老闆可以看到成本
                  const costText = isBoss ? ` (成本: ${formatCurrency(avgCost)})` : ''
                  return (
                    <option key={product.id} value={product.id}>
                      {product.product_name} {product.color ? `(${product.color})` : ''} - 庫存: {formatInteger(product.total_stock)}{costText}
                    </option>
                  )
                })}
            </select>
            {selectedProduct && (
              <p className="mt-1 text-sm text-gray-600 dark:text-gray-400">
                可用庫存: {formatInteger(selectedProduct.total_stock)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">通路</label>
              <select
                value={formData.channel}
                onChange={e => setFormData({...formData, channel: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
              >
                <option value="">請選擇</option>
                {CHANNELS.map(channel => (
                  <option key={channel} value={channel}>{channel}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">配送方式</label>
              <select
                value={formData.shipping_method}
                onChange={e => setFormData({...formData, shipping_method: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
              >
                <option value="">請選擇</option>
                {SHIPPING_METHODS.map(method => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">付款方式</label>
              <select
                value={formData.payment_method}
                onChange={e => setFormData({...formData, payment_method: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
              >
                <option value="">請選擇</option>
                {PAYMENT_METHODS.map(method => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">數量 *</label>
              <input
                type="number"
                min="1"
                value={formData.quantity}
                onChange={e => setFormData({...formData, quantity: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
                required
              />
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">單價 ($) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.unit_price}
                onChange={e => setFormData({...formData, unit_price: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">備註</label>
            <textarea
              rows={2}
              value={formData.note}
              onChange={e => setFormData({...formData, note: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
              placeholder="選填"
            />
          </div>

          <div className="bg-gray-100 dark:bg-gray-900 p-3 sm:p-4 rounded transition-colors">
            <p className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
              總計: {formatCurrency(parseFloat(calculateTotal()))}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm sm:text-base text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-md text-sm sm:text-base hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {loading ? '處理中...' : '確認銷售'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// 編輯銷售 Modal
function EditSaleModal({
  sale,
  onClose,
  onSuccess
}: {
  sale: Sale
  onClose: () => void
  onSuccess: () => void
}) {
  const [formData, setFormData] = useState({
    date: sale.date,
    channel: sale.channel || '',
    shipping_method: sale.shipping_method || '',
    payment_method: sale.payment_method || '',
    unit_price: sale.unit_price.toString(),
    quantity: sale.quantity.toString(),
    note: sale.note || ''
  })
  const [loading, setLoading] = useState(false)

  const calculateTotal = () => {
    const price = parseFloat(formData.unit_price) || 0
    const qty = parseInt(formData.quantity) || 0
    return (price * qty).toFixed(2)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const res = await fetch(`/api/sales?id=${sale.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          date: formData.date,
          channel: formData.channel || null,
          shipping_method: formData.shipping_method || null,
          payment_method: formData.payment_method || null,
          unit_price: parseFloat(formData.unit_price),
          quantity: parseInt(formData.quantity),
          note: formData.note || null,
        }),
      })

      const data = await res.json()

      if (data.success) {
        alert(data.message)
        onSuccess()
      } else {
        alert(`錯誤: ${data.error}`)
        setLoading(false)
      }
    } catch (error) {
      console.error('Failed to update sale:', error)
      alert('更新失敗')
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-gray-800 rounded-lg p-4 sm:p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto transition-colors">
        <div className="flex justify-between items-center mb-3 sm:mb-4">
          <h3 className="text-base sm:text-lg font-semibold text-gray-900 dark:text-gray-100">編輯銷售記錄</h3>
          <button onClick={onClose} className="text-gray-400 dark:text-gray-500 hover:text-gray-600 dark:hover:text-gray-300 text-xl transition-colors">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 sm:space-y-4">
          {/* 顯示產品信息(只讀) */}
          <div className="bg-gray-50 dark:bg-gray-900 p-3 rounded-md transition-colors">
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">產品資訊</h4>
            <div className="text-sm">
              <span className="text-gray-500 dark:text-gray-400">產品:</span> <span className="text-gray-900 dark:text-gray-100">{sale.product_name}</span>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">
              註: 產品等核心資訊無法修改，如需變更請刪除後重新建立
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">日期</label>
            <input
              type="date"
              value={formData.date}
              onChange={e => setFormData({...formData, date: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">通路</label>
              <select
                value={formData.channel}
                onChange={e => setFormData({...formData, channel: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
              >
                <option value="">請選擇</option>
                {CHANNELS.map(channel => (
                  <option key={channel} value={channel}>{channel}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">配送方式</label>
              <select
                value={formData.shipping_method}
                onChange={e => setFormData({...formData, shipping_method: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
              >
                <option value="">請選擇</option>
                {SHIPPING_METHODS.map(method => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">付款方式</label>
              <select
                value={formData.payment_method}
                onChange={e => setFormData({...formData, payment_method: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 text-sm transition-colors"
              >
                <option value="">請選擇</option>
                {PAYMENT_METHODS.map(method => (
                  <option key={method} value={method}>{method}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">數量 *</label>
              <input
                type="number"
                min="1"
                value={formData.quantity}
                onChange={e => setFormData({...formData, quantity: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
                required
              />
              <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                原數量: {sale.quantity}
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">單價 ($) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={formData.unit_price}
                onChange={e => setFormData({...formData, unit_price: e.target.value})}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-900 dark:text-gray-100 mb-1">備註</label>
            <textarea
              rows={2}
              value={formData.note}
              onChange={e => setFormData({...formData, note: e.target.value})}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500 text-gray-900 dark:text-gray-100 bg-white dark:bg-gray-700 transition-colors"
              placeholder="選填"
            />
          </div>

          <div className="bg-gray-100 dark:bg-gray-900 p-3 sm:p-4 rounded transition-colors">
            <p className="text-base sm:text-lg font-bold text-gray-900 dark:text-gray-100">
              總計: {formatCurrency(parseFloat(calculateTotal()))}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-md text-sm sm:text-base text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-md text-sm sm:text-base hover:bg-indigo-700 disabled:opacity-50 transition-colors"
            >
              {loading ? '處理中...' : '儲存變更'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
