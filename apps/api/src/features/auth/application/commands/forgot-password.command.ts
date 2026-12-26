import { Injectable } from '@nestjs/common';
import { SendOtpCommand } from './send-otp.command';

@Injectable()
export class ForgotPasswordCommand {
  constructor(private readonly sendOtp: SendOtpCommand) {}

  async execute(phone: string): Promise<{ sent: true }> {
    await this.sendOtp.execute({ phone, purpose: 'RESET' });
    return { sent: true };
  }
}
