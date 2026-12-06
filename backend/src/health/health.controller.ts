import { Controller, Get } from '@nestjs/common';

// Kubernetes probes call the pod IP, so this must answer regardless of the Host header.
@Controller('healthz')
export class HealthController {
  @Get()
  check(): { status: 'ok' } {
    return { status: 'ok' };
  }
}
