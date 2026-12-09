export type PageRoute = '/' | '/equipe' | '/offres' | '/contact' | '/espace-joueur' | '/admin';

export interface UserProfile {
  id: number;
  pseudo: string;
  email: string;
  created_at: string;
}

export interface AdminProfile {
  id: number;
  email: string;
  created_at?: string;
}

export interface Offer {
  id: string;
  title: string;
  department: string;
  commitment: string;
  slots: string;
  summary: string;
  requirements: string[];
}

export type ApplicationStatus = 'En attente' | 'Acceptée' | 'Refusée';

export interface ApplicationRecord {
  id: number;
  user_id: number;
  pseudo: string;
  email: string;
  position: string;
  age: number | null;
  discord: string;
  availability: string;
  experience: string;
  motivation: string;
  status: ApplicationStatus;
  created_at: string;
}

export type ContactStatus = 'Nouveau' | 'Répondu';

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  category: string;
  subject: string;
  message: string;
  status: ContactStatus;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
}
