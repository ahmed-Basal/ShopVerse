import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { CategoryService } from '../../core/service/category.service';
import { SubcategoryService } from '../../core/service/subcategory.service';
import { BrandService } from '../../core/service/brand.service';
import { AuthService } from '../../core/service/auth.service';
import { NotifecationsService } from '../../core/service/notifecations.service';
import { ProductsService } from '../../core/service/products.service';
import { ImageUploaderComponent, ImageUploadEvent } from '../../shared/image-uploader/image-uploader.component';
import { ImageUrlPipe } from '../../core/pipes/image-url.pipe';

@Component({
  selector: 'app-products-management',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, FormsModule, ImageUploaderComponent, ImageUrlPipe],
  templateUrl: './products-management.component.html',
  styleUrl: './products-management.component.scss',
})
export class ProductsManagementComponent implements OnInit {
  products: any[] = [];
  categories: any[] = [];
  allSubcategories: any[] = [];
  filteredSubcategories: any[] = [];
  brands: any[] = [];
  loading = false;
  searchTerm = '';
  isSuperAdmin = false;

  showForm = false;
  isEditMode = false;
  currentProductId = '';

  productForm!: FormGroup;

  // Variants editor rows
  variants: Array<{ sku: string; color: string; size: string; storage: string; price: number | null; quantity: number }> = [];

  // Cover & Gallery images
  coverImageFile: File | null = null;
  coverImageUrl: string = '';
  galleryFiles: File[] = [];
  galleryUrls: string[] = [];
  galleryUrlInput: string = '';

  constructor(
    private _productsService: ProductsService,
    private _categoryService: CategoryService,
    private _subcategoryService: SubcategoryService,
    private _brandService: BrandService,
    private _auth: AuthService,
    private _notifecationsService: NotifecationsService
  ) {
    this.initForm();
  }

  ngOnInit(): void {
    this.isSuperAdmin = this._auth.isSuperAdmin();
    this.loadProducts();
    this.loadTaxonomies();
  }

  initForm(): void {
    this.productForm = new FormGroup({
      title: new FormControl('', [Validators.required, Validators.minLength(3)]),
      description: new FormControl('', [Validators.required, Validators.minLength(10)]),
      price: new FormControl('', [Validators.required, Validators.min(1)]),
      quantity: new FormControl('', [Validators.required, Validators.min(0)]),
      category: new FormControl('', [Validators.required]),
      subCategory: new FormControl(''),
      brand: new FormControl(''),
      priceAfterDiscount: new FormControl(null, [Validators.min(0)]),
      colors: new FormControl(''),
    });
  }

  loadProducts(): void {
    this.loading = true;
    this._productsService.getAllProductsAdmin(1, 100, this.searchTerm.trim() || undefined).subscribe({
      next: (res) => {
        this.products = res.data || [];
        this.loading = false;
      },
      error: () => {
        this._notifecationsService.showError('Error', 'Failed to load products');
        this.loading = false;
      },
    });
  }

  loadTaxonomies(): void {
    this._categoryService.getAllCategoriesAdmin().subscribe({
      next: (res) => (this.categories = res.data || []),
      error: () => {},
    });
    this._subcategoryService.getAllSubcategories(1, 200).subscribe({
      next: (res) => {
        this.allSubcategories = res.data || [];
        this.updateFilteredSubcategories(this.productForm.get('category')?.value);
      },
      error: () => {},
    });
    this._brandService.getAllBrands(1, 100).subscribe({
      next: (res) => (this.brands = res.data || []),
      error: () => {},
    });
  }

  onCategoryChange(): void {
    const catId = this.productForm.get('category')?.value;
    this.updateFilteredSubcategories(catId);
    this.productForm.patchValue({ subCategory: '' });
  }

  updateFilteredSubcategories(catId: string): void {
    if (!catId) {
      this.filteredSubcategories = this.allSubcategories;
      return;
    }
    this.filteredSubcategories = this.allSubcategories.filter((s: any) => {
      const parentId = typeof s.category === 'object' ? (s.category?.id || s.category?._id) : (s.categoryId || s.category);
      return parentId === catId;
    });
  }

  addVariantRow(): void {
    this.variants.push({ sku: '', color: '', size: '', storage: '', price: null, quantity: 10 });
  }

  removeVariantRow(idx: number): void {
    this.variants.splice(idx, 1);
  }

  openAddForm(): void {
    this.isEditMode = false;
    this.currentProductId = '';
    this.showForm = true;
    this.initForm();
    this.variants = [];
    this.coverImageFile = null;
    this.coverImageUrl = '';
    this.galleryFiles = [];
    this.galleryUrls = [];
    this.galleryUrlInput = '';
  }

  openEditForm(product: any): void {
    this.isEditMode = true;
    this.currentProductId = product.id || product._id;
    this.showForm = true;
    this.coverImageFile = null;
    this.coverImageUrl = '';
    this.galleryFiles = [];
    this.galleryUrls = [];
    this.galleryUrlInput = '';
    this.variants = [];
    this.loading = true;

    this._productsService.getDetails(this.currentProductId).subscribe({
      next: (res: any) => {
        const fetchedProd: any = res.data?.product || res.data || res.product || res;
        const categoryId =
          fetchedProd.categoryId ||
          fetchedProd.categoryObj?.id ||
          (fetchedProd.category && typeof fetchedProd.category === 'object'
            ? fetchedProd.category.id || fetchedProd.category._id
            : '');
        const subCategoryId = fetchedProd.subCategoryId || fetchedProd.subCategoryObj?.id || '';
        const brandId = fetchedProd.brandId || fetchedProd.brandObj?.id || '';
        const colorsStr = Array.isArray(fetchedProd.colors) ? fetchedProd.colors.join(', ') : '';

        this.updateFilteredSubcategories(categoryId);
        this.productForm.patchValue({
          title: fetchedProd.title,
          description: fetchedProd.description,
          price: fetchedProd.price,
          quantity: fetchedProd.quantity,
          category: categoryId,
          subCategory: subCategoryId,
          brand: brandId,
          priceAfterDiscount: fetchedProd.priceAfterDiscount || null,
          colors: colorsStr,
        });

        this.variants = Array.isArray(fetchedProd.variants)
          ? fetchedProd.variants.map((v: any) => ({
              sku: v.sku || '',
              color: v.color || '',
              size: v.size || '',
              storage: v.storage || '',
              price: v.price ?? null,
              quantity: v.quantity ?? 0,
            }))
          : [];
        this.coverImageUrl = fetchedProd.imageCover || '';
        this.galleryUrls = Array.isArray(fetchedProd.images) ? [...fetchedProd.images] : [];
        this.loading = false;
      },
      error: () => {
        this._notifecationsService.showError('Error', 'Failed to load product details');
        this.loading = false;
        this.closeForm();
      },
    });
  }

  closeForm(): void {
    this.showForm = false;
    this.productForm.reset();
    this.variants = [];
    this.coverImageFile = null;
    this.coverImageUrl = '';
    this.galleryFiles = [];
    this.galleryUrls = [];
    this.galleryUrlInput = '';
    this.isEditMode = false;
    this.currentProductId = '';
  }

  onCoverImageChange(event: ImageUploadEvent): void {
    if (event.mode === 'file') {
      this.coverImageFile = event.file;
      this.coverImageUrl = '';
    } else {
      this.coverImageUrl = event.url;
      this.coverImageFile = null;
    }
  }

  onGalleryFilesChange(event: any): void {
    const files: FileList = event.target.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        if (files[i].type.startsWith('image/')) this.galleryFiles.push(files[i]);
      }
    }
  }

  removeGalleryFile(index: number): void {
    this.galleryFiles.splice(index, 1);
  }

  addGalleryUrl(): void {
    const trimmed = this.galleryUrlInput.trim();
    if (!trimmed) return;
    this.galleryUrls.push(trimmed);
    this.galleryUrlInput = '';
  }

  removeGalleryUrl(index: number): void {
    this.galleryUrls.splice(index, 1);
  }

  submit(): void {
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      return;
    }

    const price = this.productForm.get('price')?.value;
    const priceAfterDiscount = this.productForm.get('priceAfterDiscount')?.value;
    if (priceAfterDiscount && Number(priceAfterDiscount) >= Number(price)) {
      this._notifecationsService.showError('Validation Error', 'Discounted price must be less than original price');
      return;
    }

    const formData = new FormData();
    formData.append('title', this.productForm.get('title')?.value);
    formData.append('description', this.productForm.get('description')?.value);
    formData.append('price', price);
    formData.append('quantity', this.productForm.get('quantity')?.value);
    formData.append('category', this.productForm.get('category')?.value);

    const subCategory = this.productForm.get('subCategory')?.value;
    const brand = this.productForm.get('brand')?.value;
    if (subCategory) formData.append('subCategory', subCategory);
    else if (this.isEditMode) formData.append('subCategory', '');
    if (brand) formData.append('brand', brand);
    else if (this.isEditMode) formData.append('brand', '');

    if (priceAfterDiscount !== null && priceAfterDiscount !== undefined && priceAfterDiscount !== '') {
      formData.append('priceAfterDiscount', priceAfterDiscount);
    } else if (this.isEditMode) {
      formData.append('priceAfterDiscount', '');
    }

    const colorsStr = this.productForm.get('colors')?.value || '';
    const colorsArr = colorsStr.split(',').map((c: string) => c.trim()).filter(Boolean);
    colorsArr.forEach((color: string) => formData.append('colors', color));

    const validVariants = this.variants.filter((v) => v.sku.trim());
    if (validVariants.length > 0 || this.isEditMode) {
      formData.append('variants', JSON.stringify(validVariants));
    }

    if (this.coverImageFile) {
      formData.append('imageCover', this.coverImageFile);
    } else if (this.coverImageUrl) {
      formData.append('imageCover', this.coverImageUrl);
    } else if (!this.isEditMode) {
      this._notifecationsService.showError('Image Required', 'Please provide a cover image.');
      return;
    }

    this.galleryFiles.forEach((file: File) => formData.append('images', file));
    this.galleryUrls.forEach((url: string) => formData.append('images', url));

    this.loading = true;
    const req$ = this.isEditMode
      ? this._productsService.updateProduct(this.currentProductId, formData)
      : this._productsService.createProduct(formData);

    req$.subscribe({
      next: () => {
        this._notifecationsService.showSuccess('Success', this.isEditMode ? 'Product updated' : 'Product created');
        this.loadProducts();
        this.closeForm();
      },
      error: (err) => {
        this._notifecationsService.showError('Error', err.error?.message || 'Failed to save product');
        this.loading = false;
      },
    });
  }

  deleteProduct(id: string): void {
    if (!confirm('Are you sure you want to delete this product?')) return;
    this.loading = true;
    this._productsService.deleteProduct(id).subscribe({
      next: () => {
        this._notifecationsService.showSuccess('Success', 'Product deleted');
        this.loadProducts();
      },
      error: (err) => {
        this._notifecationsService.showError('Error', err.error?.message || 'Failed to delete product');
        this.loading = false;
      },
    });
  }
}
