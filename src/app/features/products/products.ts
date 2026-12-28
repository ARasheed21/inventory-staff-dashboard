import { inject, Injectable } from '@angular/core';

import { Api } from '../../api/api';
import { productHistory } from '../../api/fn/audit/product-history';
import { createProduct } from '../../api/fn/inventory/create-product';
import { getProduct } from '../../api/fn/inventory/get-product';
import { listCategories } from '../../api/fn/inventory/list-categories';
import { listProducts, ListProducts$Params } from '../../api/fn/inventory/list-products';
import { updateProduct } from '../../api/fn/inventory/update-product';
import { addImage } from '../../api/fn/product-photos/add-image';
import { deleteImage } from '../../api/fn/product-photos/delete-image';
import { reorderImages } from '../../api/fn/product-photos/reorder-images';
import { AuditHistoryPage } from '../../api/models/audit-history-page';
import { CreateProductRequest } from '../../api/models/create-product-request';
import { ProductImageResponse } from '../../api/models/product-image-response';
import { ProductListResponse } from '../../api/models/product-list-response';
import { ProductResponse } from '../../api/models/product-response';
import { UpdateProductRequest } from '../../api/models/update-product-request';

export const PAGE_SIZE = 20;

/** The catalog as admins see and change it. */
@Injectable()
export class Products {
  readonly #api = inject(Api);

  /** One page of the matching products, by name. The first page is 0. */
  list(filter: Omit<ListProducts$Params, 'size'>): Promise<ProductListResponse> {
    return this.#api.invoke(listProducts, { ...filter, size: PAGE_SIZE });
  }

  categories(): Promise<string[]> {
    return this.#api.invoke(listCategories);
  }

  get(id: string): Promise<ProductResponse> {
    return this.#api.invoke(getProduct, { id });
  }

  /** One page of the changes, newest first. The first page is 0. */
  history(id: string, page: number): Promise<AuditHistoryPage> {
    return this.#api.invoke(productHistory, { id, page, size: PAGE_SIZE });
  }

  add(product: CreateProductRequest): Promise<ProductResponse> {
    return this.#api.invoke(createProduct, { body: product });
  }

  /** Refused with 409 when the product is no longer at `version`, or when less is left than orders hold. */
  change(id: string, product: UpdateProductRequest & { version: number }) {
    return this.#api.invoke(updateProduct, { id, body: product });
  }

  addPhoto(id: string, file: Blob): Promise<ProductImageResponse> {
    return this.#api.invoke(addImage, { id, body: { file } });
  }

  orderPhotos(id: string, imageIds: string[]): Promise<ProductImageResponse[]> {
    return this.#api.invoke(reorderImages, { id, body: { imageIds } });
  }

  deletePhoto(id: string, imageId: string): Promise<void> {
    return this.#api.invoke(deleteImage, { id, imageId });
  }

  /** The address of a photo is complete, or continues the one of the API. */
  photoAddress(url: string): string {
    return url.startsWith('/') ? this.#api.rootUrl + url : url;
  }
}
