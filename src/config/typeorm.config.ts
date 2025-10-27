import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { User } from '../modules/user/entities/user.entity';
import { Product } from '../modules/product/entities/product.entity';
import { SubProduct } from '../modules/product/entities/sub-product.entity';
import { Cart } from '../modules/cart/entities/cart.entity';
import { CartItem } from '../modules/cart/entities/cart-item.entity';
import { Order } from '../modules/order/entities/order.entity';
import { OrderItem } from '../modules/order/entities/order-item.entity';
import { EmailLog } from '../modules/mail/entities/email-log.entity';
import { Payment } from '../modules/payment/entities/payment.entity';
import { FileUpload } from '../modules/upload/entities/file-upload.entity';

export const typeOrmConfig = (configService: ConfigService): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: configService.get<string>('DB_HOST'),
  port: configService.get<number>('DB_PORT'),
  username: configService.get<string>('DB_USERNAME'),
  password: configService.get<string>('DB_PASSWORD'),
  database: configService.get<string>('DB_NAME'),
  entities: [
    User,
    Product,
    SubProduct,
    Cart,
    CartItem,
    Order,
    OrderItem,
    EmailLog,
    Payment,
    FileUpload,
  ],
  synchronize: configService.get<string>('NODE_ENV') !== 'production',
  logging: configService.get<string>('NODE_ENV') !== 'production',
  migrations: configService.get<string>('NODE_ENV') === 'production' ? ['dist/migrations/*.js'] : undefined,
  migrationsRun: configService.get<string>('NODE_ENV') === 'production',
});