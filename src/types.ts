export type PageRoute = '/' | '/equipe' | '/reglement' | '/nous-rejoindre' | '/contact' | '/espace-joueur' | '/admin';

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
  has_microphone: string;
  was_staff_before: string;
  rp_seniority: string;
  rules_read: string;
  availability: string;
  experience: string;
  conflict_situation: string;
  impartiality_situation: string;
  urgency_situation: string;
  why_aetheria: string;
  strengths_weaknesses: string;
  motivation: string;
  status: ApplicationStatus;
  refusal_reason?: string | null;
  scores_json?: string | null;
  total_score?: number | null;
  appeal_message?: string | null;
  appeal_status?: 'none' | 'pending' | 'replied' | string | null;
  appeal_reply?: string | null;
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
