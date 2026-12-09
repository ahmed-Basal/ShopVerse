import { UserModel } from '../auth/user.model';
import { OrderItemModel } from './order-item.model';

export interface OrderModel {
  id?: string;
  _id: string;
  user?: UserModel;
  cartItems?: OrderItemModel[];
  orderItems?: OrderItemModel[];
  taxPrice?: number;
  shippingCity?: string;
  shippingDetails?: string;
  shippingPhone?: string;
  shippingAddress?: {
    details?: string;
    phone?: string;
    city?: string;
    postalCode?: string;
  };
  shippingPrice?: number;
  totalOrderPrice: number;
  paymentMethodType?: 'card' | 'cash';
  isPaid: boolean;
  paidAt?: string;
  isDelivered: boolean;
  deliveredAt?: string;
  createdAt?: string;
  updatedAt?: string;
}
