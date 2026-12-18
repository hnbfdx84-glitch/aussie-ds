import type { ShippingAddress } from '@/types/order'

type ShippingAddressWithDoor = ShippingAddress & {
  doorNo?: string
  streetNo?: string
  houseNumber?: string
}

export function formatShippingAddress(address?: ShippingAddress | null): string {
  if (!address) return '—'

  const parts = [
    address.street1,
    address.street2,
    address.houseNumber ? `${address.houseNumber}` : '',
    address.city,
    address.province,
    address.zipcode ? `(${address.zipcode})` : '',
    address.countryCode,
  ]
    .map((part) => String(part || '').trim())
    .filter(Boolean)

  return parts.join(' ') || '—'
}
