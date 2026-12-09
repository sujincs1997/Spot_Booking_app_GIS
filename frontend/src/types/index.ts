export type UserRole = 'devotee' | 'admin' | 'operator';

export interface User {
  id: number;
  full_name: string;
  mobile_number: string;
  role: UserRole;
  assigned_temple_id: number | null;
  preferred_language?: 'en' | 'ml';
}

export interface Temple {
  id: number;
  temple_name: string;
  temple_name_ml: string;
  address: string;
  district: string;
  image_url: string;
  description: string;
  latitude: number;
  longitude: number;
  geofence_radius: number;
  daily_capacity: number;
  opening_time: string;
  closing_time: string;
  booking_enabled: boolean;
  allow_multiple_bookings: boolean;
  avg_service_minutes: number;
  is_demo: boolean;
  current_token?: number;
  currently_serving?: string;
  estimated_wait_time?: number;
  today_capacity?: number;
  today_booked?: number;
}

export interface QueueSlot {
  id: number;
  temple_id: number;
  slot_date: string;
  start_time: string;
  end_time: string;
  category: string;
  capacity: number;
  booked_count: number;
  status: 'open' | 'full' | 'closed' | 'suspended';
}

export interface GeofenceVerification {
  temple_id: number;
  temple_name: string;
  temple_coordinates: { latitude: number; longitude: number };
  user_coordinates: { latitude: number; longitude: number; accuracy_meters: number | null };
  distance_meters: number;
  geofence_radius_meters: number;
  inside_geofence: boolean;
  accuracy_valid: boolean;
  booking_enabled: boolean;
  booking_status: 'ELIGIBLE' | 'NOT_ELIGIBLE';
  eligible: boolean;
  risk_score: number;
  risk_flags: string[];
  require_operator_verification: boolean;
  message: string;
}

export interface Booking {
  id: number;
  booking_reference: string;
  user_id: number;
  temple_id: number;
  slot_id: number;
  slot_date: string;
  token_number: number;
  booking_status:
    | 'confirmed'
    | 'checked_in'
    | 'serving'
    | 'served'
    | 'cancelled'
    | 'absent'
    | 'expired';
  distance_meters: number;
  location_accuracy?: number | null;
  risk_score?: number;
  risk_flags?: string[];
  booking_timestamp: string;
  checked_in_at?: string | null;
  served_at?: string | null;
  qr_code_reference: string;
  qr_data_url?: string;
  qr_scan_count?: number;
  temple_name: string;
  temple_name_ml?: string;
  temple_address?: string;
  start_time: string;
  end_time: string;
  category: string;
  current_token?: number;
  currently_serving?: string;
  estimated_wait_time?: number;
  queue_position?: number;
  personal_wait_minutes?: number;
  full_name?: string;
  mobile_number?: string;
}

export interface LiveQueueSnapshot {
  temple_id: number;
  temple_name: string;
  temple_name_ml: string;
  current_token: number;
  currently_serving: string;
  estimated_wait_time: number;
  waiting_count: number;
  checked_in_count: number;
  served_today_count: number;
  updated_at: string;
  recent_tokens: Array<{
    id: number;
    booking_reference: string;
    token_number: number;
    booking_status: string;
    full_name: string;
    category: string;
    start_time: string;
    end_time: string;
  }>;
}
