import { useQuery } from '@tanstack/react-query'
import { getCustomer, listCustomers } from './api'

export const customerKeys = {
  all: ['customers'] as const,
  detail: (id: string) => ['customers', id] as const,
}

export function useCustomers() {
  return useQuery({ queryKey: customerKeys.all, queryFn: listCustomers })
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: () => getCustomer(id),
    retry: false,
  })
}
