import { IsString, MaxLength, MinLength } from 'class-validator';

export class ResolveDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  query!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(100)
  city!: string;
}
