import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsEnum,
  IsISO8601,
  IsObject,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';

export enum SyncAction {
  MARK_ATTENDANCE = 'MARK_ATTENDANCE',
  PRE_ENROLL_STUDENTS = 'PRE_ENROLL_STUDENTS',
  CREATE_EXAM = 'CREATE_EXAM',
  SAVE_MARKS = 'SAVE_MARKS',
  PUBLISH_RESULT = 'PUBLISH_RESULT',
  DELETE_EXAM = 'DELETE_EXAM',
  CREATE_DIARY_ENTRY = 'CREATE_DIARY_ENTRY',
  UPDATE_DIARY_ENTRY = 'UPDATE_DIARY_ENTRY',
  DELETE_DIARY_ENTRY = 'DELETE_DIARY_ENTRY',
  SELECT_STUDENT_PROBIDHAN = 'SELECT_STUDENT_PROBIDHAN',
  UPSERT_STUDENT_RESULT = 'UPSERT_STUDENT_RESULT',
  DELETE_STUDENT_RESULT = 'DELETE_STUDENT_RESULT',
  UPDATE_STUDENT_PROFILE = 'UPDATE_STUDENT_PROFILE',
  UPDATE_USER_PROFILE = 'UPDATE_USER_PROFILE',
  MARK_NOTIFICATION_READ = 'MARK_NOTIFICATION_READ',
  MARK_ALL_NOTIFICATIONS_READ = 'MARK_ALL_NOTIFICATIONS_READ',
  DELETE_NOTIFICATION = 'DELETE_NOTIFICATION',
}

export class SyncMutationItemDto {
  @IsUUID()
  clientMutationId!: string;

  @IsEnum(SyncAction)
  action!: SyncAction;

  @IsObject()
  payload!: Record<string, any>;

  @IsOptional()
  @IsISO8601()
  clientTimestamp?: string;
}

export class SyncPushDto {
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SyncMutationItemDto)
  mutations!: SyncMutationItemDto[];
}
