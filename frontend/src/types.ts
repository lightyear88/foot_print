// 共享类型定义

export interface Photo {
  id: number;
  marker_id: number;
  filename: string;
  original_name: string;
  file_size: number;
  is_cover: boolean;
  url: string;
  uploaded_at?: string;
}

export interface Marker {
  id: number;
  user_id: number;
  name: string;
  latitude: number;
  longitude: number;
  province: string;
  city: string;
  description: string;
  tags: string[];
  icon_type: string;
  visit_date: string;
  created_at?: string;
  updated_at?: string;
  photos: Photo[];
  photo_count: number;
}

export interface Region {
  id: number;
  adcode: string;
  name: string;
  level: string;
  color: string;
  center_lat: number | null;
  center_lng: number | null;
  created_at?: string;
}

export interface User {
  id: number;
  email: string;
  username: string;
  avatar: string;
  is_admin: boolean;
  is_active: boolean;
  created_at?: string;
}
