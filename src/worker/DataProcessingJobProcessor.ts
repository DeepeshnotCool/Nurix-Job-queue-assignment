/**
 * DataProcessingJobProcessor - Realistic job processor
 * Demonstrates meaningful work: data transformation, validation, aggregation
 * 
 * This processor shows how a job queue would handle:
 * - CSV/data processing
 * - Data transformation
 * - Validation
 * - Aggregation
 * - Error handling
 */

import { JobProcessor } from './JobProcessor';
import { Job } from '../domain/entities/Job';

interface DataProcessingPayload {
  operation: 'transform' | 'validate' | 'aggregate' | 'calculate';
  data?: unknown[];
  config?: {
    format?: 'json' | 'csv';
    rules?: Record<string, unknown>;
  };
  shouldFail?: boolean; // For testing failure scenarios
}

export class DataProcessingJobProcessor implements JobProcessor {
  async process(job: Job): Promise<Record<string, unknown>> {
    const payload = job.payload as unknown as DataProcessingPayload;
    const startTime = Date.now();

    try {
      let result: Record<string, unknown>;

      switch (payload.operation) {
        case 'transform':
          result = await this.transformData(payload);
          break;
        case 'validate':
          result = await this.validateData(payload);
          break;
        case 'aggregate':
          result = await this.aggregateData(payload);
          break;
        case 'calculate':
          result = await this.calculateStatistics(payload);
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
        recordsProcessed: Array.isArray(payload.data) ? payload.data.length : 0,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      // Re-throw to trigger retry mechanism
      throw error;
    }
  }

  /**
   * Transform data (e.g., CSV to JSON, data normalization)
   */
  private async transformData(payload: DataProcessingPayload): Promise<Record<string, unknown>> {
    // Simulate data transformation work
    await this.simulateWork(200, 500);

    if (payload.shouldFail) {
      throw new Error('Data transformation failed: Invalid data format');
    }

    const data = payload.data || [];
    const transformed = data.map((item: unknown, index: number) => ({
      id: index + 1,
      original: item,
      transformed: this.normalizeItem(item),
      processedAt: new Date().toISOString(),
    }));

    return {
      transformed: true,
      inputCount: data.length,
      outputCount: transformed.length,
      sample: transformed.slice(0, 3), // Return first 3 as sample
    };
  }

  /**
   * Validate data (e.g., schema validation, data quality checks)
   */
  private async validateData(payload: DataProcessingPayload): Promise<Record<string, unknown>> {
    // Simulate validation work
    await this.simulateWork(150, 400);

    if (payload.shouldFail) {
      throw new Error('Validation failed: Data does not meet quality standards');
    }

    const data = payload.data || [];
    const validationResults = data.map((item: unknown, index: number) => {
      const isValid = this.validateItem(item);
      return {
        index,
        valid: isValid,
        errors: isValid ? [] : ['Missing required fields'],
      };
    });

    const validCount = validationResults.filter((r) => r.valid).length;
    const invalidCount = validationResults.length - validCount;

    return {
      validated: true,
      totalRecords: data.length,
      validRecords: validCount,
      invalidRecords: invalidCount,
      validationRate: ((validCount / data.length) * 100).toFixed(2) + '%',
      details: validationResults.slice(0, 5), // Sample results
    };
  }

  /**
   * Aggregate data (e.g., sum, average, group by)
   */
  private async aggregateData(payload: DataProcessingPayload): Promise<Record<string, unknown>> {
    // Simulate aggregation work
    await this.simulateWork(300, 600);

    if (payload.shouldFail) {
      throw new Error('Aggregation failed: Insufficient data');
    }

    const data = payload.data || [];
    
    // Simulate numeric aggregation
    const numericData = data.filter((item) => typeof item === 'number' || (typeof item === 'object' && item !== null && 'value' in item));
    
    const sum = numericData.reduce((acc: number, item: unknown) => {
      const value = typeof item === 'number' ? item : (item as { value?: number })?.value || 0;
      return acc + value;
    }, 0);

    const average = numericData.length > 0 ? sum / numericData.length : 0;
    const min = numericData.length > 0 
      ? Math.min(...numericData.map((item: unknown) => typeof item === 'number' ? item : (item as { value?: number })?.value || 0))
      : 0;
    const max = numericData.length > 0
      ? Math.max(...numericData.map((item: unknown) => typeof item === 'number' ? item : (item as { value?: number })?.value || 0))
      : 0;

    return {
      aggregated: true,
      totalRecords: data.length,
      numericRecords: numericData.length,
      statistics: {
        sum: sum.toFixed(2),
        average: average.toFixed(2),
        min: min.toFixed(2),
        max: max.toFixed(2),
        count: numericData.length,
      },
    };
  }

  /**
   * Calculate statistics (e.g., analytics, metrics)
   */
  private async calculateStatistics(payload: DataProcessingPayload): Promise<Record<string, unknown>> {
    // Simulate calculation work
    await this.simulateWork(250, 700);

    if (payload.shouldFail) {
      throw new Error('Calculation failed: Division by zero or invalid input');
    }

    const data = payload.data || [];
    
    // Calculate various statistics
    const stats = {
      total: data.length,
      types: this.countTypes(data),
      distribution: this.calculateDistribution(data),
      complexity: this.estimateComplexity(data),
    };

    return {
      calculated: true,
      statistics: stats,
      metadata: {
        calculationMethod: 'standard',
        confidence: 'high',
      },
    };
  }

  /**
   * Helper: Normalize a data item
   */
  private normalizeItem(item: unknown): unknown {
    if (typeof item === 'string') {
      return item.trim().toLowerCase();
    }
    if (typeof item === 'object' && item !== null) {
      return Object.keys(item as Record<string, unknown>).reduce((acc, key) => {
        acc[key.toLowerCase()] = (item as Record<string, unknown>)[key];
        return acc;
      }, {} as Record<string, unknown>);
    }
    return item;
  }

  /**
   * Helper: Validate a data item
   */
  private validateItem(item: unknown): boolean {
    if (item === null || item === undefined) {
      return false;
    }
    if (typeof item === 'object') {
      return Object.keys(item as Record<string, unknown>).length > 0;
    }
    return true;
  }

  /**
   * Helper: Count data types
   */
  private countTypes(data: unknown[]): Record<string, number> {
    const types: Record<string, number> = {};
    data.forEach((item) => {
      const type = Array.isArray(item) ? 'array' : typeof item;
      types[type] = (types[type] || 0) + 1;
    });
    return types;
  }

  /**
   * Helper: Calculate distribution
   */
  private calculateDistribution(data: unknown[]): Record<string, string> {
    const total = data.length;
    if (total === 0) return {};
    
    const types = this.countTypes(data);
    return Object.keys(types).reduce((acc, type) => {
      acc[type] = ((types[type] / total) * 100).toFixed(1) + '%';
      return acc;
    }, {} as Record<string, string>);
  }

  /**
   * Helper: Estimate data complexity
   */
  private estimateComplexity(data: unknown[]): string {
    if (data.length === 0) return 'empty';
    if (data.length < 10) return 'low';
    if (data.length < 100) return 'medium';
    if (data.length < 1000) return 'high';
    return 'very-high';
  }

  /**
   * Simulate actual work (CPU-bound operations)
   */
  private async simulateWork(minMs: number, maxMs: number): Promise<void> {
    const duration = Math.random() * (maxMs - minMs) + minMs;
    
    // Simulate CPU work with actual computation
    const start = Date.now();
    let iterations = 0;
    const targetIterations = Math.floor(duration / 2); // Adjust based on duration
    
    while (Date.now() - start < duration && iterations < targetIterations) {
      // Simulate actual computation work
      Math.sqrt(Math.random() * 1000000);
      iterations++;
    }
    
    // Ensure minimum duration
    const elapsed = Date.now() - start;
    if (elapsed < minMs) {
      await new Promise((resolve) => setTimeout(resolve, minMs - elapsed));
    }
  }
}

