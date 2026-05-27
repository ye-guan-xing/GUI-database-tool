import { Module } from '@nestjs/common';
import { MysqlModule } from './mysql/mysql.module';
import { RedisModule } from './redis/redis.module';
import { AgentModule } from './agent/agent.module';

@Module({
  imports: [MysqlModule, RedisModule, AgentModule],
})
export class AppModule {}
