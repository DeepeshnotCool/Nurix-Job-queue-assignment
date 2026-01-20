import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  log: ['query', 'info', 'warn', 'error'],
});

async function createTenant() {
  try {
    // Delete existing tenant if any
    await prisma.tenant.deleteMany({
      where: { apiKey: 'test-key-123' },
    });
    
    // Create tenant using Prisma
    const tenant = await prisma.tenant.create({
      data: {
        apiKey: 'test-key-123',
        name: 'Test Tenant',
      },
    });
    
    console.log('✅ Tenant created via Prisma:', tenant);
    
    // Verify it exists
    const found = await prisma.tenant.findUnique({
      where: { apiKey: 'test-key-123' },
    });
    
    console.log('✅ Verification - Found tenant:', found);
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    await prisma.$disconnect();
  }
}

createTenant();

