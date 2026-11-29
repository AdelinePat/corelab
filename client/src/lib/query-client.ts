import { QueryClient } from '@tanstack/react-query'

// React Query keeps the server data in memory and shares it between pages
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1, // one retry is enough: the api-client already handles the token refresh
      refetchOnWindowFocus: false,
    },
  },
})
