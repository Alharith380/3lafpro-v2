import { Module } from '@nestjs/common';
import { UsersInfrastructureModule } from '../infrastructure/users.infrastructure.module';
import { AliasService } from './alias.service';
import { UpdateUserStatusCommand } from './commands/update-user-status.command';
import { GetUserQuery } from './queries/get-user.query';
import { ListUsersQuery } from './queries/list-users.query';

@Module({
  imports: [UsersInfrastructureModule],
  providers: [AliasService, ListUsersQuery, GetUserQuery, UpdateUserStatusCommand],
  exports: [AliasService, ListUsersQuery, GetUserQuery, UpdateUserStatusCommand],
})
export class UsersApplicationModule {}
