/**
 * Prisma implementation of JobRepository
 * Handles persistence operations for jobs
 */

import { Prisma } from '@prisma/client';
import { IJobRepository } from '../../application/interfaces/IJobRepository';
import { Job, CreateJobInput, UpdateJobInput } from '../../domain/entities/Job';
import { JobStatus } from '../../domain/enums/JobStatus';
import { prisma } from './prisma';

/**
 * Map Prisma job model to domain entity
 */
function mapPrismaToDomain(prismaJob: {
  id: string;
  tenantId: string;
  status: string;
  payload: string;
  idempotencyKey: string | null;
  leaseUntil: Date | null;
  workerId: string | null;
  attempts: number;
  maxAttempts: number;
  errorMessage: string | null;
  result: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  failedAt: Date | null;
}): Job {
  return {
    id: prismaJob.id,
    tenantId: prismaJob.tenantId,
    status: prismaJob.status as JobStatus,
    payload: JSON.parse(prismaJob.payload),
    idempotencyKey: prismaJob.idempotencyKey ?? undefined,
    leaseUntil: prismaJob.leaseUntil ?? undefined,
    workerId: prismaJob.workerId ?? undefined,
    attempts: prismaJob.attempts,
    maxAttempts: prismaJob.maxAttempts,
    errorMessage: prismaJob.errorMessage ?? undefined,
    result: prismaJob.result ? JSON.parse(prismaJob.result) : undefined,
    createdAt: prismaJob.createdAt,
    updatedAt: prismaJob.updatedAt,
    completedAt: prismaJob.completedAt ?? undefined,
    failedAt: prismaJob.failedAt ?? undefined,
  };
}

export class JobRepository implements IJobRepository {
  async create(input: CreateJobInput): Promise<Job> {
    try {
      const prismaJob = await prisma.job.create({
        data: {
          tenantId: input.tenantId,
          status: JobStatus.PENDING,
          payload: JSON.stringify(input.payload),
          idempotencyKey: input.idempotencyKey ?? null,
          maxAttempts: input.maxAttempts ?? 3,
        },
      });

      return mapPrismaToDomain(prismaJob);
    } catch (error) {
      // Handle unique constraint violation (idempotency key)
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new Error(
          `Job with idempotency key already exists for this tenant`
        );
      }
      throw error;
    }
  }

  async findById(id: string): Promise<Job | null> {
    const prismaJob = await prisma.job.findUnique({
      where: { id },
    });

    return prismaJob ? mapPrismaToDomain(prismaJob) : null;
  }

  async findByIdempotencyKey(
    tenantId: string,
    idempotencyKey: string
  ): Promise<Job | null> {
    const prismaJob = await prisma.job.findUnique({
      where: {
        tenantId_idempotencyKey: {
          tenantId,
          idempotencyKey,
        },
      },
    });

    return prismaJob ? mapPrismaToDomain(prismaJob) : null;
  }

  async update(id: string, input: UpdateJobInput): Promise<Job> {
    const updateData: Prisma.JobUpdateInput = {
      ...(input.status && { status: input.status }),
      // Handle leaseUntil: undefined means clear (set to null), missing means don't update
      ...('leaseUntil' in input && { leaseUntil: input.leaseUntil ?? null }),
      // Handle workerId: undefined means clear (set to null), missing means don't update
      ...('workerId' in input && { workerId: input.workerId ?? null }),
      ...(input.attempts !== undefined && { attempts: input.attempts }),
      ...(input.errorMessage !== undefined && { errorMessage: input.errorMessage }),
      ...(input.result !== undefined && { result: input.result ? JSON.stringify(input.result) : null }),
      ...(input.completedAt !== undefined && { completedAt: input.completedAt }),
      ...(input.failedAt !== undefined && { failedAt: input.failedAt }),
    };

    const prismaJob = await prisma.job.update({
      where: { id },
      data: updateData,
    });

    return mapPrismaToDomain(prismaJob);
  }

  async findLeasableJobs(limit: number): Promise<Job[]> {
    const now = new Date();
    const prismaJobs = await prisma.job.findMany({
      where: {
        status: JobStatus.PENDING,
        OR: [
          { leaseUntil: null },
          { leaseUntil: { lt: now } },
        ],
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
    });

    return prismaJobs.map(mapPrismaToDomain);
  }

  async leaseJob(
    jobId: string,
    workerId: string,
    leaseUntil: Date
  ): Promise<Job | null> {
    const now = new Date();

    // Atomic update: only succeeds if job is PENDING and lease is expired/null
    const prismaJob = await prisma.job.updateMany({
      where: {
        id: jobId,
        status: JobStatus.PENDING,
        OR: [
          { leaseUntil: null },
          { leaseUntil: { lt: now } },
        ],
      },
      data: {
        status: JobStatus.RUNNING,
        leaseUntil,
        workerId,
      },
    });

    // If no rows updated, job was already leased or not found
    if (prismaJob.count === 0) {
      return null;
    }

    // Fetch the updated job
    const updated = await prisma.job.findUnique({
      where: { id: jobId },
    });

    return updated ? mapPrismaToDomain(updated) : null;
  }

  async findByTenantAndStatus(
    tenantId: string,
    status: JobStatus,
    limit?: number
  ): Promise<Job[]> {
    const prismaJobs = await prisma.job.findMany({
      where: {
        tenantId,
        status,
      },
      orderBy: { createdAt: 'desc' },
      ...(limit && { take: limit }),
    });

    return prismaJobs.map(mapPrismaToDomain);
  }

  async countByTenantAndStatus(
    tenantId: string,
    status: JobStatus
  ): Promise<number> {
    return prisma.job.count({
      where: {
        tenantId,
        status,
      },
    });
  }

  async findFailedJobs(maxAttempts: number): Promise<Job[]> {
    const prismaJobs = await prisma.job.findMany({
      where: {
        status: JobStatus.FAILED,
        attempts: {
          gte: maxAttempts,
        },
      },
      orderBy: { failedAt: 'desc' },
    });

    return prismaJobs.map(mapPrismaToDomain);
  }
}

