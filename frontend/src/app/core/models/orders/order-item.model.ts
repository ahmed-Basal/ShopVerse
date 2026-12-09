export interface OrderItemModel {
  id?: string;
  _id?: string;
  product: {
    id?: string;
    _id?: string;
    title: string;
    imageCover: string;
  };
  quantity: number;
  color: string;
  price: number;
}
