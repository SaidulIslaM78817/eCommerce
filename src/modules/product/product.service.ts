import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, ILike } from 'typeorm';
import { Product } from './entities/product.entity';
import { SubProduct } from './entities/sub-product.entity';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { DEFAULT_PAGE, DEFAULT_LIMIT, MAX_LIMIT } from '../../common/constants';

@Injectable()
export class ProductService {
  constructor(
    @InjectRepository(Product)
    private productRepository: Repository<Product>,
    @InjectRepository(SubProduct)
    private subProductRepository: Repository<SubProduct>,
  ) {}

  async create(createProductDto: CreateProductDto): Promise<Product> {
    try {
      const product = this.productRepository.create(createProductDto);
      
      if (createProductDto.subProducts && createProductDto.subProducts.length > 0) {
        product.subProducts = createProductDto.subProducts.map(subProductDto =>
          this.subProductRepository.create(subProductDto)
        );
      }

      return await this.productRepository.save(product);
    } catch (error) {
      if (error.code === '23505') {
        throw new ConflictException('Product with similar attributes already exists');
      }
      throw error;
    }
  }

  async findAll(
    page: number = DEFAULT_PAGE,
    limit: number = DEFAULT_LIMIT,
    search?: string,
    tags?: string[],
  ): Promise<{ products: Product[]; total: number }> {
    const actualLimit = Math.min(limit, MAX_LIMIT);
    const skip = (page - 1) * actualLimit;
    
    const queryBuilder = this.productRepository
      .createQueryBuilder('product')
      .leftJoinAndSelect('product.subProducts', 'subProducts')
      .where('product.isActive = :isActive', { isActive: true });

    if (search) {
      queryBuilder.andWhere(
        '(product.name ILIKE :search OR product.description ILIKE :search)',
        { search: `%${search}%` },
      );
    }

    if (tags && tags.length > 0) {
      queryBuilder.andWhere('product.tags && :tags', { tags });
    }

    const [products, total] = await queryBuilder
      .orderBy('product.createdAt', 'DESC')
      .skip(skip)
      .take(actualLimit)
      .getManyAndCount();

    return { products, total };
  }

  async findOne(id: string): Promise<Product> {
    const product = await this.productRepository.findOne({
      where: { id },
      relations: ['subProducts'],
    });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return product;
  }

  async update(id: string, updateProductDto: UpdateProductDto): Promise<Product> {
    const product = await this.findOne(id);
    
    try {
      Object.assign(product, updateProductDto);
      return await this.productRepository.save(product);
    } catch (error) {
      if (error.code === '23505') {
        throw new ConflictException('Product update conflict');
      }
      throw error;
    }
  }

  async remove(id: string): Promise<void> {
    const product = await this.findOne(id);
    await this.productRepository.remove(product);
  }

  async updateStock(id: string, quantity: number): Promise<void> {
    const product = await this.findOne(id);
    const newStock = product.stock + quantity;
    
    if (newStock < 0) {
      throw new BadRequestException('Insufficient stock');
    }

    product.stock = newStock;
    await this.productRepository.save(product);
  }

  async findSubProducts(productId: string): Promise<SubProduct[]> {
    await this.findOne(productId); // Verify product exists
    return await this.subProductRepository.find({
      where: { productId },
    });
  }

  async findSubProduct(productId: string, subProductId: string): Promise<SubProduct> {
    const subProduct = await this.subProductRepository.findOne({
      where: { id: subProductId, productId },
    });

    if (!subProduct) {
      throw new NotFoundException('Sub-product not found');
    }

    return subProduct;
  }
}