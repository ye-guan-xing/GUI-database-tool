import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { RedisService } from './redis.service';

@Controller('redis')
export class RedisController {
  constructor(private readonly redisService: RedisService) {}

  @Post('connect')
  connect(
    @Body()
    body: {
      host: string;
      port: number;
      password?: string;
      db?: number;
    },
  ) {
    return this.redisService.connect(body);
  }

  @Post('disconnect')
  disconnect() {
    return this.redisService.disconnect();
  }

  @Get('status')
  status() {
    return this.redisService.getStatus();
  }

  @Get('ping')
  ping() {
    return this.redisService.ping();
  }

  @Post('set')
  set(@Body() body: { key: string; value: string; ttl?: number }) {
    return this.redisService.set(body.key, body.value, body.ttl);
  }

  @Get('get/:key')
  get(@Param('key') key: string) {
    return this.redisService.get(key);
  }

  @Get('ttl/:key')
  ttl(@Param('key') key: string) {
    return this.redisService.ttl(key);
  }

  @Post('incr')
  incr(@Body() body: { key: string }) {
    return this.redisService.incr(body.key);
  }
}
