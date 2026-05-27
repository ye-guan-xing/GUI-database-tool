import { Body, Controller, Get, Post } from '@nestjs/common';
import { AgentService } from './agent.service';

@Controller('agent')
export class AgentController {
  constructor(private readonly agentService: AgentService) {}

  @Post('run')
  run(
    @Body()
    body: {
      mode: 'explain_schema' | 'draft_sql' | 'debug_query';
      question: string;
      context?: Record<string, unknown>;
    },
  ) {
    return this.agentService.run(body);
  }

  @Get('health')
  health() {
    return this.agentService.health();
  }
}
