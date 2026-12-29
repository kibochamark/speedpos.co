import { Module } from '@nestjs/common';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';
import { SuppliersController } from './suppliers.controller';
import { SuppliersService } from './suppliers.service';

@Module({
  controllers: [CategoriesController, ProductsController, SuppliersController],
  providers: [CategoriesService, ProductsService, SuppliersService],
})
export class CatalogModule {}
