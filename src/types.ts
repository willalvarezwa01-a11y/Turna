export type BusinessCategory = 'barberia' | 'unas' | 'estetica' | 'spa';
export type CanvasTone = 'alabaster' | 'stone' | 'pearl';
export type AppointmentStatus = 'pending' | 'approved' | 'rejected' | 'completed' | 'cancelled';
export type SubscriptionStatus = 'active' | 'trial' | 'past_due' | 'suspended';
export type PaymentMethod = 'stripe_card' | 'spei_transfer' | 'sandbox_card';
export type PaymentStatus = 'paid' | 'pending' | 'failed' | 'refunded';
export type ReminderChannel = 'whatsapp_cloud' | 'whatsapp_link' | 'scheduled_auto';
export type HeroLayout = 'split' | 'banner';

export interface TenantBanner {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  ctaLabel: string;
  active: boolean;
}

export interface TenantSiteSections {
  showHero: boolean;
  showBanners: boolean;
  showServices: boolean;
  showStaff: boolean;
  showGallery: boolean;
  showHours: boolean;
  showWhatsapp: boolean;
}

export interface Plan {
  id: string;
  name: string;
  audience: string;
  monthlyPrice: number;
  currency: 'MXN' | 'USD';
  maxStaff: number;
  maxMonthlyAppointments: number;
  maxMonthlyReminders: number;
  customDomainEnabled: boolean;
  active: boolean;
  updatedAt: string;
}

export interface Tenant {
  id: string;
  databaseNamespace: string;
  ownerUid: string;
  name: string;
  category: BusinessCategory;
  city: string;
  address: string;
  tagline: string;
  welcomeMessage: string;
  logoUrl?: string;
  heroImageUrl: string;
  heroLayout?: HeroLayout;
  banners?: TenantBanner[];
  galleryImages?: string[];
  visibleSections?: TenantSiteSections;
  accentColor: string;
  canvasTone: CanvasTone;
  openTime: string;
  closeTime: string;
  slotMinutes: number;
  whatsappBusinessLabel: string;
  whatsappNumber: string;
  whatsappPhoneNumberId?: string;
  whatsappReminderTemplate: string;
  autoReminderHoursBefore: number;
  autoReminderEnabled: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Service {
  id: string;
  tenantId: string;
  name: string;
  category: string;
  durationMin: number;
  price: number;
  description: string;
  active: boolean;
  updatedAt: string;
}

export interface StaffMember {
  id: string;
  tenantId: string;
  name: string;
  role: string;
  specialty: string;
  avatarUrl: string;
  active: boolean;
  updatedAt: string;
}

export interface Appointment {
  id: string;
  tenantId: string;
  clientUid: string;
  clientName: string;
  clientPhone: string;
  serviceId: string;
  serviceName: string;
  staffId: string;
  staffName: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  durationMin: number;
  price: number;
  notes: string;
  status: AppointmentStatus;
  confirmationToken: string;
  whatsappReminderSent: boolean;
  whatsappReminderSentAt?: string;
  whatsappConfirmedByClient: boolean;
  whatsappConfirmedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReminderLog {
  id: string;
  tenantId: string;
  appointmentId: string;
  clientName: string;
  clientPhone: string;
  channel: ReminderChannel;
  deliveryStatus: 'sent' | 'queued' | 'confirmed' | 'failed';
  messagePreview: string;
  whatsappUrl?: string;
  sentAt: string;
}

export interface ClientRecord {
  id: string;
  tenantId: string;
  name: string;
  phone: string;
  totalVisits: number;
  lastVisitDate: string;
  notes: string;
  updatedAt: string;
}

export interface Subscription {
  tenantId: string;
  tenantName: string;
  ownerUid: string;
  ownerEmail: string;
  planId: string;
  status: SubscriptionStatus;
  monthlyPrice: number;
  currency: 'MXN' | 'USD';
  currentPeriodEnd: string;
  remindersUsedThisMonth: number;
  updatedAt: string;
}

export interface Payment {
  id: string;
  tenantId: string;
  tenantName: string;
  ownerUid: string;
  planId: string;
  amount: number;
  currency: 'MXN' | 'USD';
  method: PaymentMethod;
  status: PaymentStatus;
  reference: string;
  createdAt: string;
}

export interface TenantDatabaseState {
  services: Service[];
  staff: StaffMember[];
  appointments: Appointment[];
  reminderLogs: ReminderLog[];
  clients: ClientRecord[];
}

export interface PlatformDataState {
  plans: Plan[];
  tenants: Tenant[];
  databases: Record<string, TenantDatabaseState>;
  subscriptions: Record<string, Subscription>;
  payments: Payment[];
}

export type AppViewMode = 'hub' | 'client' | 'business_admin' | 'super_admin' | 'confirm' | 'promo';
