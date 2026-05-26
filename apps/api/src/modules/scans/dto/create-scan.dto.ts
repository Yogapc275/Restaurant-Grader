import { IsEmail, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateScanDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  placeId!: string;

  @IsOptional()
  @IsEmail()
  email?: string;
}
