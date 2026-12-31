let bearerToken: string | null = null
const subscribers = new Set<(token: string | null) => void>()

export function setAuthoringToken(value: string | null): void {
  const nextToken = value?.trim() || null
  if (nextToken === bearerToken) return
  bearerToken = nextToken
  subscribers.forEach((subscriber) => subscriber(bearerToken))
}

export function getAuthoringToken(): string | null {
  return bearerToken
}

export function subscribeToAuthoringToken(subscriber: (token: string | null) => void): () => void {
  subscribers.add(subscriber)
  return () => subscribers.delete(subscriber)
}
