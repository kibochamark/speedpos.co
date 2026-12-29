import { ArrayUnique, IsUUID } from 'class-validator';

export class SetMembershipShopsDto {
  @IsUUID(undefined, { each: true })
  @ArrayUnique()
  shopIds!: string[];
}
