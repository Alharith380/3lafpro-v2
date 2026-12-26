import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../shared/presentation/decorators/current-user.decorator';
import { Public } from '../../../../shared/presentation/decorators/public.decorator';
import { RateLimit } from '../../../../shared/presentation/decorators/rate-limit.decorator';
import { AuthUser } from '../../../../shared/domain/types/auth-user';
import { ChangePasswordCommand } from '../../application/commands/change-password.command';
import { ForgotPasswordCommand } from '../../application/commands/forgot-password.command';
import { LoginCommand } from '../../application/commands/login.command';
import { LogoutCommand } from '../../application/commands/logout.command';
import { RefreshTokenCommand } from '../../application/commands/refresh-token.command';
import { RegisterUserCommand } from '../../application/commands/register-user.command';
import { ResetPasswordCommand } from '../../application/commands/reset-password.command';
import { SendOtpCommand } from '../../application/commands/send-otp.command';
import { UpdateMeCommand } from '../../application/commands/update-me.command';
import { VerifyOtpCommand } from '../../application/commands/verify-otp.command';
import { GetMeQuery } from '../../application/queries/get-me.query';
import { ChangePasswordDto, ForgotPasswordDto, LoginDto, RefreshDto, ResetPasswordDto, UpdateMeDto } from '../dto/auth.dto';
import { SendOtpDto, VerifyOtpDto } from '../dto/otp.dto';
import { RegisterDto } from '../dto/register.dto';
import { toUserView } from '../presenters/user.presenter';

@ApiTags('Auth')
@Controller('auth')
@RateLimit({ windowSeconds: 60, max: 30 })
export class AuthController {
  constructor(
    private readonly register: RegisterUserCommand,
    private readonly sendOtp: SendOtpCommand,
    private readonly verifyOtp: VerifyOtpCommand,
    private readonly login: LoginCommand,
    private readonly refreshToken: RefreshTokenCommand,
    private readonly logout: LogoutCommand,
    private readonly forgotPassword: ForgotPasswordCommand,
    private readonly resetPassword: ResetPasswordCommand,
    private readonly getMe: GetMeQuery,
    private readonly updateMe: UpdateMeCommand,
    private readonly changePassword: ChangePasswordCommand,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @RateLimit({ windowSeconds: 60, max: 10 })
  @ApiOperation({ summary: 'تسجيل مستخدم جديد' })
  async registerUser(@Body() dto: RegisterDto) {
    const result = await this.register.execute(dto);
    return { user: toUserView(result.user), otpSent: result.otpSent };
  }

  @Public()
  @Post('otp/send')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ windowSeconds: 60, max: 20 })
  @ApiOperation({ summary: 'إرسال رمز التحقق' })
  sendOtpCode(@Body() dto: SendOtpDto) {
    return this.sendOtp.execute(dto);
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ windowSeconds: 60, max: 15 })
  @ApiOperation({ summary: 'تحقق رمز OTP' })
  async verifyOtpCode(@Body() dto: VerifyOtpDto) {
    const result = await this.verifyOtp.execute(dto);
    if ('verified' in result) return result;
    return { user: toUserView(result.user), ...this.tokensOf(result) };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ windowSeconds: 60, max: 20 })
  @ApiOperation({ summary: 'تسجيل الدخول برقم الهاتف' })
  async loginUser(@Body() dto: LoginDto) {
    const result = await this.login.execute(dto);
    return { user: toUserView(result.user), ...this.tokensOf(result) };
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'تدوير refreshToken' })
  refresh(@Body() dto: RefreshDto) {
    return this.refreshToken.execute(dto.refreshToken);
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'تسجيل الخروج' })
  async logoutUser(@CurrentUser() user: AuthUser, @Body() dto: RefreshDto) {
    await this.logout.execute(dto.refreshToken, user.id);
    return { ok: true };
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ windowSeconds: 60, max: 10 })
  @ApiOperation({ summary: 'طلب استعادة كلمة السر' })
  forgot(@Body() dto: ForgotPasswordDto) {
    return this.forgotPassword.execute(dto.phone);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ windowSeconds: 60, max: 10 })
  @ApiOperation({ summary: 'إعادة تعيين كلمة السر' })
  async reset(@Body() dto: ResetPasswordDto) {
    await this.resetPassword.execute(dto);
    return { ok: true };
  }

  @ApiBearerAuth()
  @Get('me')
  @ApiOperation({ summary: 'ملف المستخدم الحالي' })
  async me(@CurrentUser() user: AuthUser) {
    return toUserView(await this.getMe.execute(user.id));
  }

  @ApiBearerAuth()
  @Patch('me')
  @ApiOperation({ summary: 'تعديل الملف الشخصي' })
  async patchMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return toUserView(await this.updateMe.execute(user.id, dto));
  }

  @ApiBearerAuth()
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ windowSeconds: 60, max: 10 })
  @ApiOperation({ summary: 'تغيير كلمة السر' })
  async change(@CurrentUser() user: AuthUser, @Body() dto: ChangePasswordDto) {
    await this.changePassword.execute({ userId: user.id, ...dto });
    return { ok: true };
  }

  private tokensOf(result: { accessToken: string; refreshToken: string; expiresIn: number }) {
    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      expiresIn: result.expiresIn,
    };
  }
}
