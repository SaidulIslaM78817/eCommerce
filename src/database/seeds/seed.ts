import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../../modules/user/entities/user.entity';
import { Product } from '../../modules/product/entities/product.entity';
import { SubProduct } from '../../modules/product/entities/sub-product.entity';
import { UserRole } from '../../common/constants';

async function seed() {
  const dataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'sami',
    database: process.env.DB_NAME || 'ecommerce',
    entities: [User, Product, SubProduct],
    synchronize: false,
  });

  await dataSource.initialize();

  const userRepository = dataSource.getRepository(User);
  const productRepository = dataSource.getRepository(Product);
  const subProductRepository = dataSource.getRepository(SubProduct);

  // Create admin user
  const adminUser = userRepository.create({
    email: 'admin@example.com',
    password: await bcrypt.hash('Admin123', 12),
    firstName: 'Admin',
    lastName: 'User',
    phoneNumber: '+1234567890',
    isPhoneVerified: true,
    role: UserRole.ADMIN,
    isActive: true,
  });

  await userRepository.save(adminUser);

  // Create regular user
  const regularUser = userRepository.create({
    email: 'user@example.com',
    password: await bcrypt.hash('User123', 12),
    firstName: 'Regular',
    lastName: 'User',
    phoneNumber: '+1234567891',
    isPhoneVerified: true,
    role: UserRole.USER,
    isActive: true,
  });

  await userRepository.save(regularUser);

  // Create sample products
  const products = [
    {
      name: 'Smartphone X',
      description: 'Latest smartphone with advanced features',
      price: 999.99,
      stock: 50,
      tags: ['electronics', 'mobile', 'smartphone'],
      subProducts: [
        {
          name: '128GB Storage',
          description: '128GB storage version',
          price: 999.99,
          stock: 25,
          sku: 'SPX-128',
          attributes: { storage: '128GB', color: 'Black' },
        },
        {
          name: '256GB Storage',
          description: '256GB storage version',
          price: 1149.99,
          stock: 25,
          sku: 'SPX-256',
          attributes: { storage: '256GB', color: 'Silver' },
        },
      ],
    },
    {
      name: 'Laptop Pro',
      description: 'High-performance laptop for professionals',
      price: 1999.99,
      stock: 30,
      tags: ['electronics', 'laptop', 'computers'],
      subProducts: [
        {
          name: '16GB RAM',
          description: '16GB RAM version',
          price: 1999.99,
          stock: 15,
          sku: 'LP-16',
          attributes: { ram: '16GB', storage: '512GB SSD' },
        },
        {
          name: '32GB RAM',
          description: '32GB RAM version',
          price: 2499.99,
          stock: 15,
          sku: 'LP-32',
          attributes: { ram: '32GB', storage: '1TB SSD' },
        },
      ],
    },
    {
      name: 'Wireless Headphones',
      description: 'Premium wireless headphones with noise cancellation',
      price: 299.99,
      stock: 100,
      tags: ['electronics', 'audio', 'headphones'],
    },
  ];

  for (const productData of products) {
    const product = productRepository.create({
      name: productData.name,
      description: productData.description,
      price: productData.price,
      stock: productData.stock,
      tags: productData.tags,
    });

    const savedProduct = await productRepository.save(product);

    if (productData.subProducts) {
      for (const subProductData of productData.subProducts) {
        const subProduct = subProductRepository.create({
          ...subProductData,
          productId: savedProduct.id,
        });
        await subProductRepository.save(subProduct);
      }
    }
  }

  console.log('Database seeded successfully!');
  console.log('Admin credentials: admin@example.com / Admin123');
  console.log('User credentials: user@example.com / User123');

  await dataSource.destroy();
}

seed().catch(console.error);