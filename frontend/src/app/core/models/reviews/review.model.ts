export interface ReviewModel {
  id?: string;
  _id: string;
  title: string;
  ratings: number;
  user: { id?: string; _id?: string; name?: string };
  product: string;
  createdAt?: string;
  updatedAt?: string;
}
