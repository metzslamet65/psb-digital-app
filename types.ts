
export type UserRole = 'ADMIN' | 'MARKETING' | 'TECHNICIAN';

export type RegistrationStatus = 
  | 'PENDING' 
  | 'SURVEY' 
  | 'INSTALLATION' 
  | 'INSTALLATION_COMPLETED'
  | 'ACTIVE' 
  | 'CANCELLED';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  phone?: string; // Menambahkan field nomor telepon
}

export interface InternetPackage {
  id: string;
  name: string;
  speed: string;
  price: number;
}

export interface Registration {
  id: string;
  created_at: string;
  customer_name: string;
  customer_phone: string;
  nik: string; 
  ktp_photo?: string; 
  
  // Structured Address
  kampung: string;
  rt: string;
  rw: string;
  desa: string;
  kecamatan: string;
  kabupaten: string;
  provinsi: string;
  
  latitude?: number;
  longitude?: number;
  package_id: string;
  status: RegistrationStatus;
  marketing_id: string;
  technician_id?: string;
  technician_2_id?: string;
  notes?: string;
  
  // Joined fields
  package?: InternetPackage;
  marketing?: UserProfile;
  technician?: UserProfile;
  technician_2?: UserProfile;
}
