export interface Room {
  id: string
  name: string
  description: string
  position: number
}

export interface Sender {
  id: string
  displayName: string
  visibleUserId: string
}

export interface Profile extends Sender {
  avatarUrl: string | null
}

export interface Message {
  id: string
  roomId: string
  senderId: string
  body: string
  createdAt: string
  sender: Sender | null
}

export type ConnectionStatus = 'connecting' | 'online' | 'offline'

export interface TypingUser {
  id: string
  displayName: string
}

export interface SubscriptionHandlers {
  onMessage(message: Message): void
  onMessageDeleted(id: string): void
  onStatus(status: ConnectionStatus): void
  onPresence(count: number): void
  onTyping(user: TypingUser | null): void
}

export interface ChatBackend {
  readonly mode: 'demo' | 'supabase'
  init(): Promise<{ profile: Profile; rooms: Room[] }>
  listMessages(roomId: string, limit?: number): Promise<Message[]>
  sendMessage(roomId: string, body: string): Promise<Message>
  deleteMessage(id: string): Promise<void>
  reportMessage(id: string, reason: string, details?: string): Promise<void>
  updateDisplayName(name: string): Promise<Profile>
  sendTyping(roomId: string): void
  subscribe(roomId: string, handlers: SubscriptionHandlers): () => void
}
