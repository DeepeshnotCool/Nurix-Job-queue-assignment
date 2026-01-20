/**
 * FileProcessingJobProcessor - Realistic job processor
 * Demonstrates meaningful work: File operations, parsing, transformation
 * 
 * This processor shows how a job queue would handle:
 * - File parsing (CSV, JSON, etc.)
 * - File transformation
 * - Data extraction
 * - Report generation
 */

import { JobProcessor } from './JobProcessor';
import { Job } from '../domain/entities/Job';

interface FileProcessingPayload {
  operation: 'parse' | 'transform' | 'extract' | 'generate';
  filePath?: string;
  fileContent?: string; // For demo, can pass content directly
  format?: 'csv' | 'json' | 'text';
  options?: {
    delimiter?: string;
    headers?: boolean;
    outputFormat?: string;
  };
  shouldFail?: boolean;
}

export class FileProcessingJobProcessor implements JobProcessor {
  async process(job: Job): Promise<Record<string, unknown>> {
    const payload = job.payload as unknown as FileProcessingPayload;
    const startTime = Date.now();

    try {
      let result: Record<string, unknown>;

      switch (payload.operation) {
        case 'parse':
          result = await this.parseFile(payload);
          break;
        case 'transform':
          result = await this.transformFile(payload);
          break;
        case 'extract':
          result = await this.extractData(payload);
          break;
        case 'generate':
          result = await this.generateReport(payload);
          break;
        default:
          throw new Error(`Unknown operation: ${payload.operation}`);
      }

      const processingTime = Date.now() - startTime;

      return {
        success: true,
        operation: payload.operation,
        result,
        processingTimeMs: processingTime,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Parse a file (CSV, JSON, etc.)
   */
  private async parseFile(payload: FileProcessingPayload): Promise<Record<string, unknown>> {
    await this.simulateWork(200, 600);

    if (payload.shouldFail) {
      throw new Error('File parsing failed: Invalid file format or corrupted data');
    }

    const content = payload.fileContent || this.getSampleContent(payload.format || 'json');
    const parsed = this.parseContent(content, payload.format || 'json');

    return {
      parsed: true,
      format: payload.format,
      records: Array.isArray(parsed) ? parsed.length : 1,
      sample: Array.isArray(parsed) ? parsed.slice(0, 3) : parsed,
    };
  }

  /**
   * Transform file content
   */
  private async transformFile(payload: FileProcessingPayload): Promise<Record<string, unknown>> {
    await this.simulateWork(300, 800);

    if (payload.shouldFail) {
      throw new Error('File transformation failed: Unsupported format conversion');
    }

    const content = payload.fileContent || this.getSampleContent(payload.format || 'json');
    const transformed = this.transformContent(content, payload.format || 'json', payload.options);

    return {
      transformed: true,
      inputFormat: payload.format,
      outputFormat: payload.options?.outputFormat || payload.format,
      originalSize: content.length,
      transformedSize: transformed.length,
      compressionRatio: ((1 - transformed.length / content.length) * 100).toFixed(2) + '%',
    };
  }

  /**
   * Extract data from file
   */
  private async extractData(payload: FileProcessingPayload): Promise<Record<string, unknown>> {
    await this.simulateWork(250, 700);

    if (payload.shouldFail) {
      throw new Error('Data extraction failed: Pattern not found or invalid structure');
    }

    const content = payload.fileContent || this.getSampleContent(payload.format || 'json');
    const extracted = this.extractPatterns(content);

    return {
      extracted: true,
      patternsFound: extracted.patterns.length,
      statistics: extracted.statistics,
      sample: extracted.patterns.slice(0, 5),
    };
  }

  /**
   * Generate a report
   */
  private async generateReport(payload: FileProcessingPayload): Promise<Record<string, unknown>> {
    await this.simulateWork(400, 1000);

    if (payload.shouldFail) {
      throw new Error('Report generation failed: Insufficient data or template error');
    }

    const report = {
      title: 'Job Processing Report',
      generatedAt: new Date().toISOString(),
      summary: {
        totalJobs: Math.floor(Math.random() * 1000) + 100,
        successful: Math.floor(Math.random() * 900) + 90,
        failed: Math.floor(Math.random() * 50) + 5,
        averageProcessingTime: (Math.random() * 500 + 100).toFixed(2) + 'ms',
      },
      sections: [
        { name: 'Overview', data: 'Job processing statistics' },
        { name: 'Performance', data: 'Processing times and throughput' },
        { name: 'Errors', data: 'Error analysis and trends' },
      ],
    };

    return {
      generated: true,
      report,
      format: 'json',
      size: JSON.stringify(report).length,
    };
  }

  /**
   * Parse content based on format
   */
  private parseContent(content: string, format: string): unknown {
    if (format === 'json') {
      try {
        return JSON.parse(content);
      } catch {
        return { raw: content };
      }
    }
    if (format === 'csv') {
      return content.split('\n').map((line) => line.split(','));
    }
    return { text: content };
  }

  /**
   * Transform content
   */
  private transformContent(content: string, format: string, options?: FileProcessingPayload['options']): string {
    if (format === 'csv' && options?.outputFormat === 'json') {
      const lines = content.split('\n');
      const headers = options.headers ? lines[0].split(',') : [];
      const data = (options.headers ? lines.slice(1) : lines).map((line) => {
        const values = line.split(options?.delimiter || ',');
        if (headers.length > 0) {
          return headers.reduce((acc, header, i) => {
            acc[header.trim()] = values[i]?.trim() || '';
            return acc;
          }, {} as Record<string, string>);
        }
        return values;
      });
      return JSON.stringify(data, null, 2);
    }
    return content.toUpperCase(); // Simple transformation
  }

  /**
   * Extract patterns from content
   */
  private extractPatterns(content: string): { patterns: string[]; statistics: Record<string, unknown> } {
    // Extract email-like patterns
    const emailPattern = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const emails = content.match(emailPattern) || [];

    // Extract numbers
    const numberPattern = /\d+/g;
    const numbers = content.match(numberPattern) || [];

    // Extract URLs
    const urlPattern = /https?:\/\/[^\s]+/g;
    const urls = content.match(urlPattern) || [];

    return {
      patterns: [...emails, ...numbers.slice(0, 5), ...urls],
      statistics: {
        emailsFound: emails.length,
        numbersFound: numbers.length,
        urlsFound: urls.length,
        totalPatterns: emails.length + numbers.length + urls.length,
      },
    };
  }

  /**
   * Get sample content for demo
   */
  private getSampleContent(format: string): string {
    if (format === 'csv') {
      return 'name,email,age\nJohn Doe,john@example.com,30\nJane Smith,jane@example.com,25';
    }
    if (format === 'json') {
      return JSON.stringify([
        { id: 1, name: 'Item 1', value: 100 },
        { id: 2, name: 'Item 2', value: 200 },
        { id: 3, name: 'Item 3', value: 300 },
      ]);
    }
    return 'Sample text content for processing';
  }

  /**
   * Simulate actual work
   */
  private async simulateWork(minMs: number, maxMs: number): Promise<void> {
    const duration = Math.random() * (maxMs - minMs) + minMs;
    const start = Date.now();
    
    let iterations = 0;
    while (Date.now() - start < duration && iterations < 2000) {
      Math.sqrt(Math.random() * 1000000);
      iterations++;
    }
    
    const elapsed = Date.now() - start;
    if (elapsed < minMs) {
      await new Promise((resolve) => setTimeout(resolve, minMs - elapsed));
    }
  }
}

