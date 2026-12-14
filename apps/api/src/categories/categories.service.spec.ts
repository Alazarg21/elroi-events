import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { CategoriesService } from './categories.service.js';

describe('CategoriesService', () => {
  let categoriesService: CategoriesService;
  const prisma = {
    category: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.category.findMany.mockReset();
    prisma.category.findUnique.mockReset();

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        CategoriesService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    categoriesService = app.get<CategoriesService>(CategoriesService);
  });

  it('lists categories by name and selects only public fields', async () => {
    prisma.category.findMany.mockResolvedValue([]);

    await categoriesService.findAll();

    expect(prisma.category.findMany).toHaveBeenCalledWith({
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
      },
      orderBy: { name: 'asc' },
    });
  });

  it('returns a category by ID', async () => {
    const category = {
      id: 'category-1',
      name: 'Concerts',
      slug: 'concerts',
      description: null,
    };
    prisma.category.findUnique.mockResolvedValue(category);

    await expect(categoriesService.findOne('category-1')).resolves.toEqual(
      category,
    );
  });

  it('throws NotFoundException when the category does not exist', async () => {
    prisma.category.findUnique.mockResolvedValue(null);

    await expect(
      categoriesService.findOne('missing-category'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
