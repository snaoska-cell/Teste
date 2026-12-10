export type PageRoute =
  | '/'
  | '/equipe'
  | '/reglement'
  | '/nous-rejoindre'
  | '/contact'
  | '/espace-joueur'
  | '/admin';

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
  is_open: boolean;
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
  q1_motivation: string;
  q2_why_you: string;
  q3_qualities: string;
  q4_flaws: string;
  q5_server_interest: string;
  q6_team_contribution: string;
  q7_composure: string;
  q8_teamwork: string;
  q9_helper_role: string;
  q10_ambition: string;
  q11_insults: string;
  q12_sanction_error: string;
  q13_staff_abuse: string;
  q14_deathmatch: string;
  q15_combat_log: string;
  q16_friend_impartiality: string;
  q17_aggressive_player: string;
  q18_ticket_surge: string;
  q19_new_player: string;
  q20_colleague_disagreement: string;
  status: ApplicationStatus;
  refusal_reason?: string | null;
  scores_json?: string | null;
  total_score?: number | null;
  appeal_message?: string | null;
  appeal_status?: 'none' | 'pending' | 'accepted' | 'rejected' | 'replied' | string | null;
  appeal_reply?: string | null;
  created_at: string;
}

export type TicketStatus = 'Ouvert' | 'En cours' | 'Répondu' | 'Fermé';

export interface TicketMessageItem {
  id: number;
  ticket_id: number;
  sender_role: 'player' | 'admin';
  sender_name: string;
  message: string;
  created_at: string;
}

export interface TicketRecord {
  id: number;
  user_id: number;
  pseudo: string;
  email: string;
  category: string;
  subject: string;
  status: TicketStatus;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  messages_count?: number;
  last_sender_role?: 'player' | 'admin' | null;
  messages?: TicketMessageItem[];
}
