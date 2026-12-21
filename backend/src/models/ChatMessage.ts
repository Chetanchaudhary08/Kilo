import { Schema, model, type Types } from 'mongoose';
import { INTENTS, type Intent } from '../types/api';

export const CHAT_CONTEXT_LIMIT = 30;

export interface IChatMessage {
  userId: Types.ObjectId;
  role: 'user' | 'assistant';
  content: string;
  intent: Intent | null;
  createdAt: Date;
}

const ChatMessageSchema = new Schema<IChatMessage>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['user', 'assistant'], required: true },
    content: { type: String, required: true, maxlength: 4000 },
    intent: { type: String, enum: [...INTENTS, null], default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

ChatMessageSchema.index({ userId: 1, createdAt: -1 });

export const ChatMessage = model<IChatMessage>('ChatMessage', ChatMessageSchema);
