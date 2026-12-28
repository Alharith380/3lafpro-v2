import { IsIn, IsInt, IsString, Min } from "class-validator";

export class CreateUploadUrlDto {
  @IsIn(["KYC", "LISTING", "RECEIPT", "DISPUTE"])
  purpose!: "KYC" | "LISTING" | "RECEIPT" | "DISPUTE";

  @IsString()
  mimeType!: string;

  @IsInt()
  @Min(1)
  sizeBytes!: number;
}
