import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { DEFAULT_CATEGORIES } from '@fintrack/shared';

const prisma = new PrismaClient();

async function main() {
  const demoEmail = 'demo@fintrack.id';
  const passwordHash = await bcrypt.hash('Demo1234!', 12);

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    update: {},
    create: {
      email: demoEmail,
      passwordHash,
      fullName: 'Budi Santoso',
      emailVerifiedAt: new Date(),
      defaultCurrency: 'IDR',
      locale: 'id-ID',
      timezone: 'Asia/Jakarta',
    },
  });

  // 1. Seed kategori bawaan Indonesia secara idempotent
  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: {
        userId_name_type: {
          userId: user.id,
          name: cat.name,
          type: cat.type,
        },
      },
      update: {},
      create: {
        userId: user.id,
        name: cat.name,
        type: cat.type,
        icon: cat.icon,
        color: cat.color,
        sortOrder: cat.sortOrder,
        isSystem: true,
      },
    });
  }

  // 2. Seed dompet awal bila user belum punya akun
  const existingAccounts = await prisma.account.count({ where: { userId: user.id } });
  if (existingAccounts === 0) {
    const [bca, gopay, cash] = await Promise.all([
      prisma.account.create({
        data: {
          userId: user.id,
          name: 'BCA Utama',
          type: 'BANK',
          institutionName: 'Bank Central Asia',
          currency: 'IDR',
          initialBalance: '12500000.00',
          currentBalance: '12500000.00',
          color: '#1D4ED8',
          icon: 'landmark',
        },
      }),
      prisma.account.create({
        data: {
          userId: user.id,
          name: 'GoPay',
          type: 'EWALLET',
          institutionName: 'GoTo Financial',
          currency: 'IDR',
          initialBalance: '850000.00',
          currentBalance: '815000.00',
          color: '#00AA13',
          icon: 'smartphone',
        },
      }),
      prisma.account.create({
        data: {
          userId: user.id,
          name: 'Dompet Tunai',
          type: 'CASH',
          currency: 'IDR',
          initialBalance: '500000.00',
          currentBalance: '500000.00',
          color: '#0F766E',
          icon: 'banknote',
        },
      }),
    ]);

    const foodCat = await prisma.category.findFirst({
      where: { userId: user.id, name: 'Makan & Minum', type: 'EXPENSE' },
    });
    const salaryCat = await prisma.category.findFirst({
      where: { userId: user.id, name: 'Gaji', type: 'INCOME' },
    });
    const billsCat = await prisma.category.findFirst({
      where: { userId: user.id, name: 'Tagihan & Utilitas', type: 'EXPENSE' },
    });

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;

    if (salaryCat) {
      await prisma.transaction.create({
        data: {
          userId: user.id,
          accountId: bca.id,
          categoryId: salaryCat.id,
          type: 'INCOME',
          amount: '10000000.00',
          currency: 'IDR',
          exchangeRate: '1',
          baseAmount: '10000000.00',
          date: new Date(year, month - 1, 1, 9, 0, 0),
          merchant: 'PT Teknologi Nusantara',
          note: 'Gaji bulanan',
          source: 'MANUAL',
        },
      });
    }

    if (foodCat) {
      await prisma.transaction.create({
        data: {
          userId: user.id,
          accountId: gopay.id,
          categoryId: foodCat.id,
          type: 'EXPENSE',
          amount: '35000.00',
          currency: 'IDR',
          exchangeRate: '1',
          baseAmount: '35000.00',
          date: now,
          merchant: 'Warteg Bahari',
          note: 'Makan siang',
          source: 'MANUAL',
        },
      });

      await prisma.budget.upsert({
        where: {
          userId_categoryId_month_year: {
            userId: user.id,
            categoryId: foodCat.id,
            month,
            year,
          },
        },
        update: {},
        create: {
          userId: user.id,
          categoryId: foodCat.id,
          month,
          year,
          limitAmount: '2000000.00',
          currency: 'IDR',
        },
      });
    }

    await prisma.goal.create({
      data: {
        userId: user.id,
        linkedAccountId: bca.id,
        name: 'Dana Darurat 6 Bulan',
        targetAmount: '30000000.00',
        currentAmount: '12000000.00',
        currency: 'IDR',
        deadline: new Date(year + 1, month - 1, 1),
        icon: 'shield',
        color: '#0F766E',
      },
    });

    if (billsCat) {
      await prisma.bill.create({
        data: {
          userId: user.id,
          accountId: bca.id,
          categoryId: billsCat.id,
          name: 'Internet Rumah',
          amount: '350000.00',
          currency: 'IDR',
          dueDate: new Date(year, month - 1, 20),
          isRecurring: true,
          frequency: 'MONTHLY',
          reminderDaysBefore: 3,
          status: 'UPCOMING',
        },
      });
    }

    // Keep reference to cash wallet to avoid unused variable warning
    void cash;
  }

  console.log(`Seed selesai untuk demo user: ${user.email} (Password: Demo1234!)`);
}

main()
  .catch((error) => {
    console.error('Seed gagal:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
