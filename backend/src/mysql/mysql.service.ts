import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createConnection, createPool, Pool, RowDataPacket } from 'mysql2/promise';

type MysqlConnectionPayload = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

type QueryOptions = {
  page?: string;
  pageSize?: string;
  sortBy?: string;
  sortOrder?: string;
  filterColumn?: string;
  filterValue?: string;
};

type SchemaColumn = {
  name: string;
  type: string;
  nullable: boolean;
  primaryKey: boolean;
  defaultValue: unknown;
  extra: string;
};

@Injectable()
export class MysqlService implements OnModuleDestroy {
  private pool: Pool | null = null;
  private config: MysqlConnectionPayload | null = null;

  async connect(payload: MysqlConnectionPayload) {
    this.validateConnectionPayload(payload);
    await this.closePool();
    let pool: Pool | null = null;

    try {
      await this.ensureDatabaseExists(payload);
      pool = createPool({
        host: payload.host,
        port: Number(payload.port),
        user: payload.user,
        password: payload.password,
        database: payload.database,
        waitForConnections: true,
        connectionLimit: 5,
        namedPlaceholders: false,
      });
      const connection = await pool.getConnection();
      await connection.ping();
      connection.release();
      this.pool = pool;
      this.config = {
        ...payload,
        port: Number(payload.port),
      };
      return this.buildResponse(true, {
        connected: true,
        database: payload.database,
        host: payload.host,
        port: Number(payload.port),
        user: payload.user,
      }, 'MySQL 连接成功');
    } catch (error) {
      if (pool) {
        await pool.end().catch(() => undefined);
      }
      throw new BadRequestException(this.buildResponse(false, null, this.getErrorMessage(error, 'MySQL 连接失败')));
    }
  }

  async disconnect() {
    await this.closePool();
    this.config = null;
    return this.buildResponse(true, { connected: false }, 'MySQL 已断开');
  }

  getStatus() {
    return this.buildResponse(true, {
      connected: Boolean(this.pool && this.config),
      config: this.config
        ? {
            host: this.config.host,
            port: this.config.port,
            user: this.config.user,
            database: this.config.database,
          }
        : null,
    });
  }

  async getTables() {
    const pool = this.ensurePool();
    const [rows] = await pool.query<RowDataPacket[]>('SHOW TABLES');
    const key = rows[0] ? Object.keys(rows[0])[0] : null;
    const tables = key ? rows.map((row) => String(row[key])) : [];
    return this.buildResponse(true, tables);
  }

  async getTableSchema(table: string) {
    const safeTable = await this.assertTableExists(table);
    const pool = this.ensurePool();
    const [rows] = await pool.query<RowDataPacket[]>(
      `
        SELECT
          COLUMN_NAME,
          COLUMN_TYPE,
          IS_NULLABLE,
          COLUMN_KEY,
          COLUMN_DEFAULT,
          EXTRA
        FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = ?
          AND TABLE_NAME = ?
        ORDER BY ORDINAL_POSITION
      `,
      [this.config!.database, safeTable],
    );
    const columns: SchemaColumn[] = rows.map((row) => ({
      name: String(row.COLUMN_NAME),
      type: String(row.COLUMN_TYPE),
      nullable: String(row.IS_NULLABLE) === 'YES',
      primaryKey: String(row.COLUMN_KEY) === 'PRI',
      defaultValue: row.COLUMN_DEFAULT,
      extra: String(row.EXTRA || ''),
    }));
    return this.buildResponse(true, columns);
  }

  async getTableRows(table: string, options: QueryOptions) {
    const safeTable = await this.assertTableExists(table);
    const schema = await this.getSchemaColumns(safeTable);
    const pool = this.ensurePool();
    const page = Math.max(1, Number(options.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(options.pageSize) || 10));
    const offset = (page - 1) * pageSize;

    const filterColumn = options.filterColumn && schema.some((column) => column.name === options.filterColumn)
      ? options.filterColumn
      : '';
    const hasFilter = filterColumn && options.filterValue !== undefined && options.filterValue !== '';
    const filterValue = hasFilter ? String(options.filterValue) : '';

    const sortBy = options.sortBy && schema.some((column) => column.name === options.sortBy)
      ? options.sortBy
      : '';
    const sortOrder = String(options.sortOrder || 'asc').toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    const whereSql = hasFilter ? ` WHERE ${this.escapeIdentifier(filterColumn)} LIKE ?` : '';
    const whereParams = hasFilter ? [`%${filterValue}%`] : [];
    const orderSql = sortBy ? ` ORDER BY ${this.escapeIdentifier(sortBy)} ${sortOrder}` : '';

    const [countRows] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total FROM ${this.escapeIdentifier(safeTable)}${whereSql}`,
      whereParams,
    );
    const total = Number(countRows[0]?.total || 0);

    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT * FROM ${this.escapeIdentifier(safeTable)}${whereSql}${orderSql} LIMIT ? OFFSET ?`,
      [...whereParams, pageSize, offset],
    );

    return this.buildResponse(true, {
      columns: schema,
      rows,
      total,
      page,
      pageSize,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      filter: {
        column: filterColumn || null,
        value: hasFilter ? filterValue : '',
      },
      sort: {
        by: sortBy || null,
        order: sortBy ? sortOrder : null,
      },
    });
  }

  async insertRow(table: string, values: Record<string, unknown>) {
    const safeTable = await this.assertTableExists(table);
    const schema = await this.getSchemaColumns(safeTable);
    const writableColumns = schema.filter((column) => !column.extra.includes('auto_increment'));
    const payloadEntries = Object.entries(values).filter(([key]) => writableColumns.some((column) => column.name === key));

    if (payloadEntries.length === 0) {
      throw new BadRequestException(this.buildResponse(false, null, '没有可插入的字段'));
    }

    const columns = payloadEntries.map(([key]) => key);
    const params = payloadEntries.map(([, value]) => value);
    const placeholders = columns.map(() => '?').join(', ');
    const sql = `INSERT INTO ${this.escapeIdentifier(safeTable)} (${columns.map((column) => this.escapeIdentifier(column)).join(', ')}) VALUES (${placeholders})`;

    try {
      const pool = this.ensurePool();
      await pool.query(sql, params);
      return this.buildResponse(true, null, '新增成功', this.buildInsertPreview(safeTable, payloadEntries));
    } catch (error) {
      throw new BadRequestException(this.buildResponse(false, null, this.getErrorMessage(error, '新增失败')));
    }
  }

  async updateRow(table: string, primaryKey: Record<string, unknown>, values: Record<string, unknown>) {
    const safeTable = await this.assertTableExists(table);
    const schema = await this.getSchemaColumns(safeTable);
    const primaryColumns = schema.filter((column) => column.primaryKey);
    this.assertPrimaryKey(primaryColumns, primaryKey);

    const payloadEntries = Object.entries(values).filter(([key]) => schema.some((column) => column.name === key));
    if (payloadEntries.length === 0) {
      throw new BadRequestException(this.buildResponse(false, null, '没有可更新的字段'));
    }

    const whereEntries = primaryColumns.map((column) => [column.name, primaryKey[column.name]] as const);
    const setSql = payloadEntries.map(([key]) => `${this.escapeIdentifier(key)} = ?`).join(', ');
    const whereSql = whereEntries.map(([key]) => `${this.escapeIdentifier(key)} = ?`).join(' AND ');
    const params = [...payloadEntries.map(([, value]) => value), ...whereEntries.map(([, value]) => value)];

    try {
      const pool = this.ensurePool();
      await pool.query(
        `UPDATE ${this.escapeIdentifier(safeTable)} SET ${setSql} WHERE ${whereSql}`,
        params,
      );
      return this.buildResponse(true, null, '更新成功', this.buildUpdatePreview(safeTable, payloadEntries, whereEntries));
    } catch (error) {
      throw new BadRequestException(this.buildResponse(false, null, this.getErrorMessage(error, '更新失败')));
    }
  }

  async deleteRow(table: string, primaryKey: Record<string, unknown>) {
    const safeTable = await this.assertTableExists(table);
    const schema = await this.getSchemaColumns(safeTable);
    const primaryColumns = schema.filter((column) => column.primaryKey);
    this.assertPrimaryKey(primaryColumns, primaryKey);

    const whereEntries = primaryColumns.map((column) => [column.name, primaryKey[column.name]] as const);
    const whereSql = whereEntries.map(([key]) => `${this.escapeIdentifier(key)} = ?`).join(' AND ');

    try {
      const pool = this.ensurePool();
      await pool.query(
        `DELETE FROM ${this.escapeIdentifier(safeTable)} WHERE ${whereSql}`,
        whereEntries.map(([, value]) => value),
      );
      return this.buildResponse(true, null, '删除成功', this.buildDeletePreview(safeTable, whereEntries));
    } catch (error) {
      throw new BadRequestException(this.buildResponse(false, null, this.getErrorMessage(error, '删除失败')));
    }
  }

  async onModuleDestroy() {
    await this.closePool();
  }

  private buildResponse(success: boolean, data: unknown, message = 'ok', sqlPreview?: string) {
    return {
      success,
      data,
      message,
      ...(sqlPreview ? { sqlPreview } : {}),
    };
  }

  private ensurePool() {
    if (!this.pool || !this.config) {
      throw new ServiceUnavailableException(this.buildResponse(false, null, '请先连接 MySQL'));
    }
    return this.pool;
  }

  private async closePool() {
    if (this.pool) {
      await this.pool.end().catch(() => undefined);
      this.pool = null;
    }
  }

  private validateConnectionPayload(payload: MysqlConnectionPayload) {
    if (!payload.host || !payload.user || !payload.database || !payload.port) {
      throw new BadRequestException(this.buildResponse(false, null, 'MySQL 连接参数不完整'));
    }
    if (!/^[A-Za-z0-9_]+$/.test(payload.database)) {
      throw new BadRequestException(this.buildResponse(false, null, '数据库名不合法'));
    }
  }

  private async ensureDatabaseExists(payload: MysqlConnectionPayload) {
    const connection = await createConnection({
      host: payload.host,
      port: Number(payload.port),
      user: payload.user,
      password: payload.password,
    });

    try {
      await connection.query(`CREATE DATABASE IF NOT EXISTS ${this.escapeIdentifier(payload.database)}`);
    } catch (error) {
      if (this.isCreateDatabasePermissionError(error)) {
        throw new BadRequestException(this.buildResponse(false, null, `没有创建数据库 ${payload.database} 的权限`));
      }
      throw error;
    } finally {
      await connection.end().catch(() => undefined);
    }
  }

  private async assertTableExists(table: string) {
    if (!table || !/^[A-Za-z0-9_]+$/.test(table)) {
      throw new BadRequestException(this.buildResponse(false, null, '表名不合法'));
    }
    const tables = await this.getTables();
    if (!Array.isArray(tables.data) || !tables.data.includes(table)) {
      throw new BadRequestException(this.buildResponse(false, null, '表不存在'));
    }
    return table;
  }

  private async getSchemaColumns(table: string) {
    const response = await this.getTableSchema(table);
    return response.data as SchemaColumn[];
  }

  private assertPrimaryKey(primaryColumns: SchemaColumn[], primaryKey: Record<string, unknown>) {
    if (primaryColumns.length === 0) {
      throw new BadRequestException(this.buildResponse(false, null, '当前表没有主键，暂不支持行级编辑和删除'));
    }
    const missing = primaryColumns.find((column) => primaryKey[column.name] === undefined || primaryKey[column.name] === null);
    if (missing) {
      throw new BadRequestException(this.buildResponse(false, null, `缺少主键字段 ${missing.name}`));
    }
  }

  private escapeIdentifier(value: string) {
    return `\`${value.replace(/`/g, '``')}\``;
  }

  private formatPreviewValue(value: unknown) {
    if (value === null || value === undefined) {
      return 'NULL';
    }
    if (typeof value === 'number' || typeof value === 'bigint') {
      return String(value);
    }
    if (typeof value === 'boolean') {
      return value ? 'TRUE' : 'FALSE';
    }
    return `'${String(value).replace(/'/g, "''")}'`;
  }

  private buildInsertPreview(table: string, entries: Array<[string, unknown]>) {
    return `INSERT INTO ${this.escapeIdentifier(table)} (${entries.map(([key]) => this.escapeIdentifier(key)).join(', ')}) VALUES (${entries.map(([, value]) => this.formatPreviewValue(value)).join(', ')});`;
  }

  private buildUpdatePreview(table: string, values: Array<[string, unknown]>, where: ReadonlyArray<readonly [string, unknown]>) {
    return `UPDATE ${this.escapeIdentifier(table)} SET ${values
      .map(([key, value]) => `${this.escapeIdentifier(key)} = ${this.formatPreviewValue(value)}`)
      .join(', ')} WHERE ${where
      .map(([key, value]) => `${this.escapeIdentifier(key)} = ${this.formatPreviewValue(value)}`)
      .join(' AND ')};`;
  }

  private buildDeletePreview(table: string, where: ReadonlyArray<readonly [string, unknown]>) {
    return `DELETE FROM ${this.escapeIdentifier(table)} WHERE ${where
      .map(([key, value]) => `${this.escapeIdentifier(key)} = ${this.formatPreviewValue(value)}`)
      .join(' AND ')};`;
  }

  private getErrorMessage(error: unknown, fallback: string) {
    if (error instanceof BadRequestException || error instanceof ServiceUnavailableException) {
      throw error;
    }
    if (error instanceof Error && error.message) {
      return error.message;
    }
    if (typeof error === 'string') {
      return error;
    }
    return fallback;
  }

  private isCreateDatabasePermissionError(error: unknown) {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const code = 'code' in error ? String(error.code) : '';
    return code === 'ER_DBACCESS_DENIED_ERROR' || code === 'ER_ACCESS_DENIED_ERROR' || code === 'ER_SPECIFIC_ACCESS_DENIED_ERROR';
  }
}
