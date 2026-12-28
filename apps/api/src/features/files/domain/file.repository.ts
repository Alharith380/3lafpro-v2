import { FileEntity } from "./file.entity";

export interface FileRepository {
  create(file: FileEntity): Promise<FileEntity>;

  findById(id: string): Promise<FileEntity | null>;

  update(file: FileEntity): Promise<FileEntity>;
}
