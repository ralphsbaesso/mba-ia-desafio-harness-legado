import { apiFetch } from './client'
import type { TicketCategory, TicketPriority, TicketStatus } from './tickets'

// A API devolve sempre todas as chaves, zeradas quando não há chamado; categoria e prioridade
// nulas (chamado sem triagem) contam em `untriaged`.
export type Stats = {
  byStatus: Record<TicketStatus, number>
  byCategory: Record<TicketCategory | 'untriaged', number>
  byPriority: Record<TicketPriority | 'untriaged', number>
}

export function getStats() {
  return apiFetch<Stats>('/stats')
}
