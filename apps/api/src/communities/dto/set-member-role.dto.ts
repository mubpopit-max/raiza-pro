import { IsIn } from 'class-validator';

export class SetMemberRoleDto {
  @IsIn(['ADMIN', 'MODERATOR', 'MEMBER'])
  role!: 'ADMIN' | 'MODERATOR' | 'MEMBER';
}
