import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class ConfirmarGoogleDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  state: string;
}
