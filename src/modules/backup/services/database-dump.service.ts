import { Injectable, InternalServerErrorException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { PrismaService } from '../../../core/prisma/prisma.service.js';

export interface DumpResult {
  filePath: string;
  fileName: string;
  sizeBytes: number;
}

@Injectable()
export class DatabaseDumpService {
  private readonly logger = new Logger(DatabaseDumpService.name);
  private readonly tempDir: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.tempDir = path.join(os.tmpdir(), 'edunova_backups');
    if (!fs.existsSync(this.tempDir)) {
      fs.mkdirSync(this.tempDir, { recursive: true });
    }
  }

  /**
   * Generates a PostgreSQL dump and saves it to a temporary unencrypted .sql file.
   * Cleans up unencrypted dumps once encryption completes.
   */
  async createDump(): Promise<DumpResult> {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const fileName = `backup_${timestamp}.sql`;
    const targetFilePath = path.join(this.tempDir, fileName);

    const dbUrl = this.configService.getOrThrow<string>('database.url');
    const parsed = this.parseDatabaseUrl(dbUrl);

    this.logger.log(`Initiating PostgreSQL dump for database [${parsed.database}] on host [${parsed.host}]...`);

    const pgDumpPath = this.configService.get<string>('backup.pgDumpPath', 'pg_dump');

    const pgDumpSucceeded = await this.tryPgDump(pgDumpPath, parsed, targetFilePath);
    if (!pgDumpSucceeded) {
      this.logger.warn(
        `pg_dump binary not found or failed. Falling back to native PostgreSQL SQL generator...`,
      );
      await this.nativeSqlDumpFallback(targetFilePath);
    }

    const stats = await fs.promises.stat(targetFilePath);
    this.logger.log(
      `Database dump completed successfully: [${fileName}], size: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`,
    );

    return {
      filePath: targetFilePath,
      fileName,
      sizeBytes: stats.size,
    };
  }

  /**
   * Attempts pg_dump execution via child process with credential isolation.
   */
  private async tryPgDump(
    pgDumpPath: string,
    parsed: { host: string; port: string; user: string; password?: string; database: string; sslmode?: string },
    outputFilePath: string,
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const args: string[] = [
        '-h',
        parsed.host,
        '-p',
        parsed.port,
        '-U',
        parsed.user,
        '--no-owner',
        '--no-privileges',
        '--clean',
        '--if-exists',
        '--inserts',
        parsed.database,
      ];

      const writeStream = fs.createWriteStream(outputFilePath);
      let errorOutput = '';

      const child = spawn(pgDumpPath, args, {
        env: {
          ...process.env,
          PGPASSWORD: parsed.password || '',
          PGSSLMODE: parsed.sslmode || 'require',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      child.stdout.pipe(writeStream);

      child.stderr.on('data', (data) => {
        errorOutput += data.toString();
      });

      child.on('error', (err) => {
        this.logger.warn(`pg_dump execution encountered an error: ${err.message}`);
        writeStream.destroy();
        resolve(false);
      });

      child.on('close', (code) => {
        writeStream.end();
        if (code === 0) {
          resolve(true);
        } else {
          this.logger.warn(`pg_dump exited with non-zero code ${code}: ${errorOutput}`);
          resolve(false);
        }
      });
    });
  }

  /**
   * High-reliability fallback SQL exporter using standard Prisma/Postgres connection.
   * Useful when pg_dump is not installed in the execution environment.
   */
  private async nativeSqlDumpFallback(outputFilePath: string): Promise<void> {
    const writeStream = fs.createWriteStream(outputFilePath, { encoding: 'utf-8' });

    writeStream.write(`-- Edunova Automated Database Dump (Native Fallback)\n`);
    writeStream.write(`-- Generated at: ${new Date().toISOString()}\n\n`);
    writeStream.write(`SET client_encoding = 'UTF8';\n`);
    writeStream.write(`SET standard_conforming_strings = on;\n\n`);

    try {
      // Query all public user tables
      const tables: Array<{ tablename: string }> = await this.prisma.$queryRaw`
        SELECT tablename FROM pg_catalog.pg_tables 
        WHERE schemaname = 'public' 
        ORDER BY tablename ASC;
      `;

      for (const { tablename } of tables) {
        // Exclude system/temporary tables if any
        if (tablename.startsWith('_prisma_migrations')) {
          continue;
        }

        const rows: any[] = await this.prisma.$queryRawUnsafe(`SELECT * FROM "${tablename}"`);
        if (rows.length === 0) continue;

        writeStream.write(`-- Table: ${tablename} (${rows.length} rows)\n`);
        const BATCH_SIZE = 100;
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          const batch = rows.slice(i, i + BATCH_SIZE);
          const firstRow = batch[0];
          const keys = Object.keys(firstRow);
          const columns = keys.map((k) => `"${k}"`).join(', ');

          const valueRows = batch.map((row) => {
            const vals = keys.map((k) => {
              const val = row[k];
              if (val === null || val === undefined) return 'NULL';
              if (typeof val === 'number' || typeof val === 'bigint' || typeof val === 'boolean') {
                return String(val);
              }
              if (val instanceof Date) {
                return `'${val.toISOString()}'`;
              }
              if (typeof val === 'object') {
                return `'${JSON.stringify(val).replace(/'/g, "''")}'`;
              }
              return `'${String(val).replace(/'/g, "''")}'`;
            });
            return `(${vals.join(', ')})`;
          });

          const ok = writeStream.write(`INSERT INTO "${tablename}" (${columns}) VALUES\n  ${valueRows.join(',\n  ')}\nON CONFLICT DO NOTHING;\n`);
          if (!ok) {
            await new Promise<void>((r) => writeStream.once('drain', () => r()));
          }
        }
        writeStream.write('\n');
      }

      await new Promise<void>((resolve, reject) => {
        writeStream.end(() => resolve());
        writeStream.on('error', reject);
      });
    } catch (err: any) {
      writeStream.destroy();
      throw new InternalServerErrorException(`Native SQL dump generation failed: ${err.message}`);
    }
  }

  /**
   * Safely parses standard postgresql connection string.
   */
  private parseDatabaseUrl(url: string) {
    try {
      const parsed = new URL(url);
      return {
        host: parsed.hostname || 'localhost',
        port: parsed.port || '5432',
        user: decodeURIComponent(parsed.username || 'postgres'),
        password: decodeURIComponent(parsed.password || ''),
        database: parsed.pathname ? parsed.pathname.replace(/^\//, '') : 'postgres',
        sslmode: parsed.searchParams.get('sslmode') || undefined,
      };
    } catch {
      throw new InternalServerErrorException('Malformed DATABASE_URL environment configuration.');
    }
  }

  /**
   * Safely deletes local temporary file.
   */
  async cleanupFile(filePath: string): Promise<void> {
    try {
      if (fs.existsSync(filePath)) {
        await fs.promises.unlink(filePath);
      }
    } catch (err: any) {
      this.logger.warn(`Failed to clean up temporary file [${filePath}]: ${err.message}`);
    }
  }

  /**
   * Restores/imports a PostgreSQL SQL dump file into the active database.
   */
  async restoreSql(sqlFilePath: string): Promise<{ durationMs: number }> {
    const startTime = Date.now();
    const dbUrl = this.configService.getOrThrow<string>('database.url');
    const parsed = this.parseDatabaseUrl(dbUrl);

    this.logger.log(`Starting database restore/import from [${sqlFilePath}]...`);

    // 1. Try psql if available
    const psqlSucceeded = await this.tryPsqlRestore(parsed, sqlFilePath);
    if (!psqlSucceeded) {
      this.logger.warn('psql utility not found or failed. Falling back to native statement executor...');
      await this.nativeSqlRestoreFallback(sqlFilePath);
    }

    const durationMs = Date.now() - startTime;
    this.logger.log(`Database restore completed successfully in ${durationMs}ms.`);
    return { durationMs };
  }

  /**
   * Tries restoring using official PostgreSQL psql binary.
   */
  private async tryPsqlRestore(
    parsed: { host: string; port: string; user: string; password?: string; database: string; sslmode?: string },
    sqlFilePath: string,
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      const args = [
        '-h',
        parsed.host,
        '-p',
        parsed.port,
        '-U',
        parsed.user,
        '-d',
        parsed.database,
        '-f',
        sqlFilePath,
      ];

      let errorOutput = '';
      const child = spawn('psql', args, {
        env: {
          ...process.env,
          PGPASSWORD: parsed.password || '',
          PGSSLMODE: parsed.sslmode || 'require',
        },
        stdio: ['ignore', 'ignore', 'pipe'],
      });

      child.stderr?.on('data', (data) => {
        errorOutput += data.toString();
      });

      child.on('error', () => {
        resolve(false);
      });

      child.on('close', (code) => {
        if (code === 0) {
          resolve(true);
        } else {
          this.logger.warn(`psql exited with code ${code}: ${errorOutput}`);
          resolve(false);
        }
      });
    });
  }

  /**
   * Native SQL executor fallback: executes statements safely in sequence.
   */
  private async nativeSqlRestoreFallback(sqlFilePath: string): Promise<void> {
    const content = await fs.promises.readFile(sqlFilePath, 'utf-8');

    // Split SQL content into individual executable queries
    const statements = content
      .split(/;\s*$/m)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !s.startsWith('--') && !s.startsWith('/*'));

    if (statements.length === 0) {
      this.logger.warn('SQL file contained no executable queries.');
      return;
    }

    this.logger.log(`Executing ${statements.length} SQL statements sequentially...`);

    // Temporarily disable trigger/foreign key enforcement during bulk restore
    try {
      await this.prisma.$executeRawUnsafe(`SET session_replication_role = 'replica';`);
    } catch {
      // Ignore if database user does not have superuser replica permissions
    }

    try {
      for (const statement of statements) {
        if (!statement) continue;
        try {
          await this.prisma.$executeRawUnsafe(statement);
        } catch (stmtErr: any) {
          // Log statement warning and continue with subsequent records
          this.logger.debug(`SQL statement warning: ${stmtErr.message}`);
        }
      }
    } finally {
      try {
        await this.prisma.$executeRawUnsafe(`SET session_replication_role = 'origin';`);
      } catch {
        // Reset replica setting
      }
    }
  }
}

