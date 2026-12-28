import { Body, Controller, Get, Param, Patch, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PaginatedResult } from '../../../../shared/domain/types/api-response';
import { Role } from '../../../../shared/domain/enums/roles.enum';
import { Roles } from '../../../../shared/presentation/decorators/roles.decorator';
import { Audit } from '../../../audit/presentation/decorators/audit.decorator';
import { AuditedRequest, withAuditDetails } from '../../../audit/presentation/audit-request';
import { UpdateUserStatusCommand } from '../../application/commands/update-user-status.command';
import { GetUserQuery } from '../../application/queries/get-user.query';
import { ListUsersQuery } from '../../application/queries/list-users.query';
import { ListUsersDto, UpdateUserStatusDto } from '../dto/admin-users.dto';
import { toAdminUserView, toUser360View } from '../presenters/admin-user.presenter';

@ApiTags('Admin Users')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly listUsers: ListUsersQuery,
    private readonly getUser: GetUserQuery,
    private readonly updateStatus: UpdateUserStatusCommand,
  ) {}

  @Get()
  @ApiOperation({ summary: 'قائمة المستخدمين بالهويات الكاملة (فلاتر وترقيم)' })
  async list(@Query() dto: ListUsersDto) {
    const { items, total, page, limit } = await this.listUsers.execute(dto);
    return new PaginatedResult(items.map(toAdminUserView), {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    });
  }

  @Get(':id')
  @Audit({ action: 'USER_VIEW', entityType: 'USER', entityIdParam: 'id' })
  @ApiOperation({ summary: 'ملف 360 للمستخدم — الكشف يُسجَّل دائماً' })
  async get(@Param('id') id: string) {
    return toUser360View(await this.getUser.execute(id));
  }

  @Patch(':id/status')
  @Audit({ action: 'USER_STATUS_CHANGED', entityType: 'USER', entityIdParam: 'id' })
  @ApiOperation({ summary: 'تغيير حالة المستخدم (يُسجَّل مع السبب والقيمتين قبل/بعد)' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateUserStatusDto,
    @Req() req: AuditedRequest,
  ) {
    const result = await this.updateStatus.execute({
      userId: id,
      status: dto.status,
      reason: dto.reason,
    });
    withAuditDetails(req, { from: result.from, to: result.to, metadata: { reason: dto.reason } });
    return toAdminUserView(result.user);
  }
}
