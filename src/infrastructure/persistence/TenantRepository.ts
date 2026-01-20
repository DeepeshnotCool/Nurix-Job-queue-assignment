/**
 * Tenant repository for authentication
 * Simple implementation for API key lookup
 */

import { prisma } from './prisma';

export interface Tenant {
  id: string;
  apiKey: string;
  name: string;
}

export class TenantRepository {
  async findByApiKey(apiKey: string): Promise<Tenant | null> {
    // Trim whitespace and normalize
    const normalizedKey = apiKey.trim();
    
    const tenant = await prisma.tenant.findUnique({
      where: { apiKey: normalizedKey },
    });

    if (!tenant) {
      // Debug: log all tenants to see what's in DB
      const allTenants = await prisma.tenant.findMany();
      console.log('All tenants in DB:', allTenants.map(t => ({ id: t.id, apiKey: t.apiKey })));
      console.log('Looking for API key:', normalizedKey);
      return null;
    }

    return {
      id: tenant.id,
      apiKey: tenant.apiKey,
      name: tenant.name,
    };
  }
}

