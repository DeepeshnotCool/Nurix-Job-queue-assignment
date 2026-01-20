/**
 * ApiCallJobProcessor - Realistic job processor
 * Demonstrates meaningful work: External API calls, webhooks, integrations
 * 
 * This processor shows how a job queue would handle:
 * - External API calls
 * - Webhook notifications
 * - Third-party integrations
 * - Retry logic for transient failures
 */

import { JobProcessor } from './JobProcessor';
import { Job } from '../domain/entities/Job';

interface ApiCallPayload {
  endpoint: string;
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  data?: Record<string, unknown>;
  headers?: Record<string, string>;
  timeout?: number;
  shouldFail?: boolean; // For testing
  simulateNetworkDelay?: boolean;
}

export class ApiCallJobProcessor implements JobProcessor {
  async process(job: Job): Promise<Record<string, unknown>> {
    const payload = job.payload as unknown as ApiCallPayload;
    const startTime = Date.now();

    try {
      // Simulate network delay
      if (payload.simulateNetworkDelay !== false) {
        await this.simulateNetworkDelay();
      }

      // Simulate API call
      const result = await this.callExternalApi(payload);

      const processingTime = Date.now() - startTime;

      return {
        success: true,
        endpoint: payload.endpoint,
        method: payload.method,
        statusCode: result.statusCode,
        response: result.data,
        processingTimeMs: processingTime,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      throw error;
    }
  }

  /**
   * Simulate external API call
   */
  private async callExternalApi(payload: ApiCallPayload): Promise<{ statusCode: number; data: unknown }> {
    // Simulate API processing time (50-300ms)
    await this.simulateWork(50, 300);

    if (payload.shouldFail) {
      // Simulate different failure types
      const errorType = Math.random();
      if (errorType < 0.3) {
        throw new Error('API Error: Connection timeout');
      } else if (errorType < 0.6) {
        throw new Error('API Error: 500 Internal Server Error');
      } else {
        throw new Error('API Error: Invalid response format');
      }
    }

    // Simulate successful API response
    const statusCode = payload.method === 'POST' ? 201 : 200;
    
    return {
      statusCode,
      data: {
        id: `ext-${Date.now()}`,
        message: `Successfully ${payload.method} to ${payload.endpoint}`,
        receivedData: payload.data,
        processed: true,
      },
    };
  }

  /**
   * Simulate network delay
   */
  private async simulateNetworkDelay(): Promise<void> {
    // Simulate network latency (20-150ms)
    const delay = Math.random() * 130 + 20;
    await new Promise((resolve) => setTimeout(resolve, delay));
  }

  /**
   * Simulate actual work
   */
  private async simulateWork(minMs: number, maxMs: number): Promise<void> {
    const duration = Math.random() * (maxMs - minMs) + minMs;
    const start = Date.now();
    
    // Simulate CPU work
    let iterations = 0;
    while (Date.now() - start < duration && iterations < 1000) {
      Math.sqrt(Math.random() * 1000000);
      iterations++;
    }
    
    const elapsed = Date.now() - start;
    if (elapsed < minMs) {
      await new Promise((resolve) => setTimeout(resolve, minMs - elapsed));
    }
  }
}

