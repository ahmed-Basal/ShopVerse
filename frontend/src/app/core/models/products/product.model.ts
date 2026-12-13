export interface ProductVariantModel {
  id: string;
  productId?: string;
  sku: string;
  color?: string | null;
  size?: string | null;
  storage?: string | null;
  price?: number | null;
  quantity: number;
  image?: string | null;
}

export interface ProductModel {
  id: string;
  title: string;
  imageCover: string;
  price: number;
  description: string;
  brand?: any;
  brandId?: string;
  brandObj?: any;
  model?: string;
  color?: string;
  colors?: string[];
  category?: any;
  categoryId?: string;
  categoryName?: string;
  categoryObj?: any;
  subCategory?: any;
  subCategoryId?: string;
  subCategoryObj?: any;
  discount?: number;
  priceAfterDiscount?: number;
  popular?: boolean;
  isAddedToCart?: boolean;
  image?: string;
  images?: string[];
  quantity?: number;
  sold?: number;
  ratingsAverage?: number;
  ratingsQuantity?: number;
  variants?: ProductVariantModel[];
  _id?: string;
}
