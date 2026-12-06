import { Controller, Get } from '@nestjs/common';
import { CurrentUser, type SessionUser } from './request';

@Controller('api/me')
export class MeController {
  @Get()
  me(@CurrentUser() user: SessionUser): SessionUser {
    return user;
  }
}
