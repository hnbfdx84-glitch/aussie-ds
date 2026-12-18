import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import type { CartItem } from '@/types/order'
import type { ProductSummary } from '@/types/catalog'
import {clearCartApi, loadCartApi, persistCartApi, removeCartApi} from "@/api/cart.ts"
import { resolveCartItemStock } from '@/utils/cartAvailability'
import { querySkuStock } from '@/api/products'

function resolveLineId(productId: string, sku?: string) {
  return sku ? `${productId}::${sku}` : productId
}

function normalizeCartItem(item: CartItem): CartItem {
  const lineId = item.lineId ?? resolveLineId(item.productId, item.sku)
  const stock = resolveCartItemStock(item)
  return { ...item, lineId, stock: stock ?? item.stock }
}

async function applyLiveSkuStock(items: CartItem[]): Promise<CartItem[]> {
  const skus = [...new Set(items.map((item) => item.sku).filter((sku): sku is string => Boolean(sku)))]
  if (!skus.length) return items
  try {
    const { list } = await querySkuStock(skus)
    const stockBySku = new Map<string, number>()
    for (const row of list) {
      if (!row.sku || row.stock == null || !Number.isFinite(Number(row.stock))) continue
      stockBySku.set(row.sku.toLowerCase(), Number(row.stock))
    }
    if (!stockBySku.size) return items
    return items.map((item) => {
      const live =
        (item.sku ? stockBySku.get(item.sku.toLowerCase()) : undefined) ??
        (item.productId ? stockBySku.get(String(item.productId).toLowerCase()) : undefined)
      if (live == null) return item
      return { ...item, stock: live }
    })
  } catch {
    return items
  }
}

// 初始化购物车
async function loadCart() {
  try {
    const raw = await loadCartApi()
    if (!raw || !raw.length) return []
    if (!Array.isArray(raw)) return []
    const flatItems = (raw as Array<CartItem | CartItem[]>).flatMap((entry) =>
      Array.isArray(entry) ? entry : [entry],
    )

    return applyLiveSkuStock(flatItems.map(normalizeCartItem))
  } catch {
    return []
  }
}


// 持久化购物车
export async function persistCart(items: CartItem[]) {
  let flag = true;
  try {
    await persistCartApi( items)
  }catch(err: any){
    console.error(err.message)
    flag = false;
  }
   const cartStore = useCartStore();
   await cartStore.initializeCart()
  return flag;
}

export interface AddToCartOptions {
  sku?: string
  supplyPrice?: number
  retailPrice?: number
  stock?: number
  variantSpecs?: string
  skuVariant?: any

}

export const useCartStore = defineStore('cart',  () => {
  const items = ref<CartItem[]>([]) // 初始化为空数组
  const isLoaded = ref(false) // 添加标志表示是否已经加载过数据

  // 异步加载购物车数据
  const initializeCart = async () => {
      items.value = await loadCart()
  }

  const totalCount = computed(() =>
      items.value.reduce((sum, item) => sum + (item.quantity ? item.quantity : 0), 0),
  )

  const totalAmount = computed(() =>
      items.value.reduce((sum, item) => sum + (item.supplyPrice ?? item.price ?? 0) * (item.quantity ? item.quantity : 0), 0),
  )

  const isEmpty = computed(() => items.value.length === 0)

  // watch(
  //     items,
  //     (val) => {
  //       persistCart(val)
  //     },
  //     {deep: true},
  // )

  function addFromProduct(
      product: Pick<ProductSummary, 'id' | 'name' | 'imageUrl' | 'sku'> & {
        supplyPrice?: number
        retailPrice?: number
        stock?: number
      },
      quantity = 1,
      options?: AddToCartOptions,
  ) {
    const skuVariant = options?.skuVariant
    const sku = skuVariant?.variantSku ?? skuVariant?.variantSku
    const keystr = product.id + "_" + sku;
    const itemMap:Record<string, CartItem>  = {}
    for (let i = 0; i < items.value.length; i++) {
      const item = items.value[i]
      itemMap[item.productId+"_"+item.sku] = item
    }
    const item = itemMap[keystr]
    const tempList: CartItem[] = [];
    if (item) {
      // item.quantity = item.quantity + quantity
      item.qty = quantity
      tempList.push(item);
    } else {
      tempList.push({
        id: null,
        productId: product.id,
        name: product.name,
        sku,
        price: null,
        imageUrl: skuVariant.imageUrl,
        qty:quantity,
        stock: options?.stock ?? skuVariant?.stockQuantity ?? skuVariant?.stock ?? product.stock,
        variantSpecs: options?.variantSpecs,
      })
    }
    return persistCart(tempList)
  }


  async function batchAddFromProducts(
      products: Array<{
        id: string
        name: string
        imageUrl: string
        sku?: string
        supplyPrice?: number
        retailPrice?: number
        stock?: number
        skuVariant?: {
          variantSku: string
          imageUrl: string
          price?: number
          stockQuantity?: number
        }
      }>,
  ) {
    const itemMap: Record<string, CartItem> = {}
    for (const item of items.value) {
      itemMap[item.productId + "_" + item.sku] = item
    }

    const newItems: CartItem[] = []
    for (const p of products) {
      const sku = p.skuVariant?.variantSku ?? p.sku
      if (!sku) continue
      const key = p.id + "_" + sku
      if (itemMap[key]) {
        itemMap[key].qty = (itemMap[key].qty ?? 0) + 1
        newItems.push(itemMap[key])
      } else {
        newItems.push({
          id: null,
          productId: p.id,
          name: p.name,
          sku,
          price: null,
          imageUrl: p.skuVariant?.imageUrl ?? p.imageUrl,
          qty: 1,
          stock: p.skuVariant?.stockQuantity ?? p.stock,
        })
      }
    }

    if (newItems.length === 0) return false
    return persistCart(newItems)
  }

  function updateQuantity(item: CartItem,val:number) {
    item.quantity = val
    persistCart([ item])
  }

  async function removeItem(id: number) {
    let res = await removeCartApi(id)
    if (res.code === 200){
      await initializeCart();
    }
  }

  async function clear() {
    await clearCartApi()
    await initializeCart()
  }

  function getCheckoutPayload() {
    return items.value.map((i) => ({
      productId: i.productId,
      quantity: i.quantity,
    }))
  }

  // 返回初始化函数和加载状态
  return {
    items,
    isLoaded,
    initializeCart,
    totalCount,
    totalAmount,
    isEmpty,
    addFromProduct,
    batchAddFromProducts,
    updateQuantity,
    removeItem,
    clear,
    getCheckoutPayload,
  }
})
