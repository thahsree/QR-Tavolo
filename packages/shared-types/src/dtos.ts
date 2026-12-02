import { z } from 'zod';
import { OrderStatus, ServiceRequestType, PaymentMethod, UserRole } from './enums';

export const SelectedModifierSchema = z.object({
  name: z.string(),
  groupName: z.string(),
  priceDeltaPaise: z.number().int().nonnegative(),
});

export const OrderItemInputSchema = z.object({
  menuItemId: z.string().uuid(),
  quantity: z.number().int().positive(),
  selectedModifiers: z.array(SelectedModifierSchema).default([]),
  specialNotes: z.string().max(250).optional(),
});

export const CreateOrderSchema = z.object({
  restaurantId: z.string().uuid(),
  tableId: z.string().uuid(),
  sessionId: z.string().uuid(),
  idempotencyKey: z.string().min(10).max(100),
  items: z.array(OrderItemInputSchema).min(1),
  guestDinerName: z.string().max(100).optional(),
});

export type CreateOrderDto = z.infer<typeof CreateOrderSchema>;

export const UpdateOrderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  estimatedReadyMinutes: z.number().int().positive().optional(),
  rejectionReason: z.string().max(300).optional(),
});

export type UpdateOrderStatusDto = z.infer<typeof UpdateOrderStatusSchema>;

export const CreateServiceRequestSchema = z.object({
  restaurantId: z.string().uuid(),
  tableId: z.string().uuid(),
  type: z.nativeEnum(ServiceRequestType),
  notes: z.string().max(200).optional(),
});

export type CreateServiceRequestDto = z.infer<typeof CreateServiceRequestSchema>;

export const ToggleAvailabilitySchema = z.object({
  isAvailable: z.boolean(),
});

export type ToggleAvailabilityDto = z.infer<typeof ToggleAvailabilitySchema>;

export const ProcessPaymentSchema = z.object({
  restaurantId: z.string().uuid(),
  sessionId: z.string().uuid(),
  amountPaise: z.number().int().positive(),
  method: z.nativeEnum(PaymentMethod),
  idempotencyKey: z.string().min(10).max(100),
});

export type ProcessPaymentDto = z.infer<typeof ProcessPaymentSchema>;

export const StaffLoginSchema = z.object({
  restaurantSlug: z.string(),
  pinOrCode: z.string().min(4).max(10),
});

export type StaffLoginDto = z.infer<typeof StaffLoginSchema>;

export const SendOtpSchema = z.object({
  phone: z.string().min(10).max(16),
});

export type SendOtpDto = z.infer<typeof SendOtpSchema>;

export const VerifyOtpSchema = z.object({
  phone: z.string().min(10).max(16),
  otp: z.string().min(4).max(6),
});

export type VerifyOtpDto = z.infer<typeof VerifyOtpSchema>;

export const CreateStaffSchema = z.object({
  restaurantId: z.string().uuid(),
  name: z.string().min(2).max(100),
  phone: z.string().min(10).max(16),
  role: z.nativeEnum(UserRole),
});

export type CreateStaffDto = z.infer<typeof CreateStaffSchema>;

export const UpdateStaffSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  role: z.nativeEnum(UserRole).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateStaffDto = z.infer<typeof UpdateStaffSchema>;

export const CreateMenuItemSchema = z.object({
  restaurantId: z.string().optional(),
  restaurantSlug: z.string().optional(),
  name: z.string().min(1).max(120),
  description: z.string().max(500).optional(),
  categoryName: z.string().min(1).max(80),
  price: z.number().nonnegative(),
  isVeg: z.boolean().default(false),
  imageUrl: z.string().optional(),
});

export type CreateMenuItemDto = z.infer<typeof CreateMenuItemSchema>;

export const UpdateMenuItemSchema = z.object({
  name: z.string().min(1).max(120).optional(),
  description: z.string().max(500).optional(),
  categoryName: z.string().min(1).max(80).optional(),
  price: z.number().nonnegative().optional(),
  isVeg: z.boolean().optional(),
  isAvailable: z.boolean().optional(),
  imageUrl: z.string().nullable().optional(),
});

export type UpdateMenuItemDto = z.infer<typeof UpdateMenuItemSchema>;

export const CreateTableSchema = z.object({
  restaurantId: z.string().optional(),
  restaurantSlug: z.string().optional(),
  type: z.enum(['TABLE', 'ROOM']).default('TABLE'),
  tableNumber: z.string().min(1).max(30),
  sectionName: z.string().min(1).max(80).default('Main Dining'),
  capacity: z.number().int().positive().max(100).optional(),
  floorNumber: z.string().max(30).optional(),
});

export type CreateTableDto = z.infer<typeof CreateTableSchema>;

export const UpdateTableSchema = z.object({
  type: z.enum(['TABLE', 'ROOM']).optional(),
  tableNumber: z.string().min(1).max(30).optional(),
  sectionName: z.string().min(1).max(80).optional(),
  capacity: z.number().int().positive().max(100).optional(),
  floorNumber: z.string().max(30).nullable().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateTableDto = z.infer<typeof UpdateTableSchema>;

export const UpdateRestaurantContactSchema = z.object({
  restaurantId: z.string().uuid().optional(),
  restaurantSlug: z.string().optional(),
  contactPhone: z
    .string()
    .trim()
    .min(7, 'Enter a valid phone number')
    .max(20, 'Phone number is too long')
    .regex(/^[+\d\s\-()]+$/, 'Phone number contains invalid characters'),
});

export type UpdateRestaurantContactDto = z.infer<typeof UpdateRestaurantContactSchema>;

export const SendRoomWhatsappOtpSchema = z.object({
  restaurantId: z.string().uuid(),
  tableId: z.string().uuid(),
  sessionId: z.string().uuid(),
  phone: z
    .string()
    .trim()
    .min(8, 'Enter a valid WhatsApp phone number')
    .max(20, 'Phone number is too long')
    .regex(/^[+\d\s\-()]+$/, 'Phone number contains invalid characters'),
});

export type SendRoomWhatsappOtpDto = z.infer<typeof SendRoomWhatsappOtpSchema>;

export const VerifyRoomWhatsappOtpSchema = z.object({
  restaurantId: z.string().uuid(),
  tableId: z.string().uuid(),
  sessionId: z.string().uuid(),
  phone: z.string().trim().min(8).max(20),
  otp: z.string().trim().min(4).max(6),
});

export type VerifyRoomWhatsappOtpDto = z.infer<typeof VerifyRoomWhatsappOtpSchema>;

