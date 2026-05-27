import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { MysqlService } from './mysql.service';

@Controller('mysql')
export class MysqlController {
  constructor(private readonly mysqlService: MysqlService) {}

  @Post('connect')
  connect(
    @Body()
    body: {
      host: string;
      port: number;
      user: string;
      password: string;
      database: string;
    },
  ) {
    return this.mysqlService.connect(body);
  }

  @Post('disconnect')
  disconnect() {
    return this.mysqlService.disconnect();
  }

  @Get('status')
  status() {
    return this.mysqlService.getStatus();
  }

  @Get('tables')
  tables() {
    return this.mysqlService.getTables();
  }

  @Get('tables/:table/schema')
  schema(@Param('table') table: string) {
    return this.mysqlService.getTableSchema(table);
  }

  @Get('tables/:table/rows')
  rows(
    @Param('table') table: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: string,
    @Query('filterColumn') filterColumn?: string,
    @Query('filterValue') filterValue?: string,
  ) {
    return this.mysqlService.getTableRows(table, {
      page,
      pageSize,
      sortBy,
      sortOrder,
      filterColumn,
      filterValue,
    });
  }

  @Post('tables/:table/rows')
  insert(@Param('table') table: string, @Body() body: { values: Record<string, unknown> }) {
    return this.mysqlService.insertRow(table, body.values || {});
  }

  @Patch('tables/:table/rows')
  update(
    @Param('table') table: string,
    @Body()
    body: {
      primaryKey: Record<string, unknown>;
      values: Record<string, unknown>;
    },
  ) {
    return this.mysqlService.updateRow(table, body.primaryKey || {}, body.values || {});
  }

  @Delete('tables/:table/rows')
  remove(
    @Param('table') table: string,
    @Body()
    body: {
      primaryKey: Record<string, unknown>;
    },
  ) {
    return this.mysqlService.deleteRow(table, body.primaryKey || {});
  }
}
