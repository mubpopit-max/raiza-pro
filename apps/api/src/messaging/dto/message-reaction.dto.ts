import { IsIn, IsString } from 'class-validator';

export const MESSAGE_REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '👏'] as const;

export class MessageReactionDto {
  @IsString()
  @IsIn(MESSAGE_REACTION_EMOJIS)
  emoji!: typeof MESSAGE_REACTION_EMOJIS[number];
}
