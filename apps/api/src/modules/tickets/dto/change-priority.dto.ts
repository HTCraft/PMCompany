import { IsUUID } from 'class-validator';

export class ChangePriorityDto {
  @IsUUID()
  priorityId: string;
}