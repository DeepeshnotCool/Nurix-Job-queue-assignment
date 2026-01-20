/**
 * Simple structured logger
 * Logs major events with job IDs for observability
 */

export interface LogContext {
  jobId?: string;
  tenantId?: string;
  workerId?: string;
  [key: string]: unknown;
}

export class Logger {
  constructor(private readonly workerId: string) {}

  info(message: string, context?: LogContext): void {
    console.log(
      JSON.stringify({
        level: 'info',
        message,
        workerId: this.workerId,
        timestamp: new Date().toISOString(),
        ...context,
      })
    );
  }

  error(message: string, error?: Error, context?: LogContext): void {
    console.error(
      JSON.stringify({
        level: 'error',
        message,
        workerId: this.workerId,
        timestamp: new Date().toISOString(),
        error: error?.message,
        stack: error?.stack,
        ...context,
      })
    );
  }

  warn(message: string, context?: LogContext): void {
    console.warn(
      JSON.stringify({
        level: 'warn',
        message,
        workerId: this.workerId,
        timestamp: new Date().toISOString(),
        ...context,
      })
    );
  }
}

