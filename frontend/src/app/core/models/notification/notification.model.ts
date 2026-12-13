export interface NotificationModel {
  id: string;
  title?: string;
  type?: string;
  message: string;
  link?: string | null;
  timestamp: Date;
  read: boolean;
}
