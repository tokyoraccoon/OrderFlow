export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  imageUrl: string;
  stock: number;
  createdAt: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface OrderEvent {
  status: string;
  timestamp: string;
  message: string;
}

export interface Order {
  id: string;
  userId: string;
  items: OrderItem[];
  totalAmount: number;
  status: 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  shippingAddress: string;
  timeline: OrderEvent[];
  createdAt: string;
}

export interface CartItem {
  userId: string;
  itemId: string;
  productId: string;
  productName: string;
  price: number;
  quantity: number;
}

export interface DashboardStats {
  totalOrders: number;
  totalRevenue: number;
  activeUsers: number;
  recentOrders: Order[];
}

export interface User {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  role: 'USER' | 'ADMIN';
}

export interface OrderAnalytics {
  date: string;
  orders: number;
  revenue: number;
}

export interface CategoryRevenue {
  category: string;
  revenue: number;
}

export interface KafkaEvent {
  id: string;
  topic: string;
  message: string;
  timestamp: string;
  type: 'ORDER' | 'INVENTORY' | 'NOTIFICATION' | 'PAYMENT';
}

export interface ServiceHealth {
  name: string;
  status: 'UP' | 'DOWN' | 'DEGRADED';
  uptime: string;
  lastCheck: string;
  details?: string;
}
