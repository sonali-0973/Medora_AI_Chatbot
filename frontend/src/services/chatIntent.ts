import type { GuidedAction } from "../components/GuidedChat";

export type ChatIntent = { message: string } | { action: GuidedAction };

// The draft can contain health information. Keep it in memory across auth screens.
let pending: { key: string; intent: ChatIntent } | undefined;

export function holdChatIntent(intent: ChatIntent) {
  const key = `${Date.now()}-${Math.random()}`;
  pending = { key, intent };
  return key;
}

export function takeChatIntent(key: string) {
  if (pending?.key !== key) return undefined;
  const { intent } = pending;
  pending = undefined;
  return intent;
}
