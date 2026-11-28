// Sem barra final, para as chamadas não virarem `//api/...`.
export const API_URL: string = (import.meta.env.VITE_API_URL || 'http://localhost:4000').replace(/\/+$/, '')
