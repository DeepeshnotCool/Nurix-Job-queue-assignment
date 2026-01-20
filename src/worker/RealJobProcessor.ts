/**
 * RealJobProcessor - Processes jobs with meaningful tasks
 * Demonstrates actual work: data processing, API calls, file operations, etc.
 */

import { JobProcessor } from './JobProcessor';
import { Job } from '../domain/entities/Job';

export class RealJobProcessor implements JobProcessor {
  /**
   * Process a job based on its action type
   * Supports multiple meaningful task types
   * Can randomly fail for demonstration purposes
   */
  async process(job: Job): Promise<Record<string, unknown>> {
    const payload = job.payload as {
      action: string;
      shouldFail?: boolean;
      failureRate?: number; // 0-1, probability of failure (e.g., 0.3 = 30% chance)
      [key: string]: unknown;
    };

    const action = payload.action || 'default';

    // Check for random failure (if failureRate is set)
    if (payload.failureRate !== undefined && typeof payload.failureRate === 'number') {
      const shouldFailRandomly = Math.random() < payload.failureRate;
      if (shouldFailRandomly) {
        throw new Error(`Random failure triggered (failureRate: ${payload.failureRate})`);
      }
    }

    // Check for explicit failure flag
    if (payload.shouldFail === true) {
      throw new Error(`Job explicitly marked to fail`);
    }

    switch (action) {
      case 'process_data':
        return this.processData(payload);
      
      case 'validate_email':
        return this.validateEmail(payload);
      
      case 'generate_report':
        return this.generateReport(payload);
      
      case 'transform_data':
        return this.transformData(payload);
      
      case 'calculate_statistics':
        return this.calculateStatistics(payload);
      
      case 'simulate_api_call':
        return this.simulateApiCall(payload);
      
      case 'process_file':
        return this.processFile(payload);
      
      case 'send_notification':
        return this.sendNotification(payload);
      
      default:
        return this.defaultProcessing(payload);
    }
  }

  /**
   * Process and transform data
   * Example: Clean, validate, and transform user data
   */
  private async processData(payload: {
    data?: unknown[];
    operation?: string;
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const data = (payload.data as unknown[]) || [];
    const operation = payload.operation as string || 'transform';

    // Simulate data processing work
    await this.simulateWork(100, 300);

    let processed: unknown[] = [];

    switch (operation) {
      case 'clean':
        // Remove null/undefined values
        processed = data.filter(item => item != null);
        break;
      
      case 'transform':
        // Transform array items
        processed = data.map((item, index) => ({
          id: index + 1,
          value: item,
          processed: true,
          timestamp: new Date().toISOString(),
        }));
        break;
      
      case 'aggregate':
        // Calculate sum/average
        const numbers = data.filter(item => typeof item === 'number') as number[];
        processed = [{
          count: numbers.length,
          sum: numbers.reduce((a, b) => a + b, 0),
          average: numbers.length > 0 ? numbers.reduce((a, b) => a + b, 0) / numbers.length : 0,
        }];
        break;
      
      default:
        processed = data;
    }

    return {
      action: 'process_data',
      operation,
      inputCount: data.length,
      outputCount: processed.length,
      processed,
      processedAt: new Date().toISOString(),
    };
  }

  /**
   * Validate email addresses
   * Example: Real email validation logic
   */
  private async validateEmail(payload: {
    emails?: string | string[];
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const emails = Array.isArray(payload.emails) 
      ? payload.emails 
      : typeof payload.emails === 'string' 
        ? [payload.emails] 
        : [];

    await this.simulateWork(50, 200);

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const results = emails.map(email => {
      const isValid = emailRegex.test(email);
      return {
        email,
        valid: isValid,
        domain: isValid ? email.split('@')[1] : null,
      };
    });

    const validCount = results.filter(r => r.valid).length;
    const invalidCount = results.length - validCount;

    return {
      action: 'validate_email',
      total: emails.length,
      valid: validCount,
      invalid: invalidCount,
      results,
      validatedAt: new Date().toISOString(),
    };
  }

  /**
   * Generate a report
   * Example: Aggregate data and create summary
   */
  private async generateReport(payload: {
    reportType?: string;
    data?: Record<string, unknown>;
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const reportType = payload.reportType as string || 'summary';
    const data = payload.data as Record<string, unknown> || {};

    await this.simulateWork(200, 500);

    const report: Record<string, unknown> = {
      type: reportType,
      generatedAt: new Date().toISOString(),
      generatedBy: 'job-queue-system',
    };

    switch (reportType) {
      case 'summary':
        report.summary = {
          totalFields: Object.keys(data).length,
          fieldNames: Object.keys(data),
          hasData: Object.keys(data).length > 0,
        };
        break;
      
      case 'statistics':
        const values = Object.values(data).filter(v => typeof v === 'number') as number[];
        report.statistics = {
          numericFields: values.length,
          sum: values.reduce((a, b) => a + b, 0),
          average: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0,
          min: values.length > 0 ? Math.min(...values) : null,
          max: values.length > 0 ? Math.max(...values) : null,
        };
        break;
      
      case 'full':
        report.data = data;
        report.metadata = {
          size: JSON.stringify(data).length,
          fields: Object.keys(data),
        };
        break;
    }

    return {
      action: 'generate_report',
      report,
      reportId: `report-${Date.now()}`,
    };
  }

  /**
   * Transform data structure
   * Example: Convert between formats, restructure objects
   */
  private async transformData(payload: {
    input?: unknown;
    transformType?: string;
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const input = payload.input;
    const transformType = payload.transformType as string || 'normalize';

    await this.simulateWork(150, 400);

    let output: unknown = input;

    switch (transformType) {
      case 'normalize':
        // Normalize object keys to lowercase
        if (typeof input === 'object' && input !== null && !Array.isArray(input)) {
          const obj = input as Record<string, unknown>;
          output = Object.keys(obj).reduce((acc, key) => {
            acc[key.toLowerCase()] = obj[key];
            return acc;
          }, {} as Record<string, unknown>);
        }
        break;
      
      case 'flatten':
        // Flatten nested objects
        if (typeof input === 'object' && input !== null) {
          output = this.flattenObject(input as Record<string, unknown>);
        }
        break;
      
      case 'enrich':
        // Add metadata to data
        if (typeof input === 'object' && input !== null) {
          output = {
            ...(input as Record<string, unknown>),
            _metadata: {
              transformedAt: new Date().toISOString(),
              transformType,
              version: '1.0',
            },
          };
        }
        break;
    }

    return {
      action: 'transform_data',
      transformType,
      inputSize: JSON.stringify(input).length,
      outputSize: JSON.stringify(output).length,
      output,
      transformedAt: new Date().toISOString(),
    };
  }

  /**
   * Calculate statistics from data
   * Example: Real statistical calculations
   */
  private async calculateStatistics(payload: {
    numbers?: number[];
    dataset?: unknown[];
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const numbers = payload.numbers as number[] || [];
    const dataset = payload.dataset as unknown[] || [];

    await this.simulateWork(100, 300);

    // Extract numbers from dataset if provided
    const allNumbers = numbers.length > 0 
      ? numbers 
      : dataset.filter(item => typeof item === 'number') as number[];

    if (allNumbers.length === 0) {
      return {
        action: 'calculate_statistics',
        error: 'No numeric data provided',
        calculatedAt: new Date().toISOString(),
      };
    }

    const sorted = [...allNumbers].sort((a, b) => a - b);
    const sum = allNumbers.reduce((a, b) => a + b, 0);
    const mean = sum / allNumbers.length;
    const median = sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];
    
    const variance = allNumbers.reduce((acc, num) => acc + Math.pow(num - mean, 2), 0) / allNumbers.length;
    const stdDev = Math.sqrt(variance);

    return {
      action: 'calculate_statistics',
      count: allNumbers.length,
      sum,
      mean: Math.round(mean * 100) / 100,
      median: Math.round(median * 100) / 100,
      min: Math.min(...allNumbers),
      max: Math.max(...allNumbers),
      variance: Math.round(variance * 100) / 100,
      standardDeviation: Math.round(stdDev * 100) / 100,
      calculatedAt: new Date().toISOString(),
    };
  }

  /**
   * Simulate API call to external service
   * Example: Realistic API interaction simulation
   */
  private async simulateApiCall(payload: {
    endpoint?: string;
    method?: string;
    data?: unknown;
    shouldFail?: boolean;
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const endpoint = payload.endpoint as string || 'https://api.example.com/data';
    const method = (payload.method as string || 'GET').toUpperCase();
    const shouldFail = payload.shouldFail === true;

    // Simulate network latency
    await this.simulateWork(200, 800);

    if (shouldFail) {
      throw new Error(`API call failed: ${method} ${endpoint} returned 500`);
    }

    return {
      action: 'simulate_api_call',
      endpoint,
      method,
      statusCode: 200,
      response: {
        success: true,
        data: payload.data || { message: 'API call successful' },
        timestamp: new Date().toISOString(),
      },
      duration: Math.floor(Math.random() * 600 + 200),
      calledAt: new Date().toISOString(),
    };
  }

  /**
   * Process file (simulated)
   * Example: File parsing, validation, transformation
   */
  private async processFile(payload: {
    filename?: string;
    fileType?: string;
    content?: string;
    operation?: string;
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const filename = payload.filename as string || 'unknown.txt';
    const fileType = payload.fileType as string || 'text';
    const content = payload.content as string || '';
    const operation = payload.operation as string || 'parse';

    await this.simulateWork(300, 700);

    let processed: Record<string, unknown> = {
      filename,
      fileType,
      originalSize: content.length,
    };

    switch (operation) {
      case 'parse':
        if (fileType === 'json') {
          try {
            const parsed = JSON.parse(content);
            processed.parsed = parsed;
            processed.valid = true;
          } catch {
            processed.valid = false;
            processed.error = 'Invalid JSON';
          }
        } else if (fileType === 'csv') {
          const lines = content.split('\n').filter(line => line.trim());
          processed.lines = lines.length;
          processed.headers = lines[0]?.split(',') || [];
          processed.rows = lines.slice(1).length;
        }
        break;
      
      case 'validate':
        processed.valid = content.length > 0;
        processed.hasContent = content.trim().length > 0;
        processed.lineCount = content.split('\n').length;
        break;
      
      case 'transform':
        processed.transformed = content.toUpperCase();
        processed.transformedSize = processed.transformed.length;
        break;
    }

    return {
      action: 'process_file',
      operation,
      ...processed,
      processedAt: new Date().toISOString(),
    };
  }

  /**
   * Send notification (simulated)
   * Example: Email, SMS, push notification simulation
   */
  private async sendNotification(payload: {
    type?: string;
    recipient?: string;
    message?: string;
    [key: string]: unknown;
  }): Promise<Record<string, unknown>> {
    const type = payload.type as string || 'email';
    const recipient = payload.recipient as string || 'user@example.com';
    const message = payload.message as string || 'Notification message';

    await this.simulateWork(100, 400);

    return {
      action: 'send_notification',
      type,
      recipient,
      message,
      status: 'sent',
      notificationId: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      sentAt: new Date().toISOString(),
    };
  }

  /**
   * Default processing for unknown actions
   */
  private async defaultProcessing(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    await this.simulateWork(100, 300);

    return {
      action: 'default',
      processed: true,
      payload,
      processedAt: new Date().toISOString(),
    };
  }

  /**
   * Flatten nested object helper
   */
  private flattenObject(obj: Record<string, unknown>, prefix = ''): Record<string, unknown> {
    const flattened: Record<string, unknown> = {};
    
    for (const key in obj) {
      const newKey = prefix ? `${prefix}.${key}` : key;
      const value = obj[key];
      
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        Object.assign(flattened, this.flattenObject(value as Record<string, unknown>, newKey));
      } else {
        flattened[newKey] = value;
      }
    }
    
    return flattened;
  }

  /**
   * Simulate actual work with realistic delay
   * Replaces simple setTimeout with more realistic processing time
   */
  private async simulateWork(minMs: number, maxMs: number): Promise<void> {
    const delay = Math.floor(Math.random() * (maxMs - minMs) + minMs);
    
    // Simulate CPU-bound work with actual computation
    const start = Date.now();
    while (Date.now() - start < delay) {
      // Do some actual computation
      Math.sqrt(Math.random() * 1000000);
    }
  }
}

