import { useQuery } from '@tanstack/react-query'
import { HttpError } from '@/lib/http'
import { getCustomer, listCustomers } from './api'

export const customerKeys = {
  all: ['customers'] as const,
  detail: (id: string) => ['customers', id] as const,
}

export const useCustomers = () => useQuery({ queryKey: customerKeys.all, queryFn: listCustomers })

export const useCustomer = (id: string) =>
  useQuery({
    queryKey: customerKeys.detail(id),
    queryFn: () => getCustomer(id),
    retry: (count, error) => !(error instanceof HttpError && error.status === 404) && count < 2,
  })
