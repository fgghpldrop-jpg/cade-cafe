import { Body, Controller, Post } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AuthService } from './auth.service';
import { Public } from '../common/decorators/permissions.decorator';
import { registerSchema, loginSchema, refreshTokenSchema } from '@cade/shared';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private auth: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Register organization and owner' })
  async register(@Body() body: unknown) {
    const dto = registerSchema.parse(body);
    return this.auth.register(dto);
  }

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Login' })
  async login(@Body() body: unknown) {
    const dto = loginSchema.parse(body);
    return this.auth.login(dto);
  }

  @Public()
  @Post('refresh')
  @ApiOperation({ summary: 'Refresh access token' })
  async refresh(@Body() body: unknown) {
    const { refreshToken } = refreshTokenSchema.parse(body);
    return this.auth.refresh(refreshToken);
  }
}
